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
      <el-form-item label="自动接入" v-if="!form.isTemp">
        <el-checkbox
          v-model="form.autoRegister.module"
          label="注册后端模块"
          size="large"
          :disabled="!form.backend"
        />
        <el-checkbox
          v-model="form.autoRegister.route"
          label="注册前端路由"
          size="large"
          :disabled="!form.frontend"
        />
        <el-checkbox
          v-model="form.autoRegister.menu"
          label="挂载菜单+权限"
          size="large"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" @click="save()" :loading="createCodeLoading">生成</el-button>
    </template>
  </el-dialog>

  <!-- 生成结果弹窗 -->
  <el-dialog v-model="resultDialogVisible" title="生成结果" width="480px">
    <div class="register-result">
      <div class="result-item result-success">
        <el-icon><CircleCheckFilled /></el-icon>
        <span>代码文件已生成</span>
      </div>
      <template v-if="registerResult">
        <div
          v-if="registerResult.module"
          class="result-item"
          :class="`result-${registerResult.module.status}`"
        >
          <el-icon v-if="registerResult.module.status === 'added'"><CircleCheckFilled /></el-icon>
          <el-icon v-else-if="registerResult.module.status === 'skipped'"><RemoveFilled /></el-icon>
          <el-icon v-else><CircleCloseFilled /></el-icon>
          <span>{{ registerResult.module.detail || registerResult.module.reason }}</span>
        </div>
        <div
          v-if="registerResult.route"
          class="result-item"
          :class="`result-${registerResult.route.status}`"
        >
          <el-icon v-if="registerResult.route.status === 'added'"><CircleCheckFilled /></el-icon>
          <el-icon v-else-if="registerResult.route.status === 'skipped'"><RemoveFilled /></el-icon>
          <el-icon v-else><CircleCloseFilled /></el-icon>
          <span>{{ registerResult.route.detail || registerResult.route.reason }}</span>
        </div>
        <div
          v-if="registerResult.menu"
          class="result-item"
          :class="`result-${registerResult.menu.status}`"
        >
          <el-icon v-if="registerResult.menu.status === 'added'"><CircleCheckFilled /></el-icon>
          <el-icon v-else-if="registerResult.menu.status === 'skipped'"><RemoveFilled /></el-icon>
          <el-icon v-else><CircleCloseFilled /></el-icon>
          <span>{{ registerResult.menu.detail || registerResult.menu.reason }}</span>
        </div>
      </template>
    </div>
    <template #footer>
      <el-button type="primary" @click="resultDialogVisible = false">确定</el-button>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { CircleCheckFilled, RemoveFilled, CircleCloseFilled } from "@element-plus/icons-vue";
import { CreateCodeConfDto, RegisterResult } from "./create-code-conf.dto";
import { ModuleConfDto } from "@/api/dto/ModuleConfDto";
import { SystemDevControllerCreateCode } from "@/api/SystemDevControllerApi";
import { alertWarning } from "@/utils/message";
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
const resultDialogVisible = ref(false);
const registerResult = ref<RegisterResult | null>(null);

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
    registerResult.value = data as RegisterResult;
    // 有自动接入结果时弹出结果弹窗，否则用原来的成功提示
    const hasAutoRegister = data && (data.module || data.route || data.menu);
    if (hasAutoRegister) {
      resultDialogVisible.value = true;
    } else {
      openState.value = false;
      // 用简单的成功提示
      const { alertSuccess } = await import("@/utils/message");
      alertSuccess("生成成功");
    }
    emit('getModelList');
  } else {
    alertWarning(message);
  }
};
defineExpose({ open });
</script>
<style scoped>
.register-result {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.result-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
.result-success .el-icon {
  color: #67c23a;
}
.result-skipped .el-icon {
  color: #909399;
}
.result-error .el-icon {
  color: #f56c6c;
}
</style>
