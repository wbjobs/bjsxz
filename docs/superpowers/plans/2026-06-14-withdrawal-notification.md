# 提现通知可配置化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将提现流程的申请创建、审核通过、拒绝三种状态的微信模板消息通知改为可配置，接收人和模板 ID 从系统参数配置读取，不硬编码。

**Architecture:** 新建 `WithdrawalNotificationService` 独立处理通知逻辑，在提现服务的事务提交后异步调用。新增 DC0015 数据字典存储模板 ID、接收人 unionid 列表和跳转页面路径。会员/员工使用不同模板 ID 和不同字段。

**Tech Stack:** NestJS, MongoDB (Mongoose), 微信公众号模板消息 API

**Spec:** `docs/superpowers/specs/2026-06-14-withdrawal-notification-design.md`

---

## 文件结构

| 文件 | 操作 | 职责 |
|------|------|------|
| `backend/src/data-dictionary/dic-enum.ts` | 改 | 新增 DC0015 提现通知参数枚举 |
| `backend/src/system-config/dto/system-config.schema.ts` | 改 | CONF_TYPE 新增提现通知配置类型 |
| `backend/src/withdrawal-management/withdrawal-notification.service.ts` | **新建** | 提现通知服务，封装三种状态的通知发送 |
| `backend/src/withdrawal-management/withdrawal-management.module.ts` | 改 | 注册新通知服务 |
| `backend/src/withdrawal-management/withdrawal-management.service.ts` | 改 | 注入通知服务，3 个审核方法事务后调用通知 |
| `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts` | 改 | 删除旧的硬编码通知方法 |

---

### Task 1: 新增 DC0015 数据字典枚举

**Files:**
- Modify: `backend/src/data-dictionary/dic-enum.ts`

- [ ] **Step 1: 在 dic-enum.ts 末尾添加 DC0015 枚举**

在文件末尾（DC0014 枚举之后）追加：

```typescript
/**
 * 提现通知参数配置
 *
*/
export enum DC0015 {
    '会员提现申请模板ID' = 'DC00150001',
    '员工提现申请模板ID' = 'DC00150002',
    '提现结果通知模板ID' = 'DC00150003',
    '财务通知接收人' = 'DC00150004',
    '提现通知跳转页面' = 'DC00150005',

}
```

- [ ] **Step 2: 验证文件无语法错误**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 DC0015 相关错误（可能有其他预存错误，忽略）

- [ ] **Step 3: Commit**

```bash
git add backend/src/data-dictionary/dic-enum.ts
git commit -m "feat: 新增 DC0015 提现通知参数配置枚举"
```

---

### Task 2: CONF_TYPE 新增提现通知配置类型

**Files:**
- Modify: `backend/src/system-config/dto/system-config.schema.ts`

- [ ] **Step 1: 在 CONF_TYPE 枚举中添加 DC0015**

找到 `CONF_TYPE` 枚举定义（文件中约 75-79 行），在 `'支付参数设置' = 'DC0005'` 之后添加一行：

```typescript
export enum CONF_TYPE {
    '短信参数设置' = 'DC0003',
    '小程序参数设置' = 'DC0004',
    '支付参数设置' = 'DC0005',
    '提现通知参数设置' = 'DC0015',
}
```

- [ ] **Step 2: 验证编译**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 CONF_TYPE 相关错误

- [ ] **Step 3: Commit**

```bash
git add backend/src/system-config/dto/system-config.schema.ts
git commit -m "feat: CONF_TYPE 新增提现通知参数设置类型"
```

---

### Task 3: 创建 WithdrawalNotificationService

**Files:**
- Create: `backend/src/withdrawal-management/withdrawal-notification.service.ts`

- [ ] **Step 1: 创建通知服务文件**

创建 `backend/src/withdrawal-management/withdrawal-notification.service.ts`，内容如下：

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { SystemConfigService } from 'src/system-config/system-config.service';
import { WxMPApiService } from 'src/wechat-api/wx-mp-api.service';
import { MpTplMsgRequestDto } from 'src/wechat-api/dto/mp-tpl-msg-request.dto';
import { WithdrawalManagement } from './dto/withdrawal-management.schema';
import { DC0012 } from 'src/data-dictionary/dic-enum';
import { MemberManagementService } from 'src/member-management/member-management.service';

/**
 * 提现通知服务
 * 负责提现流程中三种状态的微信模板消息通知
 * 所有通知在事务外异步发送，失败仅记录日志不影响主流程
 */
