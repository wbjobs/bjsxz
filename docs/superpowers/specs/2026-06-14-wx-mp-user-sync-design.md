# 公众号用户同步 —— 每日定时 + 手动强制补跑 + 配置开关

- 日期：2026-06-14
- 状态：已通过设计评审，待写实现计划
- 范围：`backend/`（NestJS）。前端不在本次范围。

## 1. 背景与现状

公众号（微信公众号）订阅用户的同步当前**只有手动接口**，定时任务与队列骨架已存在但未串联：

- `wechat-api.controller.ts` 有 `GET wechat/getAllMpUserInfo`（无鉴权、同步、直连拉取）。
- `cron-task.service.ts` 的 `everyDayAt()`（`EVERY_DAY_AT_MIDNIGHT`，`Asia/Shanghai`，经 `CanWorker()` Redis 主副本选举）**已**调用 `wxTaskService.runDay()`，且 `onApplicationBootstrap` 在启动后 5s 也触发一次——但 `runDay()` 方法体为空（真正的同步调用被注释，带 TODO）。
- `run-task.service.ts` 的 RabbitMQ 消费者 `handlerTask` **只**派发到 `memberTaskService.run()`，从不调用 `wxTaskService.run()`；因此 `WxTaskService.run()` + `@IsWxTask()` + `WxTaskDto` 这条队列链路完全是死的。
- `WxTaskService` 的 `antiShake` 被声明为 `{}`（对象）却按数组使用（`.push/.pop/.length`），一旦执行即崩溃。
- `WxMPApiService.getAllMpUserInfo()` 每次都**全量**枚举 openid（微信用户列表接口本身只能全量枚举，无增量游标）+ 全表扫描（`getNewUser` 读取所有 openid）+ `deleteNotInOpenIds` 删除取关用户；仅「用户详情」是按新用户增量拉取。该方法会在**每次启动**、每天零点、以及每次手动点击时触发，存在重复全量拉取打爆缓存与接口额度的风险。
- 既有节流先例：`verifyWeChatBinding` 使用 `DELAY_BY_30_MINUTES` Redis key 限制 30 分钟内不重复全量（注：该处 `set(key, true, 30*60*1000)` 把毫秒传给了以秒为单位的参数，是既有 bug，本次不修）。

## 2. 目标 / 非目标

**目标**
1. 让「每天零点同步」真正完整可用（cron → 拉取 → 入库 → 日志）。
2. 新增「手动强制补跑」入口（带权限），走队列异步执行。
3. 新增「配置开关」：关闭时 cron 不执行；手动仍可强制执行。
4. 改动覆盖任务 DTO、cron、队列派发与日志，而非只改 `wx-task.service`。
5. 避免重复全量拉取打爆缓存/接口额度（并发锁 + 节流）。

**非目标**
- 不改月度 cron / `runMonth()`（本次无月度同步需求）。
- 不修 `verifyWeChatBinding` 既有 30 分钟节流的单位 bug（与本次目标相邻但属另一问题）。
- 不做前端补跑按钮（仅后端入口）。
- 不改造微信用户列表为真增量（接口能力不支持）。

## 3. 执行路径（评审已定）

**cron 直跑每日同步；手动强制补跑走 RabbitMQ 队列。**

理由：每日全量是重批处理，放在已有主副本选举（`CanWorker`）的 cron 上最稳，且不依赖 MQ 健康；手动补跑走队列可避免长时间拉取阻塞 HTTP，并顺带把 `WxTaskDto` + 队列派发 + `run()` 这条骨架接活。

## 4. 架构：策略与机制分层

- **策略层**（开关 / 节流 / 日志 / force 语义）放在 `WxTaskService`。
- **机制层**（全量拉取本身）放在 `WxMPApiService.getAllMpUserInfo()`，并在此最低层加**并发锁**，从而保护所有调用方（cron、手动队列、既有 `getAllMpUserInfo` 接口、`verifyWeChatBinding`）。

三类约束的归属：

| 约束 | 位置 | 作用 |
|---|---|---|
| 开关（on/off） | `syncMpUsers()`（仅 `!force`） | 关闭时 cron 不跑；手动 force 不查开关 |
| 节流（最小间隔） | `syncMpUsers()`（仅 `!force`） | 去重启动触发/重复触发；force 不查 |
| 并发锁 | `getAllMpUserInfo()`（所有路径） | 任何时刻只允许一个全量在跑；force 也不破锁 |

## 5. 控制流

