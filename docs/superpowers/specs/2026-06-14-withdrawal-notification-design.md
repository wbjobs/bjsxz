# 提现通知可配置化设计规格

**日期**: 2026-06-14
**模块**: 提现管理 (withdrawal-management)

## 1. 目标

将提现流程中三种状态（申请创建、审核通过、拒绝）的微信公众号模板消息通知改为可配置，接收人和模板 ID 从系统参数配置中读取，不硬编码在代码中。

## 2. 通知矩阵

| 状态 | 接收人 | 模板 ID | 模板数据来源 |
|------|--------|---------|-------------|
| 申请创建（会员） | 财务人员（配置） | DC00150001（会员申请模板） | userSnapshot: name |
| 申请创建（员工） | 财务人员（配置） | DC00150002（员工申请模板） | userSnapshot: name, employeeNo, department |
| 审核通过 | 申请人 | DC00150003（审核结果模板） | amount, 状态="通过" |
| 拒绝 | 申请人 | DC00150003（审核结果模板） | amount, 状态="拒绝", rejectReason |

## 3. 数据字典新增：DC0015 提现通知参数

在 `backend/src/data-dictionary/dic-enum.ts` 新增：

```typescript
/**
 * 提现通知参数配置
 */
export enum DC0015 {
    '会员提现申请模板ID' = 'DC00150001',
    '员工提现申请模板ID' = 'DC00150002',
    '提现结果通知模板ID' = 'DC00150003',
    '财务通知接收人' = 'DC00150004',
    '提现通知跳转页面' = 'DC00150005',
}
```

在 `backend/src/system-config/dto/system-config.schema.ts` 的 CONF_TYPE 枚举中新增：

```typescript
'提现通知参数设置' = 'DC0015',
```

### 配置项说明

| confSelect | 名称 | 值格式 | 说明 |
|------------|------|--------|------|
| DC00150001 | 会员提现申请模板ID | 字符串 | 微信公众号模板 ID，会员提现时通知财务 |
| DC00150002 | 员工提现申请模板ID | 字符串 | 微信公众号模板 ID，员工提现时通知财务 |
| DC00150003 | 提现结果通知模板ID | 字符串 | 微信公众号模板 ID，审核结果通知申请人（通过/拒绝共用） |
| DC00150004 | 财务通知接收人 | 逗号分隔的 unionid 列表 | 收到提现申请通知的财务人员 unionid |
| DC00150005 | 提现通知跳转页面 | 字符串 | 默认值：`/subCommonPages/wallet/WithdrawalApplication` |

## 4. WithdrawalNotificationService（新建）

**文件**: `backend/src/withdrawal-management/withdrawal-notification.service.ts`

### 职责

- 封装提现相关的三种通知发送逻辑
- 从 SystemConfig (DC0015) 读取模板 ID 和接收人
- 区分会员/员工分支构建不同的模板数据
- 所有异常仅记录日志，不抛出，不影响主流程

### 方法

#### `onApplicationCreated(withdrawal: WithdrawalManagement)`

1. 读取 DC0015 配置
2. 根据 `withdrawal.withdrawal` 判断会员/员工：
   - 会员（`DC0012.会员提现`）→ 使用 DC00150001 模板
   - 员工 → 使用 DC00150002 模板
3. 构建模板数据：
   - **会员分支**: `{ keyword1: "会员-{name}", keyword2: "{amount}元" }`
   - **员工分支**: `{ keyword1: "服务人员-{name}", keyword2: "{amount}元", keyword3: "{employeeNo}", keyword4: "{department}" }`
4. 设置 `miniprogram.pagepath` = DC00150005 配置值
5. 遍历 DC00150004 中的财务人员 unionid 列表，逐个调用 `wxMPApiService.sendTplMsg()`
6. 每个发送失败单独 log，不影响其他接收人

#### `onApplicationApproved(withdrawal: WithdrawalManagement)`

1. 读取 DC0015 配置
2. 使用 DC00150003 模板
3. 构建模板数据：`{ keyword1: "{name}", keyword2: "{amount}元", keyword3: "已通过" }`
4. 设置跳转页面
5. 获取申请人 unionid 并发送
6. 失败仅 log

#### `onApplicationRefused(withdrawal: WithdrawalManagement)`

1. 读取 DC0015 配置
2. 使用 DC00150003 模板
3. 构建模板数据：`{ keyword1: "{name}", keyword2: "{amount}元", keyword3: "已拒绝", keyword4: "{rejectReason}" }`
4. 设置跳转页面
5. 获取申请人 unionid 并发送
6. 失败仅 log

