<template>
    <el-dialog
        v-model="visible"
        :title="currentFileName"
        width="80%"
        top="5vh"
        destroy-on-close
        :close-on-press-escape="true"
        :close-on-click-modal="true"
        class="file-preview-modal"
    >
        <div class="preview-container" v-loading="loading">
            <!-- 图片预览 -->
            <div v-if="currentType === 'image' && !loadError" class="image-preview">
                <div class="image-toolbar">
                    <el-button :icon="ZoomIn" circle @click="zoomIn" size="small" />
                    <el-button :icon="ZoomOut" circle @click="zoomOut" size="small" />
                    <el-button :icon="RefreshRight" circle @click="rotate" size="small" />
                </div>
                <img
                    :src="currentUrl"
                    :style="{ transform: `rotate(${rotateDeg}deg) scale(${scale})` }"
                    @error="onMediaError"
                    class="preview-image"
                />
            </div>

            <!-- 视频预览 -->
            <div v-else-if="currentType === 'video' && !loadError" class="video-preview">
                <video
                    :src="currentUrl"
                    controls
                    autoplay
                    class="preview-video"
                    @error="onMediaError"
                >
                    您的浏览器不支持视频播放
                </video>
            </div>

            <!-- PDF预览 -->
            <div v-else-if="currentType === 'pdf' && !loadError" class="pdf-preview">
                <iframe :src="currentUrl" class="preview-iframe" />
            </div>

            <!-- Office预览 -->
            <div v-else-if="currentType === 'office' && !loadError" class="office-preview">
                <DocumentEditor
                    :documentServerUrl="documentServerUrl"
                    :config="officeConfig"
                />
            </div>

            <!-- 不可预览 -->
            <div v-else-if="currentType === 'unknown' && !loadError" class="unknown-preview">
                <el-empty description="该文件类型暂不支持预览">
                    <el-button type="primary" @click="downloadCurrent">下载文件</el-button>
                </el-empty>
            </div>

            <!-- 加载失败 / 过期 -->
            <div v-if="loadError" class="error-preview">
                <el-empty :description="loadError">
                    <el-button type="primary" @click="refreshTempUrl">刷新链接</el-button>
                    <el-button @click="downloadCurrent">下载文件</el-button>
                </el-empty>
            </div>
        </div>

        <!-- 底部导航（多文件时） -->
        <div class="preview-footer" v-if="fileList.length > 1">
            <el-button :icon="ArrowLeft" circle :disabled="currentIndex <= 0" @click="prev" />
            <span class="page-indicator">{{ currentIndex + 1 }} / {{ fileList.length }}</span>
            <el-button :icon="ArrowRight" circle :disabled="currentIndex >= fileList.length - 1" @click="next" />
        </div>

        <template #footer>
            <el-button @click="downloadCurrent" type="success" :icon="Download">下载</el-button>
            <el-button @click="visible = false">关闭</el-button>
        </template>
    </el-dialog>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue';
import { ZoomIn, ZoomOut, RefreshRight, ArrowLeft, ArrowRight, Download } from '@element-plus/icons-vue';
import { DocumentEditor } from '@onlyoffice/document-editor-vue';
import {
    getTempUrl,
    batchTempUrls,
    buildTempUrl,
    isImageType,
    isVideoType,
    isOfficeType,
    getOfficeDocumentType,
    type TempFileInfo,
} from '@/composables/useFilePreview';

interface FileItem {
    fileUUID: string;
    fileName?: string;
}

const props = defineProps<{
    modelValue: boolean;
    files: FileItem[];
    initialIndex?: number;
}>();

const emit = defineEmits<{
    (e: 'update:modelValue', val: boolean): void;
}>();

const visible = computed({
    get: () => props.modelValue,
    set: (val) => emit('update:modelValue', val),
});

const loading = ref(false);
const loadError = ref('');
const fileList = ref<FileItem[]>([]);
const tempInfoMap = ref<Record<string, TempFileInfo>>({});
const currentIndex = ref(0);
const scale = ref(1);
const rotateDeg = ref(0);

const documentServerUrl = ref(import.meta.env.VITE_ONLYOFFICE_URL || 'http://localhost:666/');

const currentFile = computed(() => fileList.value[currentIndex.value]);
const currentUUID = computed(() => currentFile.value?.fileUUID || '');
const currentInfo = computed(() => tempInfoMap.value[currentUUID.value]);
const currentFileName = computed(() => currentInfo.value?.fileName || currentFile.value?.fileName || '文件预览');
const currentUrl = computed(() => currentInfo.value ? buildTempUrl(currentInfo.value.viewUUID) : '');

