<template>
  <el-dialog :title="title" v-model="visible" @close="close">
    <el-form :model="form">
      <el-form-item label="分组名称">
        <el-input v-model="form.name" placeholder="分组名称"></el-input>
      </el-form-item>
      <el-form-item label="分组说明">
        <el-input v-model="form.description" placeholder="分组说明"></el-input>
      </el-form-item>
      <el-form-item label="分组排序">
        <el-input-number
          v-model="form.sortAsc"
          placeholder="分组排序"
        ></el-input-number>
      </el-form-item>
    </el-form>
    <div>
      <div>
        <span>链接配置</span>
        <el-button class="add-btn" @click="addLink" type="primary"
          >添加</el-button
        >
      </div>
      <el-table :data="form.linkArr">
        <el-table-column label="名称" prop="linkName">
          <template #default="scope">
            <el-input
              v-model="scope.row.linkName"
              placeholder="名称"
            ></el-input>
          </template>
        </el-table-column>
        <el-table-column label="URL" prop="linkUrl">
          <template #default="scope">
            <el-input v-model="scope.row.linkUrl" placeholder="URL"></el-input>
          </template>
        </el-table-column>
        <el-table-column label="操作">
          <template #default="scope">
            <el-button type="danger" @click="deleteLink(scope.$index)"
              >删除</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </div>
    <template #footer>
      <div>
        <el-button type="primary" @click="save()">保存</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { alertSuccess, alertWarning } from "@/utils/message";
import {
  ConfigGroupControllerCreate,
  ConfigGroupControllerUpdate,
} from "@/api/ConfigGroupControllerApi";
import type { ConfigGroupResponse, GroupLink } from "@/api/ConfigGroupControllerApi";

const emit = defineEmits(["saved"]);

const form = ref({
  name: "",
  description: "",
  sortAsc: 0,
  linkArr: [] as GroupLink[],
});
const visible = ref(false);
const title = ref("新增配置组");
const isEdit = ref(false);
const editUuid = ref("");

const open = (group: ConfigGroupResponse | null) => {
  visible.value = true;
  if (group) {
    form.value = {
      name: group.name || "",
      description: group.description || "",
      sortAsc: group.sortAsc || 0,
      linkArr: group.linkArr ? [...group.linkArr] : [],
    };
    editUuid.value = group.uuid;
    title.value = "编辑配置组";
    isEdit.value = true;
  } else {
    form.value = {
      name: "",
      description: "",
      sortAsc: 0,
      linkArr: [],
    };
    title.value = "新增配置组";
    isEdit.value = false;
  }
};

const close = () => {
  form.value = { name: "", description: "", sortAsc: 0, linkArr: [] };
  editUuid.value = "";
};

const save = async () => {
  if (!form.value.name) {
    alertWarning("请输入分组名称");
    return;
  }
  if (isEdit.value) {
    const {
      data: { status, message },
    } = await ConfigGroupControllerUpdate(editUuid.value, {
      name: form.value.name,
      description: form.value.description,
      sortAsc: form.value.sortAsc,
      linkArr: form.value.linkArr,
    });
    if (status == 1) {
      alertSuccess("更新成功");
      visible.value = false;
      emit("saved");
    } else {
      alertWarning(message);
    }
  } else {
    const {
      data: { status, message },
    } = await ConfigGroupControllerCreate({
      name: form.value.name,
      description: form.value.description,
      sortAsc: form.value.sortAsc,
      linkArr: form.value.linkArr,
    });
    if (status == 1) {
      alertSuccess("创建成功");
      visible.value = false;
      emit("saved");
    } else {
      alertWarning(message);
    }
  }
};

const addLink = () => {
  form.value.linkArr.push({ linkName: "", linkUrl: "" });
};

const deleteLink = (index: number) => {
  form.value.linkArr.splice(index, 1);
};

defineExpose({ open });
</script>
<style lang="scss" scoped>
.add-btn {
  margin-left: 10px;
}
</style>
