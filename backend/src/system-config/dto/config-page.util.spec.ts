import { assembleConfigPage, assembleConfigPageString } from './config-page.util';

describe('assembleConfigPage', () => {
    it('按 sortAsc 升序排列分组，并把分组项归入对应分组后按 sortAsc 升序排列', () => {
        const groups = [
            { _id: 'g2', name: 'B', sortAsc: 2 },
            {
                _id: 'g1',
                name: 'A',
                sortAsc: 1,
                linkArr: [{ linkName: 'x', linkUrl: 'http://x' }],
            },
        ];
        const items = [
            { _id: 'i1', groupId: 'g1', confSelect: 'DC00010002', dom: 'Input', sortAsc: 2 },
            { _id: 'i2', groupId: 'g1', confSelect: 'DC00010001', dom: 'Password', sortAsc: 1 },
            { _id: 'i3', groupId: 'g2', confSelect: 'DC00020001', dom: 'Swatch', sortAsc: 0 },
        ];

        const page = assembleConfigPage(groups, items);

        expect(page.group.map((g) => g.name)).toEqual(['A', 'B']);
        expect(page.group.map((g) => g._id)).toEqual(['g1', 'g2']);
        expect(page.group[0].configItem.map((i) => i.confSelect)).toEqual([
            'DC00010001',
            'DC00010002',
        ]);
        // 排序后 _id 顺序应与 confSelect 顺序一致（i2 在前，i1 在后）
        expect(page.group[0].configItem.map((i) => i._id)).toEqual(['i2', 'i1']);
        expect(page.group[0].linkArr?.[0].linkName).toBe('x');
        expect(page.group[1].configItem.map((i) => i.confSelect)).toEqual(['DC00020001']);
    });

    it('没有分组项的分组返回空 configItem，groupId 无法匹配的孤儿项被忽略', () => {
        const page = assembleConfigPage(
            [{ _id: 'g1', name: 'A', sortAsc: 0 }],
            [{ groupId: 'gX', confSelect: 'DC0', dom: 'Input', sortAsc: 0 }],
        );
        expect(page.group[0].configItem).toEqual([]);
    });

    it('组装结果不包含 allowFetch/isOpen（这些字段由值文档提供）', () => {
        const s = assembleConfigPageString(
            [{ _id: 'g1', name: 'A', sortAsc: 0 }],
            [
                {
                    _id: 'i1',
                    groupId: 'g1',
                    confSelect: 'DC1',
                    dom: 'Input',
                    sortAsc: 0,
                    defaultValue: 'd',
                    dataUrl: '/api/x',
                    dataLabel: 'label',
                    dataValue: 'value',
                },
            ],
        );
        expect(s).not.toContain('allowFetch');
        expect(s).not.toContain('isOpen');

        const parsed = JSON.parse(s);
        expect(parsed.group[0].configItem[0]).toMatchObject({
            _id: 'i1',
            confSelect: 'DC1',
            dom: 'Input',
            defaultValue: 'd',
            dataUrl: '/api/x',
            dataLabel: 'label',
            dataValue: 'value',
        });
    });

    it('兼容空/未定义入参', () => {
        expect(assembleConfigPage([], [])).toEqual({ group: [] });
        expect(assembleConfigPage(undefined, undefined)).toEqual({ group: [] });
    });
});
