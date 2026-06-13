<template>
  <div class="file-preview-list">
    <FilePreview
      v-for="(item, idx) in items"
      :key="item.url + idx"
      :src="item.url"
      :file-name="item.name"
      class="file-preview-list__item"
    />
    <span v-if="!items.length" class="file-preview-list__empty">—</span>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import FilePreview from "./FilePreview.vue";

const props = defineProps({
  /** 文件字段存储值，格式：name,url;name,url;... */
  value: { type: String, default: "" },
});

const items = computed(() =>
  (props.value || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((seg) => {
      const idx = seg.indexOf(",");
      const name = idx >= 0 ? seg.slice(0, idx) : seg;
      const url = idx >= 0 ? seg.slice(idx + 1) : "";
      return { name, url };
    })
    .filter((it) => it.url)
);
</script>

<style lang="scss" scoped>
.file-preview-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}
.file-preview-list__empty {
  color: var(--el-text-color-placeholder);
}
</style>
