<template>
  <el-dialog :title="title" v-model="visible" @close="close">
    <el-form :model="form" label-width="188px">
      <el-form-item v-if="!isEdit" label="绑定字典">
        <el-cascader
          v-if="visible"
          v-model="form.confSelect"
          :options="dicTree"
          :props="dicTreeProps"
          @change="dicTreeChange"
          style="width: 100%"
          ref="dicTreeRef"
        />
      </el-form-item>
      <el-form-item label="允许查看">
        <el-switch v-model="form.allowFetch"></el-switch>
      </el-form-item>
      <el-form-item label="无token获取">
        <el-switch v-model="form.isOpen"></el-switch>
      </el-form-item>
      <el-form-item label="名称">
        <el-input v-model="form.labelName" placeholder="名称"></el-input>
      </el-form-item>
      <el-form-item label="说明">
        <el-input v-model="form.description" placeholder="说明"></el-input>
      </el-form-item>
      <el-form-item label="绑定Dom">
        <el-select
          v-model="form.dom"
          placeholder="绑定Dom"
          @change="domChange"
          style="width: 100%"
        >
          <el-option
            v-for="item in domSelect"
            :key="item.value"
            :value="item.value"
            :label="`${item.label}${item.developing ? '-(开发中)' : ''}`"
            :disabled="item.developing"
          ></el-option>
        </el-select>
      </el-form-item>
      <el-form-item v-if="needUrl" label="绑定dom获取数据URL">
        <el-input
          v-model="form.dataUrl"
          placeholder="绑定dom获取配置URL"
        ></el-input>
      </el-form-item>
      <el-form-item v-if="needUrl" label="选项标签字段">
        <el-input
          v-model="form.dataLabel"
          placeholder="选项标签字段"
        ></el-input>
      </el-form-item>
      <el-form-item v-if="needUrl" label="选项值字段">
        <el-input v-model="form.dataValue" placeholder="选项值字段"></el-input>
      </el-form-item>
      <el-form-item label="默认值">
        <el-input v-model="form.defaultValue" placeholder="默认值"></el-input>
      </el-form-item>
      <el-form-item label="排序">
        <el-input-number
          v-model="form.sortAsc"
          placeholder="排序"
        ></el-input-number>
      </el-form-item>
    </el-form>
    <template #footer>
      <div>
        <el-button type="primary" @click="save()">保存</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { DataDictionaryControllerGetTree } from "@/api/DataDictionaryControllerApi";
import {
  SystemConfigControllerCreate,
  SystemConfigControllerUpdate,
} from "@/api/SystemConfigControllerApi";
import {
  ConfigGroupItemControllerCreate,
  ConfigGroupItemControllerUpdate,
} from "@/api/ConfigGroupControllerApi";
import type { ConfigGroupItemDto } from "@/api/ConfigGroupControllerApi";
import { SystemConfigDto } from "@/api/dto/SystemConfigDto";
import { alertSuccess, alertWarning } from "@/utils/message";

const emit = defineEmits(["saved"]);

const form = ref<ConfigGroupItemDto>({});
const visible = ref(false);
const title = ref("新增配置项");
const isEdit = ref(false);
const editItemId = ref("");
const currentGroupUuid = ref("");
const dicTree = ref([]);
const dicTreeProps = {
  emitPath: false,
  value: "dicCode",
  label: "dicName",
};
const domSelect = ref([
  { value: "Input", label: "单行文本", developing: false, needUrl: false },
  { value: "Password", label: "密码", developing: false, needUrl: false },
  { value: "Area", label: "多行文本", developing: false, needUrl: false },
  { value: "Swatch", label: "开关", developing: false, needUrl: false },
  { value: "Select", label: "单选下拉", developing: false, needUrl: true },
  { value: "MoreSelect", label: "多选下拉", developing: false, needUrl: true },
  { value: "File", label: "附件", developing: false, needUrl: false },
  { value: "Image", label: "图片", developing: true, needUrl: false },
  { value: "MoreText", label: "富文本", developing: true, needUrl: false },
]);

const getDicTree = async () => {
  const {
    data: { status, data },
  } = await DataDictionaryControllerGetTree();
  if (status == 1) {
    dicTree.value = data;
  }
};

