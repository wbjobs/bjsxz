export type IntegrateAction = 'added' | 'skipped-exists' | 'missing-marker';

export interface IntegrateResult {
    content: string;
    action: IntegrateAction;
}

const IMPORT_END = '// #endregion auto-gen-import';
const MODULE_END = '// #endregion auto-gen-module';
const ROUTE_END = '// #endregion auto-gen-route';

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 纯字符串注入器：把生成的模块/路由幂等地写入带标记的源文件。
 * 不做任何文件读写，便于单元测试；文件 IO 由 DevTools 负责。
 */
export class AutoIntegrate {
    /**
     * 把后端模块注册到 app.module：补 import 行 + imports 数组项。
     * - 若该模块类已在文件中出现（数组内或手动 import），跳过；
     * - 若缺少标记，原样返回，不破坏手改代码。
     */
    registerBackendModule(
        content: string,
        opts: { className: string; importPath: string },
    ): IntegrateResult {
        const { className, importPath } = opts;
        const exists = new RegExp(`\\b${escapeRegExp(className)}\\b`).test(content);
        if (exists) {
            return { content, action: 'skipped-exists' };
        }
        if (!content.includes(IMPORT_END) || !content.includes(MODULE_END)) {
            return { content, action: 'missing-marker' };
        }
        let next = this.insertBeforeMarker(
            content,
            IMPORT_END,
            `import { ${className} } from '${importPath}';`,
        );
        next = this.insertBeforeMarker(next, MODULE_END, `${className},`);
        return { content: next, action: 'added' };
    }

    /**
     * 把前端页面路由注册到 extend/business 的 children。
     * - 以路由 name 作为唯一标识做存在性判断；
     * - 缺少标记则原样返回。
     */
    registerFrontendRoute(
        content: string,
        opts: { path: string; name: string; componentPath: string; title: string },
    ): IntegrateResult {
        const { path, name, componentPath, title } = opts;
        const exists = new RegExp(`name:\\s*['"]${escapeRegExp(name)}['"]`).test(content);
        if (exists) {
            return { content, action: 'skipped-exists' };
        }
        if (!content.includes(ROUTE_END)) {
            return { content, action: 'missing-marker' };
        }
        const re = new RegExp(`^([ \\t]*)${escapeRegExp(ROUTE_END)}`, 'm');
        const next = content.replace(re, (match: string, indent: string) => {
            const block =
                `${indent}{\n` +
                `${indent}    path: '${path}',\n` +
                `${indent}    component: () => import('${componentPath}'),\n` +
                `${indent}    name: '${name}',\n` +
                `${indent}    meta: { title: '${title}' }\n` +
                `${indent}},`;
            return `${block}\n${match}`;
        });
        return { content: next, action: 'added' };
    }

    /** 在标记行之前插入一行，沿用标记行的缩进。 */
    private insertBeforeMarker(content: string, markerText: string, line: string): string {
        const re = new RegExp(`^([ \\t]*)${escapeRegExp(markerText)}`, 'm');
        return content.replace(re, (match: string, indent: string) => `${indent}${line}\n${match}`);
    }
}
