/**
 * 一次性数据迁移脚本：自定义配置（参数配置页面）重构。
 *
 * 把 systemconfigs 集合中的 DC00000001（SYSTEM_PAGE_CONFIG，整页布局 JSON）拆分为：
 *   - configgroups      分组（name / description / sortAsc / linkArr）
 *   - configgroupitems  分组项（groupId 关联分组 + confSelect/confType 等渲染元数据）
 * 并删除 DC00000001 布局值文档。
 *
 * 业务参数“值文档”（DC0003/DC0004/DC0005/DC0009/... ）保持不变，
 * 因此短信、支付、公众号等按 confSelect/confType 读取值的逻辑完全不受影响。
 * allowFetch / isOpen 不迁移到分组项，由值文档作为唯一来源。
 *
 * 用法：
 *   MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DB=baigao node db/migrate-config-page.js
 * 默认连接 mongodb://127.0.0.1:27017 的 baigao 库。脚本可重复执行（幂等）。
 */
const { MongoClient, ObjectId } = require('mongodb');

const SYSTEM_PAGE_CONFIG = 'DC00000001';
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGODB_DB || 'baigao';

function defined(obj, key) {
    return obj[key] !== undefined ? { [key]: obj[key] } : {};
}

(async () => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db(dbName);
        const systemconfigs = db.collection('systemconfigs');
        const groupsCol = db.collection('configgroups');
        const itemsCol = db.collection('configgroupitems');

        const layout = await systemconfigs.findOne({ confSelect: SYSTEM_PAGE_CONFIG });
        if (!layout) {
            console.log('[migrate] 未找到 DC00000001 布局文档，可能已完成迁移，跳过。');
            return;
        }

        let page;
        try {
            page = JSON.parse(layout.confValue);
        } catch (e) {
            console.error('[migrate] 解析 DC00000001.confValue 失败，已中止：', e.message);
            process.exitCode = 1;
            return;
        }
        const groups = (page && page.group) || [];

        let groupCount = 0;
        let itemCount = 0;
        for (let gi = 0; gi < groups.length; gi++) {
            const g = groups[gi];

            // 幂等：同名分组已存在则复用其 _id，否则新建
            let groupId;
            const existedGroup = await groupsCol.findOne({ name: g.name });
            if (existedGroup) {
                groupId = existedGroup._id;
            } else {
                groupId = new ObjectId();
                await groupsCol.insertOne({
                    _id: groupId,
                    name: g.name,
                    ...defined(g, 'description'),
                    sortAsc: g.sortAsc == null ? gi : g.sortAsc,
                    ...(g.linkArr ? { linkArr: g.linkArr } : {}),
                    fileIds: [],
                    __v: 0,
                });
                groupCount++;
            }

            const items = g.configItem || [];
            for (const it of items) {
                // 幂等：confSelect 全局唯一，已存在则跳过
                const existedItem = await itemsCol.findOne({ confSelect: it.confSelect });
                if (existedItem) {
                    continue;
                }
                await itemsCol.insertOne({
                    _id: new ObjectId(),
                    groupId: groupId.toString(),
                    confSelect: it.confSelect,
                    ...defined(it, 'confType'),
                    ...defined(it, 'labelName'),
                    ...defined(it, 'description'),
                    ...defined(it, 'dom'),
                    ...defined(it, 'dataUrl'),
                    ...defined(it, 'dataLabel'),
                    ...defined(it, 'dataValue'),
                    sortAsc: it.sortAsc == null ? 0 : it.sortAsc,
                    ...defined(it, 'defaultValue'),
                    // 注意：allowFetch / isOpen 不迁移，由值文档(systemconfigs)单一来源
                    fileIds: [],
                    __v: 0,
                });
                itemCount++;
            }
        }

        // 删除旧的整页布局值文档（巨型 JSON 不再需要）
        await systemconfigs.deleteOne({ confSelect: SYSTEM_PAGE_CONFIG });

        console.log(
            `[migrate] 完成：新增分组 ${groupCount} 个，新增分组项 ${itemCount} 个，已删除 ${SYSTEM_PAGE_CONFIG} 布局文档。`,
        );
    } finally {
        await client.close();
    }
})().catch((e) => {
    console.error('[migrate] 迁移失败：', e);
    process.exit(1);
});