```
每日零点 cron / 启动后 5s
  → CronTaskService.everyDayAt()         [CanWorker 主副本选举]
      → WxTaskService.runDay()           // 仅委托
          → syncMpUsers({ force:false })

手动强制补跑入口（新增，带权限）
  → CreateTaskService.createTask(new WxTaskDto(拉取微信公众号订阅用户, force:true))
  → RabbitMQ
  → RunTaskService.handlerTask()         // 新增：除 member 外，也派发 wxTaskService.run(task)
      → WxTaskService.run()              [@IsWxTask 过滤非本类任务]
          → 读取 task.data.force → syncMpUsers({ force:true })  // 跳过开关 + 节流

WxTaskService.syncMpUsers({ force, req })
  ├─ 若 !force 且 开关 OFF                       → 记日志「已关闭，跳过」 return
  ├─ 若 !force 且 节流命中(WX_MP_SYNC_LAST_AT 存在) → 记日志「过近，跳过」 return
  ├─ 记日志「开始」
  → WxMPApiService.getAllMpUserInfo(req)
      ├─ setNx(WX_MP_SYNC_LOCK, id, 1800s) 失败 → 返回 {skipped:true}（不拉取）
      ├─ 全量 openid → deleteNotInOpenIds(取关) → getNewUser → 仅新用户 batchGetUserDetails → installMany
      ├─ 返回 { total, newCount, deletedCount }
      └─ finally: 仅当本次取到锁时 del(WX_MP_SYNC_LOCK)
  ├─ 若返回 {skipped:true}                       → 记日志「锁占用，跳过」 return
  ├─ set(WX_MP_SYNC_LAST_AT, now, 43200s)        // 成功后写节流窗口（force 也写）
  └─ 记日志「成功」(含 total/newCount/deletedCount)；异常 → 记「失败」
```

## 6. 逐文件改动

1. **`backend/src/wechat-api/dto/wx-task.dto.ts`**
   - `WxTaskCommand` 增加字段 `force: boolean`。
   - `WxTaskDto` 构造函数支持传入 `force`（默认 `false`），并写入 `this.data.force`。
   - 保持 `WX_TASK_TYPE.拉取微信公众号订阅用户 = 1` 与 `tag = 'wx_task'` 不变。

2. **`backend/src/wechat-api/wx-task.service.ts`**
   - 删除坏掉的 `antiShake`（对象当数组用）；本类不需要防抖，并发由锁负责。
   - `run(task)`：保留 `@IsWxTask()`；`switch (task.data.type)` 处理 `拉取微信公众号订阅用户`，读取 `task.data.force` 调 `syncMpUsers`。
   - `runDay()`：仅委托 `syncMpUsers({ force:false })`。
   - 新增 `private async syncMpUsers({ force, req })`：仅当 `!force` 时校验开关与节流（命中则记跳过日志并返回）；记「开始」→ 调 `wxMPApiService.getAllMpUserInfo(req)`；返回 `{skipped:true}` 记「锁占用」返回；成功则 `set(WX_MP_SYNC_LAST_AT, now, 43200)` 并记「成功」(含计数)，异常记「失败」。
   - 注入 `SystemConfigService`、`RedisCacheService`、`SystemLogService`（`WeChatApiModule` 已 import 这三者所在模块）。
   - `runMonth()` 维持空实现。

3. **`backend/src/wechat-api/wx-mp-api.service.ts`**
   - `getAllMpUserInfo(req)`：进入即 `setNx(WX_MP_SYNC_LOCK,…,1800)`；未取到 → 返回 `{ skipped:true }` 不拉取；取到则在 `try/finally` 内执行现有拉取逻辑，`finally` 释放锁。
   - 返回结构改为 `{ total, newCount, deletedCount }`（既有调用方：控制器用于响应、`verifyWeChatBinding` 忽略返回，均兼容）。
   - 拉取主体逻辑不变。

4. **`backend/src/task-management/cron-task.service.ts`**
   - 逻辑无需改动（已调用 `runDay()`）；「cron 接上」体现在 `runDay()` 变为真实工作。
   - 启动后 5s 的触发保留，由 `runDay()` 内的开关 + 节流兜底，重复启动不会重复全量。
   - 月度 cron 与 `runMonth` 不动。

5. **`backend/src/task-management/run-task.service.ts`**
   - `handlerTask` 在 `memberTaskService.run(task)` 之外**新增** `await wxTaskService.run(task)`（`TaskRunModule` 已 import `WeChatApiModule` 并导出 `WxTaskService`，DI 可用）。

6. **`backend/src/wechat-api/wechat-api.controller.ts`**
   - 新增手动补跑入口 `GET wechat/forceSyncMpUser`，加 `@UseGuards(JwtAuthGuard, PowerGuard)` + `@AuthTag('forceSyncMpUser')` + `@ApiOperation`；内部 `createTaskService.createTask(new WxTaskDto(WX_TASK_TYPE.拉取微信公众号订阅用户, undefined, true))`，返回「已提交同步任务」。
   - 既有 `getAllMpUserInfo` 接口保留；因锁在 `getAllMpUserInfo()` 内部，自动获得并发保护，行为对前端不变。