### 获取申请人 unionid

- **会员**: 通过 `memberManagementService.getMemberByUUID()` 根据 `walletBindUserUUID` 查询会员的 `unionID`
- **员工**: 从 `userSnapshot` JSON 中取 `unionid` 字段。若快照中无 unionid，则记录警告日志并跳过通知发送（项目中无独立员工实体/服务，无法回退查询）

> **注意**: 当前 `WithdrawalManagementDto` 构造函数中 `userSnapshot` 未被赋值，这是已有缺陷。本次改动不修复此问题，但通知服务在读取 `userSnapshot` 时会做防御性检查（null/undefined 时 log 并跳过）。

## 5. DTO 改动

**文件**: `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts`

- 删除 `notifyTheFinanceDepartmentToWithdrawFunds()` 方法（硬编码模板 ID，未被调用）
- 保留其他通知方法不变
- `MpTplMsgRequestDto` 类本身保持不变，通知服务中手动设置 `template_id`、`data`、`miniprogram`

## 6. WithdrawalManagementService 改动

**文件**: `backend/src/withdrawal-management/withdrawal-management.service.ts`

### 注入新服务

```typescript
constructor(
    // ... 现有依赖
    private notificationService: WithdrawalNotificationService,
) {}
```

### withdrawalApplication() 改动

```typescript
async withdrawalApplication(userPort, amount, req) {
    const withdrawal = new WithdrawalManagementDto(userPort, amount, req);
    const data = await new Promise<WithdrawalManagement>(async (res, rej) => {
        const session = await this.transactionHelper.startTransactionAuto();
        session.withTransaction(async () => {
            await this.walletManagementService.mixedPayment(
                withdrawal.walletBindUserUUID, withdrawal.amount, withdrawal.remarks, req, session
            );
            res(await this.create(withdrawal, req, session));
        }).catch(err => rej(err));
    });
    // 事务提交后异步通知，不阻塞主流程
    this.notificationService.onApplicationCreated(data).catch(err =>
        this.logger.error('提现申请通知发送失败', err)
    );
    return data;
}
```

### applicationApproved() 改动

同上模式，在 `session.withTransaction()` 结束后调用：

```typescript
this.notificationService.onApplicationApproved(data).catch(err =>
    this.logger.error('提现通过通知发送失败', err)
);
```

### refusalOfApplication() 改动

同上模式：

```typescript
this.notificationService.onApplicationRefused(data).catch(err =>
    this.logger.error('提现拒绝通知发送失败', err)
);
```

## 7. 事务安全

### 原则

**通知调用永远在 `session.withTransaction()` 回调之外。**

### 理由

| 风险场景 | 后果 |
|----------|------|
| 通知 API 超时导致事务回滚 | 钱包已扣款但提现记录被回滚，资金状态不一致 |
| 审核通过后通知失败导致回滚 | 微信转账已成功但 DB 记录被回滚，钱转出去了但系统无记录 |
| 通知 API 慢（1-3s） | 事务持锁过久，影响并发 |

### 实现

- 通知方法返回 `Promise`，使用 `.catch()` 而非 `await`，确保不阻塞主流程
- 通知服务内部每个发送操作独立 try-catch，一个接收人失败不影响其他人

## 8. 模块注册

**文件**: `backend/src/withdrawal-management/withdrawal-management.module.ts`

- 将 `WithdrawalNotificationService` 加入 `providers` 数组
- 确保模块已导入 `WxMPApiService` 所在的 `WechatApiModule`（或 `WxMPApiService` 已导出）

## 9. 改动文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `backend/src/data-dictionary/dic-enum.ts` | 改 | 新增 DC0015 枚举 |
| `backend/src/system-config/dto/system-config.schema.ts` | 改 | CONF_TYPE 新增 `'提现通知参数设置' = 'DC0015'` |
| `backend/src/withdrawal-management/withdrawal-notification.service.ts` | **新建** | 提现通知服务 |
| `backend/src/withdrawal-management/withdrawal-management.service.ts` | 改 | 注入通知服务，3 个方法事务后调用通知 |
| `backend/src/withdrawal-management/withdrawal-management.module.ts` | 改 | 注册 WithdrawalNotificationService |
| `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts` | 改 | 删除 `notifyTheFinanceDepartmentToWithdrawFunds()` |
