# 微信公众号用户同步 — 定时任务 + 手动补跑 + 配置开关

## 背景

当前公众号用户同步仅有一个无鉴权的 GET 接口（`/wechat/getAllMpUserInfo`）可手动触发。定时任务（cron）和队列（RabbitMQ）的骨架代码已存在，但核心逻辑全部被注释掉，未串联。`antiShake` 防抖变量声明为 `{}` 而非 `[]`，运行时必定报错。无任务日志记录。

## 目标

1. 每天零点 cron 同步公众号用户，真正可运行
2. 提供带鉴权的手动补跑入口，独立于现有无鉴权接口
3. 配置开关：关闭时 cron 不跑，手动可强制执行
4. WxTaskDto、cron、RabbitMQ、日志全链路接通
5. 防并发 + 防重复全量拉取，保护微信 API 配额

---

## 1. 配置开关

### 数据字典扩展

`DC0014`（微信公众号配置）新增一项：

| 字典键 | 字典值 | 说明 |
|--------|--------|------|
| `是否启用自动同步` | `DC00140003` | 值 `'1'` 开启，`'0'` 关闭 |

`dic-enum.ts` 中 `DC0014` 枚举追加 `'是否启用自动同步' = 'DC00140003'`。

`CONF_TYPE` 枚举追加 `'微信公众号配置' = 'DC0014'`，使后台配置管理页面能识别此类别。

### 开关规则

- 开关关闭：cron `runDay()` 跳过执行，写入任务日志（状态 `skipped`，原因"自动同步已关闭"）
- 开关关闭：手动入口正常执行（标记 trigger = `manual_force`）
- 开关开启：cron 和手动均可执行

### 读取方式

`WxTaskService` 注入 `SystemConfigService`，通过 `getValueByConfSelect('DC00140003')` 读取。

---

## 2. 同步流程

### 防并发锁

使用 Redis 键 `WX_SYNC_LOCK`，TTL 10 分钟：

- 同步开始前通过 `redisCacheService.get()` 检测锁是否存在
- 锁存在 → 直接返回"同步任务正在执行中"
- 锁不存在 → 写入锁，开始同步
- 同步完成或异常后删除锁；异常场景靠 TTL 自动释放

### 冷却检查

同步完成后在 Redis 写入 `WX_SYNC_LAST_TIME`（时间戳），TTL 24h：

- cron 触发时：若距上次同步 < 12h → 跳过，记日志"距上次同步不足12h，跳过"
- 手动强制入口：忽略冷却检查
- `verifyWeChatBinding` 中的 30 分钟节流保持不变（独立场景）

### 调用链路

```
[ Cron 路径 ]
CronTaskService.everyDayAt()
  → wxTaskService.runDay()
    → 检查开关 (DC00140003)
    → 检查冷却 (WX_SYNC_LAST_TIME < 12h)
    → 获取锁 (WX_SYNC_LOCK)
    → wxMPApiService.getAllMpUserInfo()
    → 记录 TaskLog

[ 手动强制路径 ]
WeChatApiController.syncMpUser()
  → wxTaskService.forceSync(req)
    → 获取锁 (WX_SYNC_LOCK)
    → wxMPApiService.getAllMpUserInfo()
    → 记录 TaskLog

[ RabbitMQ 路径 ]
RunTaskService.handlerTask(task)
  → wxTaskService.run(task)    // @IsWxTask() 装饰器过滤
    → switch(data.type) → doSync(data.trigger, data.force)
```

### getAllMpUserInfo 返回值改造

当前 `getAllMpUserInfo` 返回 `insertMany` 的结果或 `undefined`。改为返回统计对象：

```typescript
interface SyncResult {
    totalCount: number;    // 从微信 API 拉取到的 openid 总数
    newCount: number;      // 新增用户数
    deleteCount: number;   // 取关删除数
}
```

供 TaskLog 记录，也供前端展示。

---

## 3. 任务日志

### TaskLog Schema

新建 `backend/src/task-management/dto/task-log.schema.ts`：

| 字段 | 类型 | 说明 |
|------|------|------|
| `taskType` | string | 任务类型标识，如 `'wx_mp_user_sync'` |
| `taskTypeText` | string | 任务类型中文，如 `'微信公众号用户同步'` |
| `trigger` | string | `'cron'` / `'manual'` / `'manual_force'` |
| `taskStatus` | string | `'running'` / `'success'` / `'failed'` / `'skipped'` |
| `startTime` | Date | 开始时间 |
| `endTime` | Date | 结束时间 |
| `duration` | number | 耗时（秒） |
| `newCount` | number | 新增用户数 |
| `deleteCount` | number | 取关删除数 |
| `totalCount` | number | 当前总关注数 |
| `errorMessage` | string | 失败时的错误信息 |
| `operator` | string | 操作人（cron 为 `'系统-微信任务'`） |

继承 `BaseSchema`（含 addDate、updateDate 等）。

### TaskLogService

新建 `backend/src/task-management/task-log.service.ts`：

