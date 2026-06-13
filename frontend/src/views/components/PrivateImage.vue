<template>
  <div class="image-container">
    <el-image
      style="width: 100%"
      :src="url"
      :preview-src-list="previewSrcList"
      :initial-index="0"
      fit="cover"
      preview-teleported="true"
      :zoom-rate="0.8"
      loading="lazy"
    ></el-image>
    <slot :url="url"></slot>
  </div>
</template>
<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { resolvePreviewInfo } from "@/utils/fileUrl";
import { alertWarning } from "@/utils/message";

const props = defineProps({
  src: { type: String },
  srcArr: { type: Array<string>, default: () => [] },
});
const url = ref<string>("");
const previewSrcList = ref(new Array<string>());

// 统一走临时访问逻辑解析为可内联的 URL；blob: 地址（如新上传未保存的预览）直接透传
const toViewUrl = async (src: string) => {
  if (!src) return "";
  if (src.startsWith("blob")) return src;
  const info = await resolvePreviewInfo(src);
  return info?.previewUrl || "";
};

onMounted(async () => {
  if (props?.src || props.srcArr.length > 0) {
    if (props.srcArr.length > 0) {
      previewSrcList.value = (
        await Promise.all(props.srcArr.map((item) => toViewUrl(item)))
      ).filter(Boolean);
      url.value = previewSrcList.value[0] || "";
    } else if (props.src) {
      url.value = await toViewUrl(props.src);
      previewSrcList.value = url.value ? [url.value] : [];
    }
  } else {
    alertWarning("图片地址为空无法加载");
  }
});
</script>