const needUrl = ref(false);
const domChange = (v: any) => {
  needUrl.value = domSelect.value.filter((item) => item.value == v)[0].needUrl;
};

const dicTreeRef = ref();
const dicTreeChange = () => {
  const dic = dicTreeRef.value?.getCheckedNodes()[0]?.data;
  if (dic) {
    form.value.confType = dic.dicClass;
    form.value.description = dic.remarks;
    form.value.labelName = dic.dicName;
  }
};

const open = async (
  groupUuid: string,
  configItem: ConfigGroupItemDto | null
) => {
  await getDicTree();
  visible.value = true;
  currentGroupUuid.value = groupUuid;

  if (configItem) {
    form.value = { ...configItem };
    editItemId.value = configItem._id;
    title.value = "编辑配置项";
    isEdit.value = true;
  } else {
    form.value = {
      groupUuid,
      sortAsc: 0,
      allowFetch: true,
      isOpen: false,
      dom: "Input",
      confType: "",
      confSelect: "",
      labelName: "",
      description: "",
      dataUrl: "",
      dataLabel: "",
      dataValue: "",
      defaultValue: "",
    };
    editItemId.value = "";
    title.value = "新增配置项";
    isEdit.value = false;
  }
};

const close = () => {
  form.value = {};
  editItemId.value = "";
  currentGroupUuid.value = "";
};

const save = async () => {
  if (!isEdit.value) {
    // 新增：先创建 SystemConfig 记录，再创建分组项关联
    const sysConfigBody = new SystemConfigDto();
    sysConfigBody.allowFetch = form.value.allowFetch;
    sysConfigBody.confSelect = form.value.confSelect;
    sysConfigBody.confType = form.value.confType;
    sysConfigBody.isOpen = form.value.isOpen;
    sysConfigBody.remarks = form.value.description;
    sysConfigBody.isSet = false;
    sysConfigBody.confValue = form.value.defaultValue || "";

    const {
      data: { status, message },
    } = await SystemConfigControllerCreate(sysConfigBody);
    if (status != 1) {
      alertWarning(message);
      return;
    }

    const {
      data: { status: itemStatus, message: itemMessage },
    } = await ConfigGroupItemControllerCreate({
      groupUuid: currentGroupUuid.value,
      confSelect: form.value.confSelect,
      confType: form.value.confType,
      labelName: form.value.labelName,
      allowFetch: form.value.allowFetch,
      isOpen: form.value.isOpen,
      description: form.value.description,
      dom: form.value.dom,
      dataUrl: form.value.dataUrl,
      dataLabel: form.value.dataLabel,
      dataValue: form.value.dataValue,
      sortAsc: form.value.sortAsc,
      defaultValue: form.value.defaultValue,
    });
    if (itemStatus != 1) {
      alertWarning(itemMessage);
      return;
    }

    alertSuccess("创建成功");
    visible.value = false;
    emit("saved");
  } else {
    // 编辑：更新分组项元数据 + SystemConfig 记录
    const {
      data: { status, message },
    } = await ConfigGroupItemControllerUpdate(editItemId.value, {
      labelName: form.value.labelName,
      allowFetch: form.value.allowFetch,
      isOpen: form.value.isOpen,
      description: form.value.description,
      dom: form.value.dom,
      dataUrl: form.value.dataUrl,
      dataLabel: form.value.dataLabel,
      dataValue: form.value.dataValue,
      sortAsc: form.value.sortAsc,
      defaultValue: form.value.defaultValue,
    });
    if (status != 1) {
      alertWarning(message);
      return;
    }

    // 同步更新 SystemConfig 的元数据（allowFetch, isOpen）
    if (form.value.confSelect) {
      const sysConfigBody = new SystemConfigDto();
      sysConfigBody.allowFetch = form.value.allowFetch;
      sysConfigBody.isOpen = form.value.isOpen;
      sysConfigBody.remarks = form.value.description;
      await SystemConfigControllerUpdate(form.value.confSelect, sysConfigBody);
    }

    alertSuccess("更新成功");
    visible.value = false;
    emit("saved");
  }
};

defineExpose({ open });
</script>
<style lang="scss" scoped>
.add-btn {
  margin-left: 10px;
}
</style>