const currentType = computed<'image' | 'video' | 'pdf' | 'office' | 'unknown'>(() => {
    const ft = currentInfo.value?.fileType?.toLowerCase();
    if (!ft) return 'unknown';
    if (isImageType(ft)) return 'image';
    if (isVideoType(ft)) return 'video';
    if (ft === 'pdf') return 'pdf';
    if (isOfficeType(ft)) return 'office';
    return 'unknown';
});

const officeConfig = computed(() => {
    if (currentType.value !== 'office' || !currentInfo.value) return {};
    const ft = currentInfo.value.fileType;
    return {
        document: {
            fileType: ft,
            key: currentInfo.value.viewUUID,
            title: currentFileName.value,
            url: `${window.location.origin}${buildTempUrl(currentInfo.value.viewUUID)}`,
        },
        documentType: getOfficeDocumentType(ft),
        editorConfig: {
            lang: 'zh-CN',
            mode: 'view',
        },
        lang: 'zh-CN',
    };
});

// 导航
const prev = () => { if (currentIndex.value > 0) switchTo(currentIndex.value - 1); };
const next = () => { if (currentIndex.value < fileList.value.length - 1) switchTo(currentIndex.value + 1); };

const switchTo = (index: number) => {
    currentIndex.value = index;
    scale.value = 1;
    rotateDeg.value = 0;
    loadError.value = '';
    loadCurrentFile();
};

// 图片操作
const zoomIn = () => { scale.value += 0.2; };
const zoomOut = () => { scale.value = Math.max(0.2, scale.value - 0.2); };
const rotate = () => { rotateDeg.value += 90; };

// 错误处理
const onMediaError = () => {
    loadError.value = '文件加载失败，可能链接已过期';
};

// 刷新当前文件的临时链接
const refreshTempUrl = async () => {
    loadError.value = '';
    loading.value = true;
    const uuid = currentUUID.value;
    if (uuid) {
        const info = await getTempUrl(uuid);
        if (info) {
            tempInfoMap.value[uuid] = info;
        } else {
            loadError.value = '获取临时链接失败';
        }
    }
    loading.value = false;
};

// 加载当前文件的临时链接
const loadCurrentFile = async () => {
    const uuid = currentUUID.value;
    if (!uuid) return;
    if (tempInfoMap.value[uuid]) return;
    loading.value = true;
    const info = await getTempUrl(uuid);
    if (info) {
        tempInfoMap.value[uuid] = info;
    } else {
        loadError.value = '获取临时链接失败';
    }
    loading.value = false;
};

// 下载当前文件
const downloadCurrent = () => {
    const uuid = currentUUID.value;
    if (!uuid) return;
    const a = document.createElement('a');
    a.href = `/api/file/downPrivate/${uuid}`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
};

// 监听弹窗打开
watch(visible, async (val) => {
    if (val && props.files?.length > 0) {
        fileList.value = props.files;
        currentIndex.value = props.initialIndex || 0;
        tempInfoMap.value = {};
        scale.value = 1;
        rotateDeg.value = 0;
        loadError.value = '';

        // 批量获取所有临时链接
        const uuids = props.files.map(f => f.fileUUID).filter(Boolean);
        if (uuids.length > 0) {
            loading.value = true;
            const result = await batchTempUrls(uuids);
            tempInfoMap.value = result;
            loading.value = false;
        }
    }
});
</script>

<style lang="scss" scoped>
.file-preview-modal {
    .preview-container {
        min-height: 400px;
        max-height: 70vh;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        position: relative;
    }

    .image-preview {
        text-align: center;
        width: 100%;
        height: 100%;

        .image-toolbar {
            margin-bottom: 12px;
            display: flex;
            justify-content: center;
            gap: 8px;
        }

        .preview-image {
            max-width: 100%;
            max-height: 60vh;
            object-fit: contain;
            transition: transform 0.3s;
        }
    }

    .video-preview {
        width: 100%;

        .preview-video {
            width: 100%;
            max-height: 65vh;
        }
    }

    .pdf-preview {
        width: 100%;
        height: 65vh;

        .preview-iframe {
            width: 100%;
            height: 100%;
            border: none;
        }
    }

    .office-preview {
        width: 100%;
        height: 65vh;
    }

    .unknown-preview,
    .error-preview {
        text-align: center;
        padding: 40px;
    }

    .preview-footer {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 16px;
        padding-top: 16px;

        .page-indicator {
            font-size: 14px;
            color: #606266;
        }
    }
}
</style>