@Injectable()
export class WithdrawalNotificationService {
    private readonly logger = new Logger(WithdrawalNotificationService.name);

    constructor(
        private systemConfigService: SystemConfigService,
        private wxMPApiService: WxMPApiService,
        private memberManagementService: MemberManagementService,
    ) { }

    /**
     * 读取 DC0015 配置
     */
    private async getConfig() {
        const conf = await this.systemConfigService.getConfigObjByConfType('DC0015');
        return {
            memberTemplateId: conf['DC00150001'] as string,
            employeeTemplateId: conf['DC00150002'] as string,
            resultTemplateId: conf['DC00150003'] as string,
            financeUnionIds: (conf['DC00150004'] || '') as string,
            jumpPage: (conf['DC00150005'] || '/subCommonPages/wallet/WithdrawalApplication') as string,
        };
    }

    /**
     * 安全解析 userSnapshot
     */
    private parseSnapshot(withdrawal: WithdrawalManagement): any {
        try {
            if (!withdrawal.userSnapshot) {
                this.logger.warn('userSnapshot 为空，跳过通知');
                return null;
            }
            return JSON.parse(withdrawal.userSnapshot);
        } catch (e) {
            this.logger.error('userSnapshot 解析失败', e);
            return null;
        }
    }

    /**
     * 判断是否为会员提现
     */
    private isMemberWithdrawal(withdrawal: WithdrawalManagement): boolean {
        return withdrawal.withdrawal === DC0012.会员提现;
    }

    /**
     * 构建模板数据项
     */
    private dataItem(value: string) {
        return { value };
    }

    /**
     * 申请创建 → 通知所有财务人员
     */
    async onApplicationCreated(withdrawal: WithdrawalManagement): Promise<void> {
        try {
            const config = await this.getConfig();
            const snapshot = this.parseSnapshot(withdrawal);
            if (!snapshot) return;

            if (!config.memberTemplateId && !config.employeeTemplateId) {
                this.logger.warn('DC0015 未配置模板ID，跳过提现申请通知');
                return;
            }

            const isMember = this.isMemberWithdrawal(withdrawal);
            const templateId = isMember ? config.memberTemplateId : config.employeeTemplateId;
            if (!templateId) {
                this.logger.warn(`未配置${isMember ? '会员' : '员工'}提现申请模板ID，跳过通知`);
                return;
            }

            const tplMsg = new MpTplMsgRequestDto();
            tplMsg.template_id = templateId;

            if (isMember) {
                tplMsg.data = {
                    keyword1: this.dataItem(`会员-${snapshot.name}`),
                    keyword2: this.dataItem(`${(withdrawal.amount / 100).toFixed(2)}元`),
                };
            } else {
                tplMsg.data = {
                    keyword1: this.dataItem(`服务人员-${snapshot.name}`),
                    keyword2: this.dataItem(`${(withdrawal.amount / 100).toFixed(2)}元`),
                    keyword3: this.dataItem(snapshot.employeeNo || ''),
                    keyword4: this.dataItem(snapshot.department || ''),
                };
            }

            tplMsg.miniprogram = { appid: '', pagepath: config.jumpPage };

            if (!config.financeUnionIds) {
                this.logger.warn('DC00150004 未配置财务通知接收人，跳过通知');
                return;
            }

            const unionIds = config.financeUnionIds.split(',').map(id => id.trim()).filter(Boolean);
            for (const unionid of unionIds) {
                try {
                    await this.wxMPApiService.sendTplMsg(unionid, { ...tplMsg });
                } catch (e) {
                    this.logger.error(`提现申请通知发送失败 (unionid: ${unionid})`, e);
                }
            }
        } catch (e) {
            this.logger.error('提现申请通知处理异常', e);
        }
    }

    /**
     * 获取申请人的 unionid
     */
    private async getApplicantUnionId(withdrawal: WithdrawalManagement): Promise<string | null> {
        if (this.isMemberWithdrawal(withdrawal)) {
            // 会员：通过 memberManagementService 查询
            try {
                const member = await this.memberManagementService.getMemberByUUID(withdrawal.walletBindUserUUID);
                return member?.unionID || null;
            } catch (e) {
                this.logger.error('查询会员 unionID 失败', e);
                return null;
            }
        } else {
            // 员工：从 userSnapshot 中取
            const snapshot = this.parseSnapshot(withdrawal);
            return snapshot?.unionid || null;
        }
    }

