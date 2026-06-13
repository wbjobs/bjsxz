import { Injectable, Logger } from '@nestjs/common';
import { DC0015 } from 'src/data-dictionary/dic-enum';
import { SystemConfigService } from 'src/system-config/system-config.service';
import { WxMPApiService } from 'src/wechat-api/wx-mp-api.service';
import { MpTplMsgRequestDto } from 'src/wechat-api/dto/mp-tpl-msg-request.dto';
import { MemberManagementService } from 'src/member-management/member-management.service';
import { WithdrawalManagement } from './dto/withdrawal-management.schema';

const DC_GROUP = 'DC0015';

/**
 * 提现财务通知（可配置）
 *
 * 与提现事务、微信转账解耦：所有发送均为守护式调用，吞掉并记录异常，绝不向上抛出，
 * 以免影响已提交的扣款/退款/打款结果。配置来自字典组 DC0015。
 */
@Injectable()
export class WithdrawalNotificationService {
    private readonly logger = new Logger(WithdrawalNotificationService.name);

    constructor(
        private systemConfigService: SystemConfigService,
        private wxMPApiService: WxMPApiService,
        private memberManagementService: MemberManagementService,
    ) {}

    /**
     * 申请创建 → 通知财务（DC00150002 配置的 unionid 列表，逐个发送），点击跳转后台审核列表。
     */
    async notifyFinanceOnCreate(record: WithdrawalManagement): Promise<void> {
        try {
            const config = await this.systemConfigService.getConfigObjByConfType(DC_GROUP);
            if (!this.isEnabled(config)) {
                return;
            }
            const templateId = config[DC0015.申请创建模板ID];
            const url = config[DC0015.审核列表跳转地址];
            const recipients = this.parseRecipients(config[DC0015.财务接收人]);
            for (const unionid of recipients) {
                try {
                    const dto = new MpTplMsgRequestDto().notifyTheFinanceDepartmentToWithdrawFunds(record, templateId, url);
                    await this.wxMPApiService.sendTplMsg(unionid, dto);
                } catch (e) {
                    this.logger.error(`财务提现通知发送失败(unionid=${unionid})`, e);
                }
            }
        } catch (e) {
            this.logger.error('财务提现通知处理失败', e);
        }
    }

    /**
     * 审核通过 → 通知提现用户本人。
     */
    async notifyUserOnApprove(record: WithdrawalManagement): Promise<void> {
        await this.notifyWithdrawalUser(
            record,
            DC0015.审核通过模板ID,
            (r, templateId) => new MpTplMsgRequestDto().notifyUserWithdrawalApproved(r, templateId),
            '提现审核通过通知',
        );
    }

    /**
     * 拒绝 → 通知提现用户本人。
     */
    async notifyUserOnReject(record: WithdrawalManagement): Promise<void> {
        await this.notifyWithdrawalUser(
            record,
            DC0015.拒绝模板ID,
            (r, templateId) => new MpTplMsgRequestDto().notifyUserWithdrawalRejected(r, templateId),
            '提现拒绝通知',
        );
    }

    /**
     * 通知提现用户本人：解析 memberUUID → 会员 unionID，构建模板并发送。
     * unionID 缺失或发送异常均跳过并记日志，不向上抛出。
     */
    private async notifyWithdrawalUser(
        record: WithdrawalManagement,
        templateKey: DC0015,
        buildDto: (record: WithdrawalManagement, templateId: string) => MpTplMsgRequestDto,
        label: string,
    ): Promise<void> {
        try {
            const config = await this.systemConfigService.getConfigObjByConfType(DC_GROUP);
            if (!this.isEnabled(config)) {
                return;
            }
            const member = await this.memberManagementService.getDetailByUUID(record.memberUUID);
            const unionid = member?.unionID;
            if (!unionid) {
                this.logger.warn(`${label}跳过：未找到提现用户unionID(memberUUID=${record.memberUUID})`);
                return;
            }
            const dto = buildDto(record, config[templateKey]);
            await this.wxMPApiService.sendTplMsg(unionid, dto);
        } catch (e) {
            this.logger.error(`${label}处理失败`, e);
        }
    }

    /** 总开关 DC00150001：值为 'true' 才发送。 */
    private isEnabled(config: any): boolean {
        return String(config?.[DC0015.启用]).toLowerCase() === 'true';
    }

    /** 财务接收人 DC00150002：逗号分隔的 unionid，去空白、去空项。 */
    private parseRecipients(value: string): string[] {
        return (value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }
}