7. **`backend/src/wechat-api/wechat-api.module.ts`**
   - `imports` 增加 `TaskManagementModule`（导出 `CreateTaskService`）。确认无循环依赖（`TaskManagementModule` 不 import `WeChatApiModule`）。

8. **`backend/src/data-dictionary/dic-enum.ts`**
   - `DC0014`（微信公众号配置）增加 `'每日同步开关' = 'DC00140003'`。值约定：`"1"` 视为开启，其余（含未配置）视为关闭。读取用 `systemConfigService.getValueByConfSelect('DC00140003')`。

9. **`backend/src/redis-cache/redis-cache.service.ts`**
   - 若现有 `set` 无原子 NX 能力，新增 `async setNx(key, value, seconds): Promise<boolean>`（`SET key value NX EX seconds`），供并发锁跨副本安全使用。实现前先核对底层 client 是否已支持。

## 7. Redis Key 约定

| Key | 用途 | 写入 | TTL |
|---|---|---|---|
| `WX_MP_SYNC_LOCK` | 全量拉取并发锁 | `setNx`，值为本次运行 id | 1800s（30min），`finally` 主动 `del` |
| `WX_MP_SYNC_LAST_AT` | 节流窗口（存在即「过近」） | 成功后 `set(key, now, 43200)` | 43200s（12h） |

单位统一为**秒**（避免既有 `verifyWeChatBinding` 把毫秒当秒的坑）。

## 8. 配置开关

- 存储于系统配置（`SystemConfig` 集合），随数据字典 `DC0014` 由后台运行时维护，免重启。
- 读取：`getValueByConfSelect('DC00140003')`，`=== '1'` 为开启。
- **未配置默认 OFF**（显式 opt-in，符合原 TODO「根据业务情况决定是否开启」）。
- 仅非 force 路径受开关约束（cron→`runDay` 即非 force）；手动 force 不查开关。

## 9. 日志

通过 `SystemLogService.create('微信公众号', content, req)` 落库（同时 Nest `Logger`），覆盖：
- 跳过：开关关闭 / 节流过近 / 锁占用；
- 同步开始；
- 同步成功（含 `total / newCount / deletedCount`）；
- 同步失败（错误信息）。

cron 路径传入合成 `req = { user: { userName: '系统-微信任务' } }`；`SystemLogService.create` 对缺失的 HTTP 字段已做空值兼容。

## 10. 错误处理

- `syncMpUsers` 捕获异常：记失败日志；自动（cron）路径吞掉异常避免影响调度器；手动（队列）路径记录后由消费者结束。
- 锁释放放在 `finally`，仅当本次取到锁时 `del`，防止误删他人锁。
- 进程异常退出时锁靠 TTL 自动过期。

## 11. 测试计划

对 `WxTaskService.syncMpUsers`（mock `WxMPApiService` / `SystemConfigService` / `RedisCacheService` / `SystemLogService`）：
- 开关 OFF 且非 force → 不调用 `getAllMpUserInfo`，记「已关闭」日志。
- force=true → 绕过开关与节流，调用 `getAllMpUserInfo`。
- 节流命中（`WX_MP_SYNC_LAST_AT` 存在）且非 force → 跳过。
- `getAllMpUserInfo` 返回 `{skipped:true}`（锁占用）→ 记「锁占用」日志。
- 成功返回计数 → 写 `WX_MP_SYNC_LAST_AT` 并记成功日志（含计数）。

`getAllMpUserInfo` 锁路径：`setNx` 失败 → 直接返回 `{skipped:true}` 不进入拉取；成功 → `finally` 调用 `del`。

## 12. 已定默认值

| 项 | 取值 |
|---|---|
| 开关未配置时 | OFF |
| 节流间隔 | 12h |
| 锁 TTL | 30min |
| 启动后 5s 触发 | 保留（受节流保护） |
| 既有 `getAllMpUserInfo` 接口 | 保留，仅加锁保护，行为不变 |
| 前端补跑按钮 | 不做 |

## 13. 风险与备注

- `verifyWeChatBinding` 在调用 `getAllMpUserInfo` 后立即查库；若此刻锁被占用而跳过，可能短暂查不到用户（其自带 30 分钟节流，概率低，可接受）。属既有脆弱点，本次不扩大改动。
- 跨副本场景：手动 force 由任意副本消费、cron 由主副本执行，二者可能并发，故并发锁必须为原子 `SET NX`。
- 数据字典新增项需在后台生成/录入对应 `SystemConfig` 文档后开关才生效；未录入时按默认 OFF。
