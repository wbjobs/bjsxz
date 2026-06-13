import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ObjectId } from "mongodb";
import { Model } from 'mongoose';
import { SystemConfig, SystemConfigDocument } from './dto/system-config.schema';
import { ConfigGroup, ConfigGroupDocument } from './dto/config-group.schema';
import { ConfigGroupItem, ConfigGroupItemDocument } from './dto/config-group-item.schema';
import { assembleConfigPageString } from './dto/config-page.util';

@Injectable()
export class SystemConfigService {

    constructor(
        @InjectModel(SystemConfig.name) private SystemConfigModel: Model<SystemConfigDocument>,
        @InjectModel(ConfigGroup.name) private ConfigGroupModel: Model<ConfigGroupDocument>,
        @InjectModel(ConfigGroupItem.name) private ConfigGroupItemModel: Model<ConfigGroupItemDocument>
    ) { };


    async deleteById(id: string): Promise<any> {
        return this.SystemConfigModel.deleteOne({ _id: new ObjectId(id) });
    }
    async deleteByConfSelect(confSelect: string): Promise<any> {
        return this.SystemConfigModel.deleteOne({ confSelect });
    }
    async create(systemConfig: SystemConfig, req: any): Promise<SystemConfig> {
        systemConfig.updateUser = req?.user?.userName;
        systemConfig.updateDate = new Date();
        systemConfig.addUser = req?.user?.userName;
        systemConfig.addDate = new Date();
        if (systemConfig.confValue !== "" && systemConfig.confValue != undefined) {
            systemConfig.isSet = true;
        } else {
            systemConfig.isSet = false;
        }
        const old = await this.SystemConfigModel.findOne({ confSelect: systemConfig.confSelect });
        if (old) {
            throw Error("配置已存在");
        }
        return new this.SystemConfigModel(systemConfig).save();
    }
    async update(systemConfig: SystemConfig, confSelect: string, req: any): Promise<any> {
        systemConfig.updateUser = req?.user?.userName;
        systemConfig.updateDate = new Date();
        const old = await this.SystemConfigModel.findOne({ confSelect });
        delete systemConfig.addDate;
        delete systemConfig.addUser;
        delete systemConfig.confSelect;
        delete systemConfig.confType;
        // delete systemConfig.isOpen;
        // delete systemConfig.allowFetch;
        if (old.isSet && !old.allowFetch && (systemConfig.confValue === "" || systemConfig.confValue === undefined)) {
            // 已经设置了，且只可设置的项目，空参数时值不做改变
            delete systemConfig.confValue;
            delete systemConfig.updateUser;
            delete systemConfig.updateDate;
        } else if (systemConfig.confValue !== "" && systemConfig.confValue != undefined) {
            systemConfig.isSet = true;
        } else {
            systemConfig.isSet = false;
        }
        return await this.SystemConfigModel.updateOne({ confSelect: confSelect }, { $set: { ...systemConfig } });
    }
    async getAll(isOpen: boolean = false): Promise<SystemConfig[]> {
        const map: any = {};
        if (isOpen) {
            map.isOpen = true;
        }
        return (await this.SystemConfigModel.find(map)).map(item => {
            if (!item.allowFetch) {
                item.confValue = "";
            }
            return item;
        });
    }
    async getDetailById(id: string): Promise<SystemConfig> {
        let map: any = { _id: new ObjectId(id) }
        return await this.SystemConfigModel.findOne(map);
    }
    async getDetailByCode(confSelect: string[]): Promise<SystemConfig[]> {
        return await this.SystemConfigModel.find({ confSelect: { $in: confSelect }, allowFetch: true });
    }
    async getDetailByConfSelect(confSelect: string): Promise<SystemConfig> {
        let map: any = { confSelect: confSelect }
        return await this.SystemConfigModel.findOne(map);
    }
    // 通过配置类型，获取配置对象{confCode:confValue}
    async getConfigObjByConfType(confType: string): Promise<any> {
        const configList = await this.SystemConfigModel.find({ confSelect: { $regex: confType } });
        const config: any = {};
        if (configList.length > 0) {
            configList.forEach(c => {
                config[c.confSelect] = c.confValue;
            })
        }
        return config;
    }
    async getValueByConfSelect(confSelect: string, session?: any): Promise<string> {
        let map: any = { confSelect: confSelect };
        if (session) {
            const config = await this.SystemConfigModel.findOne(map).session(session);
            return config?.confValue;
        } else {
            const config = await this.SystemConfigModel.findOne(map);
            return config?.confValue;
        }

    }
    async getDetailByConfType(confType: string): Promise<SystemConfig[]> {
        let map: any = { confType: confType }
        return await this.SystemConfigModel.find(map);
    }
    /**
     * 获取参数配置页面配置信息。
     * 由分组(ConfigGroup)与分组项(ConfigGroupItem)在服务端组装为与历史一致的页面 JSON 字符串返回，
     * 前端继续 JSON.parse 使用。allowFetch/isOpen 由值文档(getAll)提供，此处不输出。
     * @returns 页面 json 配置信息字符串
     */
    async getSystemPageConfig(): Promise<String> {
        const [groups, items] = await Promise.all([
            this.ConfigGroupModel.find().lean(),
            this.ConfigGroupItemModel.find().lean(),
        ]);
        return assembleConfigPageString(groups as any, items as any);
    }

    // ===== 分组(ConfigGroup)：仅布局信息，配置值仍在 SystemConfig =====
    async createGroup(group: ConfigGroup, req: any): Promise<ConfigGroup> {
        group.addUser = req?.user?.userName;
        group.addDate = new Date();
        group.updateUser = req?.user?.userName;
        group.updateDate = new Date();
        return new this.ConfigGroupModel(group).save();
    }
    async updateGroup(group: ConfigGroup, id: string, req: any): Promise<any> {
        group.updateUser = req?.user?.userName;
        group.updateDate = new Date();
        delete group.addUser;
        delete group.addDate;
        return this.ConfigGroupModel.updateOne({ _id: new ObjectId(id) }, { $set: { ...group } });
    }
    async deleteGroup(id: string): Promise<any> {
        const childCount = await this.ConfigGroupItemModel.countDocuments({ groupId: id });
        if (childCount > 0) {
            throw Error("请先删除分组下的配置项");
        }
        return this.ConfigGroupModel.deleteOne({ _id: new ObjectId(id) });
    }

    // ===== 分组项(ConfigGroupItem)：confSelect(dicCode) 全局唯一，关联值文档 =====
    async createGroupItem(item: ConfigGroupItem, req: any): Promise<ConfigGroupItem> {
        item.addUser = req?.user?.userName;
        item.addDate = new Date();
        item.updateUser = req?.user?.userName;
        item.updateDate = new Date();
        const old = await this.ConfigGroupItemModel.findOne({ confSelect: item.confSelect });
        if (old) {
            throw Error("配置项已存在");
        }
        return new this.ConfigGroupItemModel(item).save();
    }
    async updateGroupItem(item: ConfigGroupItem, id: string, req: any): Promise<any> {
        item.updateUser = req?.user?.userName;
        item.updateDate = new Date();
        delete item.addUser;
        delete item.addDate;
        delete item.confSelect;
        delete item.groupId;
        return this.ConfigGroupItemModel.updateOne({ _id: new ObjectId(id) }, { $set: { ...item } });
    }
    async deleteGroupItem(confSelect: string): Promise<any> {
        return this.ConfigGroupItemModel.deleteOne({ confSelect });
    }
}
