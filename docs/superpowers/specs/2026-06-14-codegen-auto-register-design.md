# 代码生成自动接入设计

## 概述

代码生成器目前只负责输出文件，开发者还需手动完成三步：注册后端模块（`app.module.ts`）、注册前端路由（`router/extend/business.ts`）、挂载菜单权限（`createMenu` API）。本设计将这三步集成为可选的自动接入流程，在生成 UI 中提供开关控制，生成完成后自动执行注册并反馈结果。

## 目标

- 生成代码后自动完成模块注册、路由注册、菜单创建三个接入步骤
- 用户可通过 UI 开关分别控制每个步骤是否执行
- 重复生成时幂等处理（已存在的跳过并提示）
- 不破坏已有手改代码（AST 级精准修改）
- 预览模式（`isTemp`）下不执行注册

## 架构决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 注册逻辑放在哪 | 扩展 `DevTools` 类 | 最小改动，复用已有上下文（PATH_CONF、命名工具） |
| 文件修改策略 | ts-morph AST 解析 | 精准定位插入点，不影响其他代码和注释 |
| 幂等策略 | 检测已存在则跳过 + 返回提示 | 安全，支持重复生成 |
| 路由归属 | 统一放 `business.ts` | 与现有约定（`createMenu` 的 `/business/xxx`）一致 |
| 反馈方式 | 后端返回结构化结果，前端弹窗展示 | 用户明确知道每步的执行状态 |

## 数据流

```
CreateConf.vue (UI 开关)
    │
    ▼
CreateCodeConfDto.autoRegister (新增字段)
    │
    ▼
SystemDevService.createCode()
    ├── 现有: 生成代码文件 (DevTools)
    └── 新增: 自动接入步骤
        ├── autoRegister.module  → devTools.registerModule()   → 修改 app.module.ts
        ├── autoRegister.route   → devTools.registerRoute()    → 修改 extend/business.ts
        └── autoRegister.menu    → this.createMenu(UUID)       → 写入 MongoDB (复用现有)
    │
    ▼
RegisterResult → 前端弹窗展示
```

## DTO 扩展

`create-code-conf.dto.ts` 新增：

```typescript
export class AutoRegisterConf {
    @ApiProperty({ description: '是否自动注册后端模块', required: false })
    module: boolean;
    @ApiProperty({ description: '是否自动注册前端路由', required: false })
    route: boolean;
    @ApiProperty({ description: '是否自动创建菜单+权限', required: false })
    menu: boolean;
}
```

`CreateCodeConfDto` 新增字段：

```typescript
@ApiProperty({ description: '自动接入配置', required: false })
autoRegister: AutoRegisterConf;
```

## 后端模块注册 (app.module.ts)

`DevTools.registerModule()` 方法：

1. 用 ts-morph 加载 `app.module.ts`
2. 检查是否已存在同名 import 声明（按 `moduleSpecifier` 匹配）
3. 已存在 → 返回 `{ status: 'skipped' }`
4. 不存在 → 添加 import 声明 + 在 `@Module` 装饰器的 `imports` 数组中追加模块引用
5. `sourceFile.saveSync()` 保存

保护手改代码：ts-morph 只修改 import 声明和 imports 数组节点，文件中其他代码、注释、格式不受影响。

## 前端路由注册 (extend/business.ts)

`DevTools.registerRoute()` 方法：

1. 用 ts-morph 加载 `business.ts`
2. 找到 `rotes` 变量（保持现有拼写）→ 第一个元素（`/business` 父路由）→ `children` 数组
3. 遍历 children 检查是否已存在 `path: '{camelCaseName}'` 的路由
4. 已存在 → 返回 `{ status: 'skipped' }`
5. 不存在 → 追加路由条目：

```typescript
{
    path: '{camelCaseName}',
    component: () => import('@/views/{camelCaseName}/Index.vue'),
    name: '{camelCaseName}',
    meta: { title: '{模块中文名}' }
}
```

与 `menuActive` 对齐：路由 `path` 使用 `getSmallModuleTitle(nameEn)`，与 `createMenu()` 生成的 `menuActive: /business/{camelCaseName}` 完全一致，运行时 `routerGlobal.ts` 的权限匹配天然打通。

## 菜单自动创建

复用现有 `SystemDevService.createMenu(UUID)` 方法，但需调整异常处理：当前 `createMenu()` 在菜单已存在时 `throw new Error("无需重复挂载")`，在自动接入流程中需要 try-catch 将其转为 `{ status: 'skipped', reason: '菜单已存在' }` 而非向上抛错。

注意：`createCode()` 方法当前返回 void，需变更为返回 `RegisterResult`，controller 层对应调整响应结构。

## 结果反馈

返回结构：

```typescript
interface RegisterItemResult {
    status: 'added' | 'skipped' | 'error';
    detail?: string;
    reason?: string;
}

interface RegisterResult {
    module: RegisterItemResult | null;
    route: RegisterItemResult | null;
    menu: RegisterItemResult | null;
}
```

`createCode()` 方法签名变更为返回 `RegisterResult`，controller 将其包含在标准响应中。

## UI 改动

### CreateConf.vue 生成配置弹窗

在现有后端/前端文件选择区块下方新增 "自动接入" 区块：

- 三个 Switch 开关：注册后端模块、注册前端路由、挂载菜单+权限
- 当 `isTemp`（临时路径/预览模式）为 true 时，自动接入区块整体禁用
- 默认值：三个开关均开启

### 生成完成弹窗

生成完成后弹出结果对话框，分条展示每个步骤的执行状态：

- `added` → 绿色对勾 + 操作详情
- `skipped` → 灰色跳过图标 + 跳过原因
- `error` → 红色叉号 + 错误信息
- `null` → 不展示（该步骤未启用）

## 依赖

- 新增 npm 依赖：`ts-morph`（后端 `package.json`）
- ts-morph 仅在本地开发环境使用（代码生成功能本身就是开发工具），不影响生产运行时

## 边界与约束

1. **仅本地开发环境可用**：`DevTools` 构造函数已有此检查（`PATH_CONF.backend` 存在性验证），注册方法同样受此保护
2. **预览模式不注册**：`isTemp === true` 时 `autoRegister` 被忽略，避免污染真实文件
3. **单模块注册**：每次生成只注册一个模块，不支持批量
4. **路由固定 business 分组**：不做路由分组选择，统一放入 `business.ts`
5. **不修改已有路由/模块**：只追加，不更新不删除
