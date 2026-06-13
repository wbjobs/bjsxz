<template>
  <div>
    <el-button
      v-if="isDev"
      type="primary"
      class="add-group-btn"
      @click="openEditGroup(null)"
      >新增配置组</el-button
    >
    <el-switch v-if="isDev" v-model="isDev"></el-switch>
    <div class="list-box">
      <div
        class="cell"
        v-for="(groupItem, index) in groupList"
        :key="groupItem.uuid || groupItem.name"
      >
        <div class="update">
          <span class="title">{{ groupItem.name }}</span>
          <el-button
            v-loading="ConfigSaveLoading[groupItem.uuid]"
            type="primary"
            @click="save(groupItem)"
            >保存</el-button
          >
          <span class="link">
            <a
              v-for="link in groupItem.linkArr"
              :key="link.linkName"
              :href="link.linkUrl"
              target="_blank"
              >{{ link.linkName }}</a
            >
          </span>
          <span v-if="isDev">
            <el-button
              type="text"
              @click="openEditItem(groupItem, null)"
              >新增配置项</el-button
            >
            <el-button type="text" @click="openEditGroup(groupItem)"
              >编辑</el-button
            >
            <el-popconfirm
              confirm-button-text="确定"
              cancel-button-text="取消"
              confirm-button-type="danger"
              title="确定删除吗？"
              @confirm="delGroup(groupItem)"
            >
              <template #reference>
                <el-button type="text">删除</el-button>
              </template>
            </el-popconfirm>
          </span>
          <div class="description" v-if="groupItem.description">
            说明： {{ groupItem.description }}
          </div>
        </div>
        <div class="payment">
          <el-form
            v-if="groupItem.configItem?.length"
            label-width="120px"
            :inline="false"
            style="max-width: 688px"
          >
            <FormItem
              v-for="(configItem, cIndex) in groupItem.configItem"
              :key="configItem.confSelect"
              :configGroupItem="configItem"
              :defaultValue="configItem.defaultValue"
              :groupName="groupItem.name"
              :resData="
                configItem.confSelect
                  ? ConfigResValueList[configItem.confSelect]
                  : null
              "
              @change="formItemChange"
            >
              <template #default>
                <span v-if="isDev">
                  <el-button
                    type="text"
                    @click="copyString(configItem.confSelect)"
                    >{{ configItem.confSelect }} 复制</el-button
                  >
                  <el-button
                    type="text"
                    @click="openEditItem(groupItem, configItem)"
                    >编辑</el-button
                  >
                  <el-popconfirm
                    confirm-button-text="确定"
                    cancel-button-text="取消"
                    confirm-button-type="danger"
                    title="确定删除吗？"
                    @confirm="delConfigItem(configItem)"
                  >
                    <template #reference>
                      <el-button type="text">删除</el-button>
                    </template>
                  </el-popconfirm>
                </span>
              </template>
            </FormItem>
          </el-form>
          <div v-else>
            <el-button
              type="text"
              @click="openEditItem(groupItem, null)"
              >新增配置项</el-button
            >
          </div>
        </div>
      </div>
    </div>
    <EditGrepItem ref="EditGroupRef" @saved="loadGroups"></EditGrepItem>
    <EditGrep ref="EditItemRef" @saved="loadGroups"></EditGrep>
  </div>
</template>
<script lang="ts" setup>
import { onMounted, ref } from "vue";
import EditGrep from "./components/EditGrep.vue";
import EditGrepItem from "./components/EditGrepItem.vue";
import FormItem from "./components/FormItem.vue";
import { alertSuccess, alertWarning } from "@/utils/message";
import { copyString } from "@/utils/tools";
import { SystemConfigControllerGetAll } from "@/api/SystemConfigControllerApi";
import {
  ConfigGroupControllerList,
  ConfigGroupControllerSaveValues,
  ConfigGroupControllerDelete,
  ConfigGroupItemControllerDelete,
} from "@/api/ConfigGroupControllerApi";
import type { ConfigGroupResponse, ConfigGroupItemDto } from "@/api/ConfigGroupControllerApi";
import type { SystemConfigDto } from "@/api/dto/SystemConfigDto";

const groupList = ref<ConfigGroupResponse[]>([]);
const isDev = ref(window.location.hostname == "localhost");
const ConfigValueList = ref({} as any);
const ConfigResValueList = ref({} as any);
const ConfigSaveLoading = ref({} as any);

