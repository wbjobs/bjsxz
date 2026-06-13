<template>
  <el-dialog
    v-model="show"
    title="推送消息"
    :close-on-press-escape="false"
    :close-on-click-modal="false"
    width="500px"
    @closed="close()"
  >
    <el-form :model="form" label-width="80px" ref="formRef">
      <el-form-item label="目标用户:">
        <el-tag
          v-for="user in selectedUsers"
          :key="user.UUID"
          closable
          @close="removeUser(user.UUID)"
          style="margin-right: 5px; margin-bottom: 5px"
        >
          {{ user.userName || user.openId }}
        </el-tag>
      </el-form-item>
      <el-form-item label="消息标题:" prop="title">
        <el-input
          v-model="form.title"
          placeholder="消息标题（可选）"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="消息内容:" prop="content">
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="4"
          placeholder="请输入消息内容"
          clearable
        ></el-input>
      </el-form-item>
      <el-form-item label="消息类型:" prop="type">
        <el-select v-model="form.type" placeholder="请选择">
          <el-option label="系统通知" value="system"></el-option>
          <el-option label="订单通知" value="order"></el-option>
          <el-option label="活动通知" value="activity"></el-option>
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="show = false">取消</el-button>
        <el-button
          v-loading="saveLoading"
          type="primary"
          @click="send()"
        >
          发送
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { alertSuccess, alertWarning } from "@/utils/message";
import { MemberMessageControllerSend } from "@/api/MemberMessageControllerApi";
import type { MemberManagementDto } from "@/api/dto/MemberManagementDto";

const show = ref(false);
const saveLoading = ref(false);
const selectedUsers = ref<MemberManagementDto[]>([]);
const form = ref({
  title: "",
  content: "",
  type: "system",
});

const open = (users: MemberManagementDto[]) => {
  show.value = true;
  selectedUsers.value = users;
  form.value = { title: "", content: "", type: "system" };
};

const removeUser = (UUID: string) => {
  selectedUsers.value = selectedUsers.value.filter((u) => u.UUID !== UUID);
};

const send = async () => {
  if (!selectedUsers.value.length) {
    alertWarning("请选择目标用户");
    return;
  }
  if (!form.value.content) {
    alertWarning("请输入消息内容");
    return;
  }
  saveLoading.value = true;
  try {
    const {
      data: { status, message },
    } = await MemberMessageControllerSend({
      userUUIDs: selectedUsers.value.map((u) => u.UUID!),
      title: form.value.title,
      content: form.value.content,
      type: form.value.type,
    });
    if (status === 1) {
      alertSuccess(message);
      show.value = false;
    } else {
      alertWarning(message);
    }
  } catch (e: any) {
    alertWarning(e.toString());
  }
  saveLoading.value = false;
};

const close = () => {
  selectedUsers.value = [];
  form.value = { title: "", content: "", type: "system" };
};

defineExpose({ open });
</script>
