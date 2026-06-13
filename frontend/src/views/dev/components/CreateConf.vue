<template>
  <el-dialog v-model="openState" @close="close" :title="title">
    <el-form :model="form" :label-width="100">
      <el-form-item label="生成范围">
        <el-checkbox v-model="form.backend" label="后端" size="large" />
        <el-checkbox v-model="form.frontend" label="前端" size="large" />
      </el-form-item>
      <el-form-item label="输出路径">
        <el-checkbox v-model="form.isTemp" label="临时路径" size="large" />
      </el-form-item>
      <el-form-item label="后端配置" v-if="form.backend">
        <el-checkbox v-model="form.config.UUID" label="使用UUID" size="large" />
        <el-checkbox v-model="form.config.add" label="增" size="large" />
        <el-checkbox v-model="form.config.del" label="删" size="large" />
        <el-checkbox v-model="form.config.update" label="改" size="large" />
        <el-checkbox v-model="form.config.query" label="查" size="large" />
      </el-form-item>
      <el-form-item label="后端文件" v-if="form.backend">
        <el-checkbox v-model="form.backendFile.dto" label="Dto" size="large" />
        <el-checkbox
          v-model="form.backendFile.pageDto"
          label="pageDto"
          size="large"
        />
        <el-checkbox
          v-model="form.backendFile.controller"
          label="controller"
          size="large"
        />
        <el-checkbox
          v-model="form.backendFile.service"
          label="service"
          size="large"
        />
        <el-checkbox
          v-model="form.backendFile.module"
          label="module"
          size="large"
        />
      </el-form-item>
      <el-form-item label="前端文件" v-if="form.frontend">
        <el-checkbox
          v-model="form.frontendFile.list"
          label="列表页"
          size="large"
        />
        <el-checkbox
          v-model="form.frontendFile.search"
          label="搜索组件"
          size="large"
        />
        <el-checkbox
          v-model="form.frontendFile.form"
          label="表单页"
          size="large"
        />
        <el-checkbox
          v-model="form.frontendFile.dto"
          label="数据模型"
          size="large"
        />
        <el-checkbox
          v-model="form.frontendFile.api"
          label="接口文件"
          size="large"
        />
      </el-form-item>
      <el-form-item label="自动接入">
        <el-checkbox
          v-if="form.backend"
          v-model="form.autoIntegrate.appModule"
          :disabled="form.isTemp"
          label="注册模块(app.module)"
          size="large"
        />
        <el-checkbox
          v-if="form.frontend"
          v-model="form.autoIntegrate.route"
          :disabled="form.isTemp"
          label="注册路由(extend)"
          size="large"
        />
        <el-checkbox
          v-model="form.autoIntegrate.menu"
          :disabled="form.isTemp"
          label="挂载菜单"
          size="large"
        />
        <span v-if="form.isTemp" style="color: #999; margin-left: 8px"
          >临时路径下不自动接入</span
        >
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" @click="save()">生成</el-button>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { CreateCodeConfDto } from "./create-code-conf.dto";
import { ModuleConfDto } from "@/api/dto/ModuleConfDto";
import { SystemDevControllerCreateCode } from "@/api/SystemDevControllerApi";
import { alertSuccess, alertWarning } from "@/utils/message";
const openState = ref(false);
const title = ref("生成配置");
const form = ref(new CreateCodeConfDto());
const emit = defineEmits(['getModelList'])
const props = defineProps({
  moduleForm: {
    type: ModuleConfDto,
    required: true,
  },
});
const open = () => {
  form.value = new CreateCodeConfDto();
  openState.value = true;
};
const close = () => {
  openState.value = false;
};
const createCodeLoading = ref(false);
const targetLabel: Record<string, string> = {
  appModule: "app.module",
  route: "路由",
  menu: "菜单",
};
const actionLabel: Record<string, string> = {
  added: "已添加",
  "skipped-exists": "已存在跳过",
  "missing-marker": "缺标记跳过",
  "missing-file": "缺文件跳过",
  "no-parent-menu": "未选父菜单",
  error: "失败",
};
const formatIntegrate = (r: { target: string; action: string }) =>
  `${targetLabel[r.target] ?? r.target}${actionLabel[r.action] ?? r.action}`;
const save = async () => {
  if (!props.moduleForm.UUID) {
    throw new Error("UUID不能为空");
  }
  createCodeLoading.value = true;
  const {
    data: { status, message, data },
  } = await SystemDevControllerCreateCode(props.moduleForm.UUID, form.value);
  createCodeLoading.value = false;
  if (status === 1) {
    const report = data?.integrate ?? [];
    if (report.length) {
      alertSuccess(`生成成功；接入：${report.map(formatIntegrate).join("；")}`);
    } else {
      alertSuccess("生成成功");
    }
    emit("getModelList");
  } else {
    alertWarning(message);
  }
};
defineExpose({ open });
</script>
