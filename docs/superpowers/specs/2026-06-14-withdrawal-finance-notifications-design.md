# 提现财务通知（可配置）设计

日期：2026-06-14
模块：`backend/src/withdrawal-management`、`backend/src/wechat-api`、`backend/src/data-dictionary`

## 1. 背景与目标

提现链路已具备公众号模板消息能力（`MpTplMsgRequestDto`）与公众号用户表（`WxMpUser`），但财务通知只写了一半：

- `withdrawal-management.service.ts` 的三个事务方法（`withdrawalApplication` / `applicationApproved` / `refusalOfApplication`）已注入 `WxMPApiService`、`MpTplMsgRequestDto`、`SystemConfigService`、`MemberManagementService`，但没有任何发送调用。
- `MpTplMsgRequestDto.notifyTheFinanceDepartmentToWithdrawFunds()` 存在，但 `template_id` 写死，且跳转页是 TODO（`mp-tpl-msg-request.dto.ts:111`）。

目标：把**申请创建、审核通过、拒绝**三种状态补成可配置通知；收件人不写死在代码里，从参数配置读取；财务通知跳转页要能落到后台**审核列表**。会员/员工两条分支文案不同，且不得影响微信提现流程与事务回滚。

## 2. 关键决策（已与需求方确认）

1. **接收人**
   - 申请创建 → **财务**，收件人来自参数配置（unionid 列表）。
   - 审核通过 / 拒绝 → **提现用户本人**，从提现记录解析（`memberUUID` → 会员 `unionID`）。
2. **会员/员工判定字段**：统一使用 `reviewedCheckType != DC0012.会员提现`，与 `applicationApproved` 里微信转账分支保持一致。**不改动转账与分支判定逻辑**。
3. **实现位置**：新建独立 `WithdrawalNotificationService`，事务方法只在提交成功后追加守护式调用。

## 3. 配置项：新增字典组 `DC0015`（财务提现通知配置）

在 `data-dictionary/dic-enum.ts` 新增枚举 `DC0015`；运行时通过 `systemConfigService.getConfigObjByConfType('DC0015')` 读取，返回 `{ confSelect: confValue }`。

| confSelect  | 枚举键           | 含义                                   |
| ----------- | ---------------- | -------------------------------------- |
| DC00150001  | 启用             | 通知总开关（值为真才发送）              |
| DC00150002  | 财务接收人       | 财务 unionid，逗号分隔，可多个          |
| DC00150003  | 申请创建模板ID   | 申请创建通知的模板消息 template_id      |
| DC00150004  | 审核通过模板ID   | 审核通过通知的 template_id              |
| DC00150005  | 拒绝模板ID       | 拒绝通知的 template_id                  |
| DC00150006  | 审核列表跳转地址 | 后台审核列表完整 URL（财务通知点击跳转）|

说明：

- 现有 `notifyTheFinanceDepartmentToWithdrawFunds` 中写死的 `template_id` 改由 `DC00150003` 提供。
- 这些配置行需在后台「参数配置」可编辑：按现有 `DC0014`（微信公众号配置）的接入方式注册到参数配置页面配置（详见 §7 待核对项）。

## 4. 三个事件的接收人 / 模板 / 跳转

| 事件（service 方法）              | 接收人                                              | 模板 template_id | 跳转                                                                 |
| -------------------------------- | -------------------------------------------------- | ---------------- | -------------------------------------------------------------------- |
| 申请创建 `withdrawalApplication` | 财务（`DC00150002` 的 unionid 列表，逐个发送）      | DC00150003       | `url` = `DC00150006` → 后台审核列表 `/business/withdrawalManagement` |
| 审核通过 `applicationApproved`   | 提现用户（`getDetailByUUID(memberUUID).unionID`）   | DC00150004       | `miniprogram.pagepath` → 小程序钱包页                                |
| 拒绝 `refusalOfApplication`      | 提现用户（同上）                                    | DC00150005       | `miniprogram.pagepath` → 小程序钱包页                                |

模板数据（沿用现有 `keyword` 风格，最终字段名以实际模板为准，在实现计划中对齐）：

- 申请创建：提现人（`会员-{name}` 或 `服务人员-{name}`，按分支字段）、提现金额。
- 审核通过：提现金额、状态=通过、提现单号。
- 拒绝：提现金额、状态=拒绝、拒绝原因。

