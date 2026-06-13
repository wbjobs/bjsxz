
/**
* 业务参数配置
*/
import axios from 'axios';
import type { SystemConfigDto } from './dto/SystemConfigDto';


/**
* createBindSystemConfig:创建业务参数配置绑定
* 
* @returns 
*/
export const SystemConfigControllerCreate = (data: SystemConfigDto, config?: any) => {
   return axios.post(`/api/systemConfig/create`, data, config);
}
/**
* updateSystemConfig:编辑业务参数配置绑定,data只传confValue即可
* confSelect：confSelect;
* @returns 
*/
export const SystemConfigControllerUpdate = (confSelect: string,data: SystemConfigDto, config?: any) => {
   return axios.post(`/api/systemConfig/update/${confSelect}`, data, config);
}
/**
* deleteSystemConfig:删除业务参数配置绑定
* confSelect：confSelect;
* @returns 
*/
export const SystemConfigControllerDelete = (confSelect: string, config?: any) => {
   return axios.delete(`/api/systemConfig/delete/${confSelect}`, config);
}
             
/**
* getAllSystemConfig:获取所有配置信息
* 
* @returns 
*/
export const SystemConfigControllerGetAll = ( config?: any) => {
   return axios.get(`/api/systemConfig/getAll`, { ...config });
}
/**
* 获取所有对外开放的配置信息
* 
* @returns 
*/
export const SystemConfigControllerGetOpenAll = ( config?: any) => {
   return axios.get(`/api/systemConfig/getOpenAll`, { ...config });
}
/**
* getSystemConfigDetail: 根据字典code获取系统配置详情,多个code用逗号隔开
* code：code;
* @returns 
*/
export const SystemConfigControllerGetSystemConfigDetail = (code: string, config?: any) => {
   return axios.get(`/api/systemConfig/getSystemConfigDetail/${code}`, { ...config });
}
/**
* getSystemPageConfig:获取【参数配置】页面配置信息
* 
* @returns 
*/
export const SystemConfigControllerGetSystemPageConfig = ( config?: any) => {
   return axios.get(`/api/systemConfig/getSystemPageConfig`, { ...config });
}
/**
* updateSystemPageConfig:新增【参数配置】分组
*
* @returns
*/
export const SystemConfigControllerCreateGroup = (data: any, config?: any) => {
   return axios.post(`/api/systemConfig/createGroup`, data, config);
}
/**
* updateSystemPageConfig:编辑【参数配置】分组
* id：分组_id;
* @returns
*/
export const SystemConfigControllerUpdateGroup = (id: string, data: any, config?: any) => {
   return axios.post(`/api/systemConfig/updateGroup/${id}`, data, config);
}
/**
* updateSystemPageConfig:删除【参数配置】分组(分组下存在配置项时拒绝)
* id：分组_id;
* @returns
*/
export const SystemConfigControllerDeleteGroup = (id: string, config?: any) => {
   return axios.delete(`/api/systemConfig/deleteGroup/${id}`, config);
}
/**
* updateSystemPageConfig:新增【参数配置】分组项
*
* @returns
*/
export const SystemConfigControllerCreateGroupItem = (data: any, config?: any) => {
   return axios.post(`/api/systemConfig/createGroupItem`, data, config);
}
/**
* updateSystemPageConfig:编辑【参数配置】分组项
* id：分组项_id;
* @returns
*/
export const SystemConfigControllerUpdateGroupItem = (id: string, data: any, config?: any) => {
   return axios.post(`/api/systemConfig/updateGroupItem/${id}`, data, config);
}
/**
* updateSystemPageConfig:删除【参数配置】分组项(同时删除其配置值)
* confSelect：confSelect;
* @returns
*/
export const SystemConfigControllerDeleteGroupItem = (confSelect: string, config?: any) => {
   return axios.delete(`/api/systemConfig/deleteGroupItem/${confSelect}`, config);
}