const EditGroupRef = ref();
const EditItemRef = ref();

const formItemChange = (
  groupName: string,
  configGroupItem: ConfigGroupItemDto,
  value: string
) => {
  if (configGroupItem.confSelect && ConfigValueList.value[groupName]) {
    ConfigValueList.value[groupName][configGroupItem.confSelect] = value;
  }
};

const save = async (group: ConfigGroupResponse) => {
  const key = group.uuid;
  ConfigSaveLoading.value[key] = true;
  try {
    const values = ConfigValueList.value[group.name] || {};
    const {
      data: { status, message },
    } = await ConfigGroupControllerSaveValues(group.uuid, values);
    if (status == 1) {
      alertSuccess("保存成功");
    } else {
      alertWarning(message);
    }
  } catch (e) {
    alertWarning("保存失败");
  } finally {
    ConfigSaveLoading.value[key] = false;
  }
};

const openEditGroup = (group: ConfigGroupResponse | null) => {
  EditGroupRef.value.open(group);
};

const openEditItem = (
  group: ConfigGroupResponse,
  configItem: ConfigGroupItemDto | null
) => {
  EditItemRef.value.open(group.uuid, configItem);
};

const delGroup = async (group: ConfigGroupResponse) => {
  const {
    data: { status, message },
  } = await ConfigGroupControllerDelete(group.uuid);
  if (status == 1) {
    alertSuccess("删除成功");
    await loadGroups();
  } else {
    alertWarning(message);
  }
};

const delConfigItem = async (configItem: ConfigGroupItemDto) => {
  const {
    data: { status, message },
  } = await ConfigGroupItemControllerDelete(configItem._id);
  if (status == 1) {
    alertSuccess("删除成功");
    await loadGroups();
  } else {
    alertWarning(message);
  }
};

const paramInit = () => {
  groupList.value.forEach((item) => {
    if (item.name && !ConfigValueList.value[`${item.name}`]) {
      ConfigValueList.value[`${item.name}`] = {};
    }
    if (item.uuid && !ConfigSaveLoading.value[`${item.uuid}`]) {
      ConfigSaveLoading.value[`${item.uuid}`] = false;
    }
  });
};

const loadGroups = async () => {
  const {
    data: { status, data, message },
  } = await ConfigGroupControllerList();
  if (status == 1) {
    groupList.value = data || [];
    paramInit();
  } else {
    alertWarning(message);
  }
};

onMounted(async () => {
  await loadGroups();
  const {
    data: { status, data: resData, message },
  } = await SystemConfigControllerGetAll();
  if (status == 1) {
    resData.forEach((item: SystemConfigDto) => {
      if (item.confSelect) {
        ConfigResValueList.value[item.confSelect] = item;
      }
    });
  } else {
    alertWarning(message);
  }
});
</script>

<script lang="ts">
export default {
  name: "parameter",
};
</script>
<style lang="scss" scoped>
.list-box {
  padding: 20px;

  .cell {
    .update {
      border-bottom: 1px solid #ababab;
      padding-bottom: 10px;

      span.title {
        color: #222;
        font-size: 16px;
        font-weight: bold;
        margin-right: 20px;
      }
      .link {
        margin-left: 10px;
        font-size: 12px;
        margin-right: 20px;
        a {
          margin-left: 10px;
        }
      }
    }
    .description {
      color: #888;
      font-size: 13x;
      margin: 8px 0;
      margin-bottom: 0;
    }

    .items {
      padding: 10px 0;

      .list {
        display: flex;
        align-items: center;
        margin-bottom: 10px;

        span {
          cursor: pointer;
        }
      }
    }

    .Grade {
      display: flex;
      flex-wrap: wrap;
      padding: 20px 0;

      .Grade-cells {
        width: 48%;
        flex-shrink: 0;

        .Grade-title {
          margin-bottom: 10px;
        }
      }

      .Grade-cells:nth-child(odd) {
        margin-right: 4%;
      }
    }

    .Mall {
      padding: 10px 0;
    }

    .Reflect {
      padding: 10px 0;
    }

    .Luckdraw {
      padding: 10px 0;
    }

    .apiReset {
      padding: 10px 0;
      display: flex;

      .apiReset-cells {
        span {
          color: #ccc;
        }
      }
    }

    .payment {
      padding: 10px 0;
    }
  }
}
.add-group-btn {
  margin: 10px;
}
</style>
