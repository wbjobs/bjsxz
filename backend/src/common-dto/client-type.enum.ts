/**
 * 客户端（端）类型：同一会员可在多端同时在线
 */
export enum CLIENT_TYPE {
    /** 微信小程序 */
    miniProgram = 'miniProgram',
    /** 后台管理端 */
    admin = 'admin',
}

/** 所有端类型，推送未指定端时默认全部 */
export const ALL_CLIENT_TYPES: CLIENT_TYPE[] = Object.values(CLIENT_TYPE);

/**
 * 把握手参数/任意输入归一化为合法的端类型，非法或缺省时回退到小程序
 * @param value 握手 query.client 等原始值
 */
export const toClientType = (value: any): CLIENT_TYPE => {
    return ALL_CLIENT_TYPES.includes(value) ? value : CLIENT_TYPE.miniProgram;
};
