/**
 * 配置分组管理 API
 */
import axios from 'axios';

export interface GroupLink {
    linkName: string;
    linkUrl: string;
}

export interface ConfigGroupDto {
    _id?: string;
    uuid?: string;
    name?: string;
    description?: string;
    linkArr?: GroupLink[];
    sortAsc?: number;
}

export interface ConfigGroupItemDto {
    _id?: string;
    groupUuid?: string;
    confSelect?: string;
    confType?: string;
    labelName?: string;
    allowFetch?: boolean;
    isOpen?: boolean;
    description?: string;
    dom?: string;
    dataUrl?: string;
    dataLabel?: string;
    dataValue?: string;
    sortAsc?: number;
    defaultValue?: string;
}

export interface ConfigGroupResponse extends ConfigGroupDto {
    configItem: ConfigGroupItemDto[];
}

/**
 * 获取所有配置分组（含分组项）
 */
export const ConfigGroupControllerList = (config?: any) => {
    return axios.get('/api/configGroup/list', { ...config });
};

/**
 * 创建配置分组
 */
export const ConfigGroupControllerCreate = (data: ConfigGroupDto, config?: any) => {
    return axios.post('/api/configGroup/create', data, config);
};

/**
 * 更新配置分组
 */
export const ConfigGroupControllerUpdate = (uuid: string, data: ConfigGroupDto, config?: any) => {
    return axios.post(`/api/configGroup/update/${uuid}`, data, config);
};

/**
 * 删除配置分组
 */
export const ConfigGroupControllerDelete = (uuid: string, config?: any) => {
    return axios.delete(`/api/configGroup/delete/${uuid}`, config);
};

/**
 * 创建配置分组项
 */
export const ConfigGroupItemControllerCreate = (data: ConfigGroupItemDto, config?: any) => {
    return axios.post('/api/configGroup/item/create', data, config);
};

/**
 * 更新配置分组项
 */
export const ConfigGroupItemControllerUpdate = (id: string, data: ConfigGroupItemDto, config?: any) => {
    return axios.post(`/api/configGroup/item/update/${id}`, data, config);
};

/**
 * 删除配置分组项
 */
export const ConfigGroupItemControllerDelete = (id: string, config?: any) => {
    return axios.delete(`/api/configGroup/item/delete/${id}`, config);
};

/**
 * 批量保存分组下所有配置值
 * values: { confSelect: confValue }
 */
export const ConfigGroupControllerSaveValues = (uuid: string, values: Record<string, string>, config?: any) => {
    return axios.post(`/api/configGroup/saveValues/${uuid}`, values, config);
};

/**
 * 从 SYSTEM_PAGE_CONFIG 迁移数据（一次性）
 */
export const ConfigGroupControllerMigrate = (config?: any) => {
    return axios.post('/api/configGroup/migrate', {}, config);
};