    /**
     * 审核通过 → 通知申请人
     */
    async onApplicationApproved(withdrawal: WithdrawalManagement): Promise<void> {
        try {
            const config = await this.getConfig();
            const snapshot = this.parseSnapshot(withdrawal);
            if (!snapshot) return;

            if (!config.resultTemplateId) {
                this.logger.warn('DC00150003 未配置提现结果通知模板ID，跳过通知');
                return;
            }

            const unionid = await this.getApplicantUnionId(withdrawal);
            if (!unionid) {
                this.logger.warn('未获取到申请人 unionid，跳过审核通过通知');
                return;
            }

            const tplMsg = new MpTplMsgRequestDto();
            tplMsg.template_id = config.resultTemplateId;
            tplMsg.data = {
                keyword1: this.dataItem(snapshot.name || '用户'),
                keyword2: this.dataItem(`${(withdrawal.amount / 100).toFixed(2)}元`),
                keyword3: this.dataItem('已通过'),
            };
            tplMsg.miniprogram = { appid: '', pagepath: config.jumpPage };

            try {
                await this.wxMPApiService.sendTplMsg(unionid, tplMsg);
            } catch (e) {
                this.logger.error(`提现审核通过通知发送失败 (unionid: ${unionid})`, e);
            }
        } catch (e) {
            this.logger.error('提现审核通过通知处理异常', e);
        }
    }

