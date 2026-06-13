/**
 * 参数配置页面组装工具。
 *
 * 重构后【参数配置】页面的布局由 ConfigGroup（分组）与 ConfigGroupItem（分组项）两个集合持久化，
 * 配置值仍存放在 SystemConfig 集合中。前端读取页面时由后端把分组+分组项组装成与历史一致的
 * SystemConfigPage 结构（额外带上 _id 供前端做细粒度编辑；不含 allowFetch/isOpen，
 * 这两个字段由 getAll 返回的值文档提供）。
 *
 * 本文件仅包含纯函数，便于单元测试，不依赖 Mongoose。
 */

export interface ConfigPageGroupLink {
    linkName?: string;
    linkUrl?: string;
}

/** 组装入参：分组（来自 ConfigGroup 文档或普通对象） */
export interface AssembleGroupInput {
    _id?: any;
    name: string;
    description?: string;
    sortAsc?: number;
    linkArr?: ConfigPageGroupLink[];
}

/** 组装入参：分组项（来自 ConfigGroupItem 文档或普通对象） */
export interface AssembleItemInput {
    _id?: any;
    groupId: any;
    confSelect: string;
    confType?: string;
    labelName?: string;
    description?: string;
    dom?: string;
    dataUrl?: string;
    dataLabel?: string;
    dataValue?: string;
    sortAsc?: number;
    defaultValue?: string;
}

export interface AssembledConfigItem {
    _id?: any;
    confSelect: string;
    confType?: string;
    labelName?: string;
    description?: string;
    dom?: string;
    dataUrl?: string;
    dataLabel?: string;
    dataValue?: string;
    sortAsc: number;
    defaultValue?: string;
}

export interface AssembledConfigGroup {
    _id?: any;
    name: string;
    description?: string;
    sortAsc: number;
    linkArr?: ConfigPageGroupLink[];
    configItem: AssembledConfigItem[];
}

export interface AssembledConfigPage {
    group: AssembledConfigGroup[];
}

function toKey(value: any): string {
    return value === undefined || value === null ? '' : String(value);
}

function bySortAsc(a: { sortAsc?: number }, b: { sortAsc?: number }): number {
    return (a.sortAsc ?? 0) - (b.sortAsc ?? 0);
}

/**
 * 把分组与分组项组装为 SystemConfigPage 结构。
 * - 分组、分组项均按 sortAsc 升序排列；
 * - groupId 无法匹配到分组的孤儿分组项会被忽略；
 * - 输出携带 _id，但不输出 allowFetch/isOpen（由值文档经 getAll 提供）。
 */
export function assembleConfigPage(
    groups: AssembleGroupInput[] | undefined,
    items: AssembleItemInput[] | undefined,
): AssembledConfigPage {
    const itemsByGroup = new Map<string, AssembleItemInput[]>();
    for (const item of items || []) {
        const key = toKey(item.groupId);
        const bucket = itemsByGroup.get(key);
        if (bucket) {
            bucket.push(item);
        } else {
            itemsByGroup.set(key, [item]);
        }
    }

    const group: AssembledConfigGroup[] = (groups || [])
        .slice()
        .sort(bySortAsc)
        .map((g) => {
            const configItem: AssembledConfigItem[] = (itemsByGroup.get(toKey(g._id)) || [])
                .slice()
                .sort(bySortAsc)
                .map((it) => ({
                    _id: it._id,
                    confSelect: it.confSelect,
                    confType: it.confType,
                    labelName: it.labelName,
                    description: it.description,
                    dom: it.dom,
                    dataUrl: it.dataUrl,
                    dataLabel: it.dataLabel,
                    dataValue: it.dataValue,
                    sortAsc: it.sortAsc ?? 0,
                    defaultValue: it.defaultValue,
                }));
            return {
                _id: g._id,
                name: g.name,
                description: g.description,
                sortAsc: g.sortAsc ?? 0,
                linkArr: g.linkArr,
                configItem,
            };
        });

    return { group };
}

/** 组装并序列化为 JSON 字符串（getSystemPageConfig 的返回值与历史保持一致：字符串）。 */
export function assembleConfigPageString(
    groups: AssembleGroupInput[] | undefined,
    items: AssembleItemInput[] | undefined,
): string {
    return JSON.stringify(assembleConfigPage(groups, items));
}
