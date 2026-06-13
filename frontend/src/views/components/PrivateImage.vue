<template>
  <div class="image-container" v-if="tempUrl">
    <img
      :src="tempUrl"
      :alt="fileName"
      style="width: 100%; cursor: pointer"
      loading="lazy"
      @click="openPreview"
      @error="onImageError"
    />
    <slot :url="tempUrl"></slot>
  </div>
  <div class="image-container" v-else-if="loadError">
    <el-empty :image-size="60" description="图片加载失败">
      <el-button size="small" @click="refreshUrl">刷新</el-button>
    </el-empty>
  </div>
</template>

<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { extractUUID, getTempUrl, buildTempUrl } from "@/composables/useFilePreview";
import { alertWarning } from "@/utils/message";

const props = defineProps({
  src: { type: String },
  srcArr: { type: Array as () => string[], default: () => [] },
});

const emit = defineEmits<{
  (e: 'preview', files: { fileUUID: string; fileName?: string }[], index: number): void;
}>();

const tempUrl = ref<string>('');
const fileName = ref('');
const fileUUID = ref('');
const loadError = ref(false);

const allFiles = ref<{ fileUUID: string; fileName?: string }[]>([]);

const loadImage = async (url: string) => {
  const uuid = extractUUID(url);
  if (!uuid) {
    loadError.value = true;
    return;
  }
  fileUUID.value = uuid;
  const info = await getTempUrl(uuid);
  if (info) {
    tempUrl.value = buildTempUrl(info.viewUUID);
    fileName.value = info.fileName;
  } else {
    loadError.value = true;
  }
};

const refreshUrl = () => {
  loadError.value = false;
  tempUrl.value = '';
  const src = props.src || (props.srcArr.length > 0 ? props.srcArr[0] : '');
  if (src) {
    loadImage(src);
  }
};

const onImageError = () => {
  loadError.value = true;
};

const openPreview = () => {
  if (allFiles.value.length > 0) {
    const idx = allFiles.value.findIndex(f => f.fileUUID === fileUUID.value);
    emit('preview', allFiles.value, idx >= 0 ? idx : 0);
  }
};

onMounted(async () => {
  if (props.srcArr && props.srcArr.length > 0) {
    // 多图模式：提取所有UUID
    allFiles.value = props.srcArr
      .map(url => {
        const uuid = extractUUID(url);
        return uuid ? { fileUUID: uuid } : null;
      })
      .filter(Boolean) as { fileUUID: string }[];
    // 加载第一张图
    const firstUrl = props.srcArr[0];
    if (firstUrl) {
      await loadImage(firstUrl);
    }
  } else if (props.src) {
    allFiles.value = [{ fileUUID: extractUUID(props.src) }];
    await loadImage(props.src);
  } else {
    alertWarning("图片地址为空无法加载");
  }
});
</script>

<style scoped>
.image-container {
  position: relative;
}
</style>