    /**
     * 拒绝 → 通知申请人（含拒绝原因）
     */
    async onApplicationRefused(withdrawal: WithdrawalManagement): Promise<void> {
        try {
            const config = await this.getConfig();
            const snapshot = this.parseSnapshot(withdrawal);
            if (!snapshot) return;

            if (!config.resultTemplateId) {
                this.logger.warn('DC00150003 未配置提现结果通知模板ID，跳过通知');
                return;
            }

            const unionid = await this.getApplicantUnionId(withdrawal);
            if (!unionid) {
                this.logger.warn('未获取到申请人 unionid，跳过拒绝通知');
                return;
            }

            const tplMsg = new MpTplMsgRequestDto();
            tplMsg.template_id = config.resultTemplateId;
            tplMsg.data = {
                keyword1: this.dataItem(snapshot.name || '用户'),
                keyword2: this.dataItem(`${(withdrawal.amount / 100).toFixed(2)}元`),
                keyword3: this.dataItem('已拒绝'),
                keyword4: this.dataItem(withdrawal.rejectReason || ''),
            };
            tplMsg.miniprogram = { appid: '', pagepath: config.jumpPage };

            try {
                await this.wxMPApiService.sendTplMsg(unionid, tplMsg);
            } catch (e) {
                this.logger.error(`提现拒绝通知发送失败 (unionid: ${unionid})`, e);
            }
        } catch (e) {
            this.logger.error('提现拒绝通知处理异常', e);
        }
    }
}
```

- [ ] **Step 2: 验证编译**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 withdrawal-notification.service 相关错误

- [ ] **Step 3: Commit**

```bash
git add backend/src/withdrawal-management/withdrawal-notification.service.ts
git commit -m "feat: 新建 WithdrawalNotificationService 提现通知服务"
```

---

### Task 4: 注册 WithdrawalNotificationService 到模块

**Files:**
- Modify: `backend/src/withdrawal-management/withdrawal-management.module.ts`

- [ ] **Step 1: 在 module 中注册新服务**

在 `withdrawal-management.module.ts` 中：

1. 顶部添加 import：
```typescript
import { WithdrawalNotificationService } from './withdrawal-notification.service';
```

2. 将 `WithdrawalNotificationService` 添加到 `providers` 数组：
```typescript
@Module({
    imports: [
        MongooseModule.forFeature([{
            name: WithdrawalManagement.name,
            schema: WithdrawalManagementSchema
        }]),
        TransactionModule,
        SystemLogModule,
        FileUploadModule,
        WalletManagementModule,
        SystemConfigModule,
        WeChatApiModule,
        MemberManagementModule
    ],
    providers: [WithdrawalManagementService, WithdrawalNotificationService],
    exports: [WithdrawalManagementService],
    controllers: [WithdrawalManagementController]
})
export class WithdrawalManagementModule { }
```

- [ ] **Step 2: 验证编译**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 module 相关错误

- [ ] **Step 3: Commit**

```bash
git add backend/src/withdrawal-management/withdrawal-management.module.ts
git commit -m "feat: 注册 WithdrawalNotificationService 到提现管理模块"
```

---

### Task 5: 在 WithdrawalManagementService 中集成通知调用

**Files:**
- Modify: `backend/src/withdrawal-management/withdrawal-management.service.ts`

- [ ] **Step 1: 注入 WithdrawalNotificationService**

在文件顶部添加 import：
```typescript
import { WithdrawalNotificationService } from './withdrawal-notification.service';
```

在 constructor 中添加依赖：
```typescript
constructor(
    @InjectModel(WithdrawalManagement.name) private withdrawalManagementModel: Model<WithdrawalManagementDocument>,
    private fileUploadService: FileUploadService,
    private transactionHelper: TransactionHelper,
    private walletManagementService: WalletManagementService,
    private systemConfigService: SystemConfigService,
    private weChatApiService: WeChatApiService,
    private wxMPApiService: WxMPApiService,
    private memberManagementService: MemberManagementService,
    private notificationService: WithdrawalNotificationService,
) { };
```

- [ ] **Step 2: 在 withdrawalApplication() 中事务后添加通知**

将 `withdrawalApplication` 方法改为（注意通知调用在 `session.withTransaction` 回调之外，使用 `.catch()` 不阻塞）：

```typescript
async withdrawalApplication(userPort: string, amount: number, req: any): Promise<any> {
    const withdrawal = new WithdrawalManagementDto(userPort, amount, req);
    const run = () => new Promise<WithdrawalManagement>(async (res, rej) => {
        const session = await this.transactionHelper.startTransactionAuto();
        session.withTransaction(async () => {
            await this.walletManagementService.mixedPayment(
                withdrawal.walletBindUserUUID,
                withdrawal.amount,
                withdrawal.remarks,
                req,
                session
            )
            res(await this.create(withdrawal, req, session))
        }).catch(err => {
            console.log(err);
            rej(err);
        });
    });
    const data = await run();
    // 事务提交后异步通知财务，不阻塞主流程
    this.notificationService.onApplicationCreated(data).catch(err =>
        this.logger.error('提现申请通知发送失败', err)
    );
    return data;
}
```

- [ ] **Step 3: 在 applicationApproved() 中事务后添加通知**

将 `applicationApproved` 方法改为：

```typescript
async applicationApproved(id: string, req: any): Promise<any> {
    const withdrawal = await this.withdrawalManagementModel.findById(id);
    if (!withdrawal) {
        throw new Error("申请不存在");
    }
    const run = () => new Promise(async (res, rej) => {
        const session = await this.transactionHelper.startTransactionAuto();
        session.withTransaction(async () => {
            withdrawal.status = DC0013.通过;
            withdrawal.statusText = '通过';
            withdrawal.passDate = new Date();
            withdrawal.withdrawalNo = SnowflakeID();
            const transferDetails: TransferDetailDto[] = [];
            const transferDetail = new TransferDetailDto();
            transferDetail.openid = withdrawal.openId;
            transferDetail.out_detail_no = withdrawal.withdrawalNo;
            transferDetail.transfer_amount = withdrawal.amount;
            if (withdrawal.reviewedCheckType != DC0012.会员提现) {
                if (transferDetail.transfer_amount < 30) {
                    throw new Error("员工最低提现金额,不允许低于0.3元");
                }
                transferDetail.transfer_remark = `员工提现`;
                transferDetail.user_name = JSON.parse(withdrawal.userSnapshot).name
            } else {
                transferDetail.transfer_remark = `用户提现`;
            }
            transferDetails.push(transferDetail);
            console.log(withdrawal.userSnapshot)
            const result = await this.weChatApiService.batchesTransfer(
                withdrawal.withdrawalNo,
                transferDetail.transfer_remark,
                JSON.parse(withdrawal.userSnapshot).name,
                transferDetails,
                withdrawal.reviewedCheckType != DC0012.会员提现
                    ? TRANSFER_SCENE_ID.佣金报酬
                    : TRANSFER_SCENE_ID.分销返佣
            );
            if (!result.success) {
                throw new Error(result.message);
            }
            withdrawal.withdrawalResult = result.resultStr;
            const data = await this.update(withdrawal, withdrawal._id, req, session);
            res(data);
        }).catch(err => {
            console.log(err);
            rej(err);
        });
    });
    const data = await run();
    // 事务提交后异步通知申请人，不阻塞主流程
    this.notificationService.onApplicationApproved(data).catch(err =>
        this.logger.error('提现审核通过通知发送失败', err)
    );
    return data;
}
```

- [ ] **Step 4: 在 refusalOfApplication() 中事务后添加通知**

将 `refusalOfApplication` 方法改为：

```typescript
async refusalOfApplication(id: string, reason: string, req: any) {
    if (!reason) {
        throw new Error("请填写拒绝原因");
    }
    const withdrawal = await this.withdrawalManagementModel.findById(id);
    if (!withdrawal) {
        throw new Error("申请不存在");
    }
    const run = () => new Promise(async (res, rej) => {
        const session = await this.transactionHelper.startTransactionAuto();
        session.withTransaction(async () => {
            await this.walletManagementService.linkageIncome(
                withdrawal.walletBindUserUUID,
                withdrawal.amount,
                '提现被拒绝，退回提现金额',
                req,
                session
            )
            withdrawal.status = DC0013.拒绝;
            withdrawal.statusText = '拒绝';
            withdrawal.rejectReason = reason;
            res(await this.update(withdrawal, withdrawal._id, req, session))
        }).catch(err => {
            console.log(err);
            rej(err);
        });
    });
    const data = await run();
    // 事务提交后异步通知申请人，不阻塞主流程
    this.notificationService.onApplicationRefused(data).catch(err =>
        this.logger.error('提现拒绝通知发送失败', err)
    );
    return data;
}
```

- [ ] **Step 5: 验证编译**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 withdrawal-management.service 相关错误

- [ ] **Step 6: Commit**

```bash
git add backend/src/withdrawal-management/withdrawal-management.service.ts
git commit -m "feat: 提现三方法事务后异步调用通知服务"
```

---

### Task 6: 清理旧硬编码通知方法

**Files:**
- Modify: `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts`

- [ ] **Step 1: 删除 notifyTheFinanceDepartmentToWithdrawFunds 方法**

在 `mp-tpl-msg-request.dto.ts` 中，删除第 89-113 行的 `notifyTheFinanceDepartmentToWithdrawFunds` 方法（从 `/**` 注释开始到 `return this;` 和 `}` 结束）。

删除后文件不再引用 `WithdrawalManagement` 和 `DC0012`（检查是否还有其他方法引用它们，如果没有也一并清理 import）。

同时清理文件顶部不再需要的 import：
```typescript
// 删除这行（如果 DC0012 不再被其他方法使用）
import { DC0012, DC0014 } from "src/data-dictionary/dic-enum";
// 删除这行（如果 WithdrawalManagement 不再被使用）
import { WithdrawalManagement } from "src/withdrawal-management/dto/withdrawal-management.schema";
```

> 注意：检查文件中是否还有 `DC0014` 的引用。如果没有其他方法使用 DC0014 和 WithdrawalManagement，则清理对应 import。如果 `DC0014` 仍被其他代码引用，只清理 `DC0012` 和 `WithdrawalManagement` 的 import。

- [ ] **Step 2: 验证编译**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: 无 mp-tpl-msg-request.dto 相关错误

- [ ] **Step 3: Commit**

```bash
git add backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts
git commit -m "refactor: 删除旧的硬编码提现通知方法"
```

---

### Task 7: 最终验证

- [ ] **Step 1: 全量编译检查**

Run: `cd backend && npx tsc --noEmit --pretty 2>&1 | tail -30`
Expected: 编译通过，无本次改动引入的新错误

- [ ] **Step 2: 检查所有改动文件**

Run: `git diff --stat HEAD~5`
Expected: 应包含以下 6 个文件的改动
- `backend/src/data-dictionary/dic-enum.ts`
- `backend/src/system-config/dto/system-config.schema.ts`
- `backend/src/withdrawal-management/withdrawal-notification.service.ts` (new)
- `backend/src/withdrawal-management/withdrawal-management.module.ts`
- `backend/src/withdrawal-management/withdrawal-management.service.ts`
- `backend/src/wechat-api/dto/mp-tpl-msg-request.dto.ts`

- [ ] **Step 3: 关键行为审查**

逐一检查以下要点：

1. **事务安全**：`withdrawal-management.service.ts` 中 3 个方法的通知调用（`this.notificationService.on*`）都在 `session.withTransaction()` 回调**之外**
2. **异常隔离**：通知调用使用 `.catch()` 而非 `await`，不阻塞主流程返回
3. **配置化**：`withdrawal-notification.service.ts` 中所有模板 ID 和接收人都从 `getConfigObjByConfType('DC0015')` 读取，无硬编码
4. **会员/员工分支**：`onApplicationCreated` 中根据 `DC0012.会员提现` 选择不同模板 ID 和不同字段
5. **防御性检查**：`parseSnapshot` 处理 null/undefined/解析失败场景
