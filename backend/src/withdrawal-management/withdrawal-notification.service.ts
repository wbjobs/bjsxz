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
            return snapshot?.unionid || snapshot?.unionID || null;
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
