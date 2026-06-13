<template>
  <span class="file-preview-trigger" @click="onTrigger">
    <slot :loading="loading" :open="onTrigger">
      <el-link type="primary">
        预览<template v-if="displayName">：{{ displayName }}</template>
      </el-link>
    </slot>
  </span>
  <el-dialog
    v-model="dialogVisible"
    :title="dialogTitle"
    width="70%"
    top="6vh"
    append-to-body
    destroy-on-close
    class="file-preview-dialog"
  >
    <div v-loading="loading" class="file-preview__body">
      <el-image
        v-if="kind === 'image'"
        :src="previewUrl"
        :preview-src-list="[previewUrl]"
        fit="contain"
        class="file-preview__image"
      />
      <iframe
        v-else-if="kind === 'pdf'"
        :src="previewUrl"
        class="file-preview__frame"
      ></iframe>
      <video
        v-else-if="kind === 'video'"
        :src="previewUrl"
        controls
        class="file-preview__video"
      ></video>
    </div>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { alertWarning } from "@/utils/message";
import {
  resolvePreviewInfo,
  absoluteTempViewUrl,
  officeDocumentType,
  type PreviewInfo,
  type PreviewCategory,
} from "@/utils/fileUrl";
import { FileUploadControllerDownPrivate } from "@/api/FileUploadControllerApi";

const props = defineProps({
  /** 文件存储值：完整 url（/file/private/<UUID>）或直接 fileUUID */
  src: { type: String, default: "" },
  /** 展示用文件名（触发器/弹窗标题） */
  fileName: { type: String, default: "" },
});

const loading = ref(false);
const dialogVisible = ref(false);
const kind = ref<PreviewCategory | "">("");
const previewUrl = ref("");
const loadedName = ref("");

const displayName = computed(() => props.fileName || "");
const dialogTitle = computed(() => loadedName.value || props.fileName || "预览");

/** office：跳转 OnlyOffice 文档查看页（保留原有路径） */
const openOffice = (info: PreviewInfo) => {
  const params = new URLSearchParams({
    fileType: info.fileType,
    key: info.viewUUID || "",
    title: info.fileName,
    url: absoluteTempViewUrl(info.viewUUID || ""),
    documentType: officeDocumentType(info.fileType),
  });
  window.open(`/documentView?${params.toString()}`);
};

/** download 兜底：鉴权下载原文件 */
const downloadFile = async (fileUUID: string, name: string) => {
  const res: any = await FileUploadControllerDownPrivate(fileUUID, {
    responseType: "blob",
  });
  const blob = new Blob([res.data], { type: res?.headers?.["content-type"] });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name || fileUUID;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
};

const run = async (src?: string) => {
  if (loading.value) return;
  const target = src ?? props.src;
  if (!target) {
    alertWarning("文件地址为空");
    return;
  }
  loading.value = true;
  try {
    const info = await resolvePreviewInfo(target);
    if (!info) {
      alertWarning("文件不存在或链接已过期");
      return;
    }
    loadedName.value = info.fileName;
    // 不可预览类型走下载兜底
    if (info.category === "download" || !info.previewable) {
      await downloadFile(info.fileUUID, info.fileName);
      return;
    }
    if (info.category === "office") {
      openOffice(info);
      return;
    }
    // 图片 / pdf / 视频：弹窗内联预览
    kind.value = info.category;
    previewUrl.value = info.previewUrl;
    dialogVisible.value = true;
  } catch (e: any) {
    alertWarning(e?.message || "预览失败");
  } finally {
    loading.value = false;
  }
};

const onTrigger = () => run(props.src);

// 允许父组件以编程方式触发（可传入 src 覆盖 prop）
defineExpose({ open: (src?: string) => run(src) });
</script>

<style lang="scss" scoped>
.file-preview-trigger {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}
.file-preview__body {
  min-height: 200px;
}
.file-preview__image {
  width: 100%;
  max-height: 78vh;
}
.file-preview__frame {
  width: 100%;
  height: 78vh;
  border: none;
}
.file-preview__video {
  width: 100%;
  max-height: 78vh;
}
</style>
