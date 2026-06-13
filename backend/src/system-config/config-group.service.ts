import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { ConfigGroup, ConfigGroupDocument, ConfigGroupItem, ConfigGroupItemDocument } from './dto/config-group.schema';
import { SystemConfig, SystemConfigDocument } from './dto/system-config.schema';
import { SYSTEM_PAGE_CONFIG } from './dto/system-config-page.dto';

@Injectable()
export class ConfigGroupService {

    constructor(
        @InjectModel(ConfigGroup.name) private configGroupModel: Model<ConfigGroupDocument>,
        @InjectModel(ConfigGroupItem.name) private configGroupItemModel: Model<ConfigGroupItemDocument>,
        @InjectModel(SystemConfig.name) private systemConfigModel: Model<SystemConfigDocument>,
    ) { }

    /**
     * 获取所有分组（含分组项，按 sortAsc 排序）
     */
    async getAllGroups(): Promise<any[]> {
        const groups = await this.configGroupModel.find().sort({ sortAsc: 1 });
        const result = [];
        for (const group of groups) {
            const items = await this.configGroupItemModel
                .find({ groupUuid: group.uuid })
                .sort({ sortAsc: 1 });
            result.push({
                _id: group._id,
                uuid: group.uuid,
                name: group.name,
                description: group.description,
                linkArr: group.linkArr || [],
                sortAsc: group.sortAsc,
                configItem: items,
            });
        }
        return result;
    }

    // ========== 分组 CRUD ==========

    async createGroup(group: Partial<ConfigGroup>): Promise<ConfigGroup> {
        group.uuid = uuidv4();
        const existing = await this.configGroupModel.findOne({ name: group.name });
        if (existing) {
            throw new Error('分组名称已存在');
        }
        return new this.configGroupModel(group).save();
    }

    async updateGroup(uuid: string, group: Partial<ConfigGroup>): Promise<any> {
        delete group.uuid;
        delete group._id;
        if (group.name) {
            const existing = await this.configGroupModel.findOne({ name: group.name, uuid: { $ne: uuid } });
            if (existing) {
                throw new Error('分组名称已存在');
            }
        }
        return this.configGroupModel.updateOne({ uuid }, { $set: group });
    }

    async deleteGroup(uuid: string): Promise<any> {
        const items = await this.configGroupItemModel.find({ groupUuid: uuid });
        if (items.length > 0) {
            throw new Error('请先删除该分组下的所有配置项');
        }
        return this.configGroupModel.deleteOne({ uuid });
    }

    // ========== 分组项 CRUD ==========

    async createItem(item: Partial<ConfigGroupItem>): Promise<ConfigGroupItem> {
        const group = await this.configGroupModel.findOne({ uuid: item.groupUuid });
        if (!group) {
            throw new Error('分组不存在');
        }
        const existing = await this.configGroupItemModel.findOne({ confSelect: item.confSelect });
        if (existing) {
            throw new Error('该配置项已存在于分组中');
        }
        return new this.configGroupItemModel(item).save();
    }

    async updateItem(id: string, item: Partial<ConfigGroupItem>): Promise<any> {
        delete item._id;
        return this.configGroupItemModel.updateOne({ _id: id }, { $set: item });
    }

    async deleteItem(id: string): Promise<any> {
        return this.configGroupItemModel.deleteOne({ _id: id });
    }

    /**
     * 批量保存指定分组下所有配置项的值
     * values: { confSelect: confValue } 键值对
     */
    async saveGroupValues(groupUuid: string, values: Record<string, string>, req: any): Promise<void> {
        const items = await this.configGroupItemModel.find({ groupUuid });
        const updatePromises = items.map(async (item) => {
            if (item.confSelect && values[item.confSelect] !== undefined) {
                const confValue = values[item.confSelect];
                const old = await this.systemConfigModel.findOne({ confSelect: item.confSelect });

                const updateData: any = {
                    updateUser: req?.user?.userName,
                    updateDate: new Date(),
                };

                if (old?.isSet && !old?.allowFetch && (confValue === '' || confValue === undefined)) {
                    // 已设置 + 不可查看 + 空值 = 不修改
                } else if (confValue !== '' && confValue !== undefined) {
                    updateData.confValue = confValue;
                    updateData.isSet = true;
                } else {
                    updateData.confValue = confValue;
                    updateData.isSet = false;
                }

                await this.systemConfigModel.updateOne(
                    { confSelect: item.confSelect },
                    { $set: updateData }
                );
            }
        });
        await Promise.all(updatePromises);
    }

    /**
     * 一次性迁移：从 SYSTEM_PAGE_CONFIG JSON 解析分组数据写入新集合
     */
    async migrateFromPageConfig(): Promise<{ groups: number; items: number }> {
        const pageConfigStr = await this.systemConfigModel.findOne({ confSelect: SYSTEM_PAGE_CONFIG });
        if (!pageConfigStr?.confValue) {
            throw new Error('未找到 SYSTEM_PAGE_CONFIG 数据');
        }

        const pageConfig = JSON.parse(pageConfigStr.confValue);
        const groups = pageConfig.group || [];
        let groupCount = 0;
        let itemCount = 0;

        for (const g of groups) {
            // 跳过已存在的同名分组
            const existing = await this.configGroupModel.findOne({ name: g.name });
            if (existing) {
                continue;
            }

            const uuid = uuidv4();
            await new this.configGroupModel({
                uuid,
                name: g.name,
                description: g.description || '',
                linkArr: g.linkArr || [],
                sortAsc: g.sortAsc || 0,
            }).save();
            groupCount++;

            const items = g.configItem || [];
            for (const item of items) {
                if (!item.confSelect) continue;
                const existingItem = await this.configGroupItemModel.findOne({ confSelect: item.confSelect });
                if (existingItem) continue;

                await new this.configGroupItemModel({
                    groupUuid: uuid,
                    confSelect: item.confSelect,
                    confType: item.confType || '',
                    labelName: item.labelName || '',
                    allowFetch: item.allowFetch ?? true,
                    isOpen: item.isOpen ?? false,
                    description: item.description || '',
                    dom: item.dom || 'Input',
                    dataUrl: item.dataUrl || '',
                    dataLabel: item.dataLabel || '',
                    dataValue: item.dataValue || '',
                    sortAsc: item.sortAsc || 0,
                    defaultValue: item.defaultValue || '',
                }).save();
                itemCount++;
            }
        }

        return { groups: groupCount, items: itemCount };
    }
}
