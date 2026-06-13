import { MpTplMsgRequestDto } from './mp-tpl-msg-request.dto';
import { DC0012 } from 'src/data-dictionary/dic-enum';
import { WithdrawalManagement } from 'src/withdrawal-management/dto/withdrawal-management.schema';

const WALLET_WITHDRAWAL_PAGE = '/wallet/WithdrawalApplication';

const buildRecord = (over: Partial<WithdrawalManagement>): WithdrawalManagement =>
    ({
        userSnapshot: JSON.stringify({ name: '默认' }),
        amount: 10000,
        ...over,
    } as WithdrawalManagement);

describe('MpTplMsgRequestDto withdrawal builders', () => {
    describe('notifyTheFinanceDepartmentToWithdrawFunds', () => {
        it('uses the configured template_id and audit-list url', () => {
            const dto = new MpTplMsgRequestDto().notifyTheFinanceDepartmentToWithdrawFunds(
                buildRecord({ reviewedCheckType: DC0012.会员提现 }),
                'TPL_CREATE',
                'https://admin.example.com/business/withdrawalManagement',
            );
            expect(dto.template_id).toBe('TPL_CREATE');
            expect(dto.url).toBe('https://admin.example.com/business/withdrawalManagement');
        });

        it('prefixes the withdrawer with 会员- when reviewedCheckType is 会员提现', () => {
            const dto = new MpTplMsgRequestDto().notifyTheFinanceDepartmentToWithdrawFunds(
                buildRecord({ reviewedCheckType: DC0012.会员提现, userSnapshot: JSON.stringify({ name: '小明' }), amount: 10000 }),
                'TPL_CREATE',
                'https://admin.example.com/withdraw',
            );
            expect(dto.data.keyword1.value).toBe('会员-小明');
            expect(dto.data.keyword2.value).toBe('100.00元');
        });

        it('prefixes the withdrawer with 服务人员- when reviewedCheckType is not 会员提现', () => {
            const dto = new MpTplMsgRequestDto().notifyTheFinanceDepartmentToWithdrawFunds(
                buildRecord({ reviewedCheckType: undefined, userSnapshot: JSON.stringify({ name: '员工A' }), amount: 5000 }),
                'TPL_CREATE',
                'https://admin.example.com/withdraw',
            );
            expect(dto.data.keyword1.value).toBe('服务人员-员工A');
            expect(dto.data.keyword2.value).toBe('50.00元');
        });
    });

    describe('notifyUserWithdrawalApproved', () => {
        it('builds amount / 通过 / withdrawalNo and jumps to the wallet page', () => {
            const dto = new MpTplMsgRequestDto().notifyUserWithdrawalApproved(
                buildRecord({ amount: 10000, withdrawalNo: 'WD123' }),
                'TPL_APPROVE',
            );
            expect(dto.template_id).toBe('TPL_APPROVE');
            expect(dto.data.keyword1.value).toBe('100.00元');
            expect(dto.data.keyword2.value).toBe('通过');
            expect(dto.data.keyword3.value).toBe('WD123');
            expect(dto.miniprogram.pagepath).toBe(WALLET_WITHDRAWAL_PAGE);
            expect(dto.url).toBeUndefined();
        });
    });

    describe('notifyUserWithdrawalRejected', () => {
        it('builds amount / 拒绝 / rejectReason and jumps to the wallet page', () => {
            const dto = new MpTplMsgRequestDto().notifyUserWithdrawalRejected(
                buildRecord({ amount: 8000, rejectReason: '材料不全' }),
                'TPL_REJECT',
            );
            expect(dto.template_id).toBe('TPL_REJECT');
            expect(dto.data.keyword1.value).toBe('80.00元');
            expect(dto.data.keyword2.value).toBe('拒绝');
            expect(dto.data.keyword3.value).toBe('材料不全');
            expect(dto.miniprogram.pagepath).toBe(WALLET_WITHDRAWAL_PAGE);
            expect(dto.url).toBeUndefined();
        });
    });
});
