/**
 * 消息管理
 */
import axios from 'axios';

/**
 * sendMessage:发送消息给指定用户（支持批量）
 */
export const MemberMessageControllerSend = (data: { userUUIDs: string[], title: string, content: string, type?: string }, config?: any) => {
    return axios.post(`/api/message/send`, data, config);
}

/**
 * getMessagePage:获取消息分页列表
 */
export const MemberMessageControllerGetPage = (query: { pageSize: number, pageIndex: number, userUUID?: string, status?: number }, config?: any) => {
    return axios.get(`/api/message/getPage`, { params: query, ...config });
}

/**
 * getMessageUnsentCount:获取用户未发送消息数
 */
export const MemberMessageControllerGetUnsentCount = (userUUID: string, config?: any) => {
    return axios.get(`/api/message/getUnsentCount/${userUUID}`, { ...config });
}

/**
 * deleteMessage:删除消息
 */
export const MemberMessageControllerDelete = (id: string, config?: any) => {
    return axios.delete(`/api/message/delete/${id}`, config);
}