- `start(taskType, taskTypeText, trigger, operator)` → 创建 `running` 记录，返回 logId
- `finish(logId, result: SyncResult)` → 更新为 `success`，填充 endTime、duration、计数
- `fail(logId, errorMessage)` → 更新为 `failed`，填充 errorMessage
- `skip(taskType, taskTypeText, trigger, reason)` → 创建 `skipped` 记录
- `getPage(TaskLogPageDto)` → 分页查询，支持 taskType、taskStatus、时间范围过滤

### TaskLogPageDto 扩展

现有 `task-log-page.dto.ts` 补充：

```typescript
startTime: Date;   // 查询起始时间
endTime: Date;     // 查询结束时间
```

### TaskLogModule

新建 `backend/src/task-management/task-log.module.ts`，注册 Mongoose model 和 service，导出 `TaskLogService`。被 `WeChatApiModule` 和 `TaskRunModule` 导入。

---

## 4. WxTaskDto 完善

`WxTaskCommand` 增加字段：

```typescript
class WxTaskCommand {
    type: WX_TASK_TYPE;
    typeText: string;
    trigger: 'cron' | 'manual' | 'manual_force';
    force: boolean;
}
```

`WxTaskDto` 构造函数扩展：

```typescript
constructor(type: WX_TASK_TYPE, trigger: string = 'manual', force: boolean = false, msg?: string)
```

---

## 5. WxTaskService 改造

### 修复 antiShake

`const antiShake: any = {}` → `const antiShake: TaskDto<WxTaskCommand>[] = []`

### 核心方法

- `runDay()` → 检查开关 → 检查冷却 → 构造 WxTaskDto(trigger='cron', force=false) → 调用 `doSync()`
- `forceSync(req)` → 构造 WxTaskDto(trigger='manual_force', force=true) → 调用 `doSync()`
- `run(task)` → switch case 补上 `WX_TASK_TYPE.拉取微信公众号订阅用户` → 调用 `doSync(data.trigger, data.force)`
- `doSync(trigger, force)` → 获取锁 → 调 `wxMPApiService.getAllMpUserInfo()` → 记录 TaskLog → 释放锁

### 依赖注入

新增注入 `SystemConfigService`、`RedisCacheService`、`TaskLogService`。

---

## 6. Controller 入口

在 `WeChatApiController` 新增：

| 方法 | 路由 | 鉴权 | 说明 |
|------|------|------|------|
| `GET` | `/wechat/syncMpUser` | `@AuthTag('syncMpUser')` + `JwtAuthGuard` + `PowerGuard` | 手动强制同步 |
| `GET` | `/wechat/taskLog` | `JwtAuthGuard` + `PowerGuard` | 任务日志分页查询（query: TaskLogPageDto） |

原有 `/wechat/getAllMpUserInfo` 保留不变（向后兼容），但内部调用 `getAllMpUserInfo` 时加上防并发锁检查。

---

## 7. RabbitMQ 分发电路接通

### RunTaskService

构造函数新增注入 `WxTaskService`。`handlerTask()` 追加：

```typescript
await this.wxTaskService.run(task);
```

`@IsWxTask()` 装饰器保证只有 wx 任务才执行，member 任务会被过滤掉。

### TaskRunModule

导入 `TaskLogModule`，确保 `WxTaskService` 能注入 `TaskLogService`。

### WeChatApiModule

导入 `TaskLogModule`。

---

## 8. 变更文件清单

| 文件 | 类型 | 说明 |
|------|------|------|
| `src/task-management/dto/task-log.schema.ts` | 新建 | TaskLog Mongoose schema |
| `src/task-management/dto/task-log.dto.ts` | 新建 | TaskLogDto |
| `src/task-management/task-log.service.ts` | 新建 | 日志 CRUD + 分页 |
| `src/task-management/task-log.module.ts` | 新建 | Module 注册 |
| `src/wechat-api/wx-task.service.ts` | 改 | 修 antiShake、doSync、forceSync、runDay 逻辑 |
| `src/wechat-api/wx-mp-api.service.ts` | 改 | getAllMpUserInfo 返回 SyncResult |
| `src/wechat-api/dto/wx-task.dto.ts` | 改 | WxTaskCommand 加 trigger/force |
| `src/wechat-api/wechat-api.controller.ts` | 改 | 新增 syncMpUser、taskLog 入口 |
| `src/wechat-api/wechat-api.module.ts` | 改 | 导入 TaskLogModule |
| `src/task-management/run-task.service.ts` | 改 | 注入 WxTaskService，handlerTask 加 wx 分发 |
| `src/task-management/task-run.module.ts` | 改 | 导入 TaskLogModule |
| `src/task-management/dto/task-log-page.dto.ts` | 改 | 补充时间范围过滤字段 |
| `src/data-dictionary/dic-enum.ts` | 改 | DC0014 加自动同步开关 |
| `src/system-config/dto/system-config.schema.ts` | 改 | CONF_TYPE 加 DC0014 |