**会员/员工分支**：仅按 `reviewedCheckType != DC0012.会员提现` 决定人名前缀与文案；`userSnapshot.name` 已分别存昵称（会员）/真实姓名（员工）。不新增、不改动转账分支逻辑。

## 5. 事务与失败隔离（重点）

- 三处通知一律在 `await run()`（Mongo 事务 commit）**之后**发送。
- 发送整体包 `try/catch`，失败仅 `logger.error`，**绝不 rethrow**；财务多收件人时逐个发送、单个失败互不影响。
- `applicationApproved` 内的微信 `batchesTransfer` 留在原事务内**原样不动**。
- 用户 `unionID` 解析不到（如员工不在会员表、或用户未关注公众号导致 `sendTplMsg` 抛错）→ 跳过并记日志，不影响已成功的扣款/退款/打款结果。
- 总开关 `DC00150001` 关闭时直接跳过发送。

## 6. 组件设计

### `WithdrawalNotificationService`（新增，位于 withdrawal-management 模块）

职责（与事务、转账解耦，可独立测试）：

- 读取 `DC0015` 配置（含开关、收件人、三个 template_id、跳转 URL）。
- 解析收件人：财务=配置 unionid 列表；用户=`memberManagementService.getDetailByUUID(record.memberUUID).unionID`。
- 用 `MpTplMsgRequestDto` 按事件构建模板（注入 config 的 template_id 与跳转），按 `reviewedCheckType` 分支文案。
- 经 `wxMPApiService.sendTplMsg(unionid, dto)` 发送，吞掉并记录异常。
- 对外方法：`notifyFinanceOnCreate(record)`、`notifyUserOnApprove(record)`、`notifyUserOnReject(record)`。

### `MpTplMsgRequestDto`（调整）

- 将 finance builder 改为接收 config 的 `template_id` 与 `url`，补全审核列表跳转（消除 `mp-tpl-msg-request.dto.ts:111` 的 TODO）。
- 新增 approve / reject 两个 builder（设置各自 `data` 与小程序跳转）。

### `withdrawal-management.service.ts`（调整）

- 注入 `WithdrawalNotificationService`。
- 三个事务方法在 `await run()` 成功后各追加一处守护式通知调用。其余逻辑不动。

## 7. 改动文件清单

- `backend/src/data-dictionary/dic-enum.ts`：新增 `DC0015` 枚举。
- `backend/src/withdrawal-management/withdrawal-notification.service.ts`：**新增**。
- `backend/src/withdrawal-management/withdrawal-management.service.ts`：注入并在三方法尾部追加通知调用。
- `backend/src/withdrawal-management/withdrawal-management.module.ts`：注册新 service 及其依赖（`MemberManagementService`、`WxMPApiService`、`SystemConfigService` 所在模块的可用性）。
- `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts`：调整 finance builder + 新增 approve/reject builder。
- 测试文件（见 §9）。

待核对项（实现计划阶段确认，不阻塞设计）：

1. `DC0014` 配置组在后台「参数配置」页面的接入方式（页面配置/字典注册），照此为 `DC0015` 接线，保证可编辑。
2. 后端 Jest 测试基建是否就绪，确认测试运行命令。
3. 小程序钱包页的确切 `pagepath`（与 `wechat/` 现有钱包页路由对齐）。

## 8. 不在本次范围

- 不修复「`reviewedCheckType` 当前从未被赋值，导致 `applicationApproved` 内分支恒走员工逻辑」这一既有问题（属转账流程，需求方明确要求不动）。
- 不新增员工提现的创建入口。
- 不调整转账 scene、金额校验等既有逻辑。

## 9. 测试方案

对 `WithdrawalNotificationService` 单测（mock `WxMPApiService`、`SystemConfigService`、`MemberManagementService`）：

- 总开关关闭时不发送。
- 申请创建：解析多个财务 unionid，逐个发送；模板含正确提现人前缀（会员/员工两种分支）与金额；`url` 取自配置。
- 审核通过 / 拒绝：解析用户 `unionID` 正确；拒绝通知含拒绝原因。
- 发送抛错被吞掉、不向上传播；多收件人单个失败不影响其余。
- 用户 `unionID` 缺失时跳过且不抛错。
