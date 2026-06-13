import { Logger } from '@nestjs/common';
import { WithdrawalNotificationService } from './withdrawal-notification.service';
import { DC0012, DC0015 } from 'src/data-dictionary/dic-enum';
import { WithdrawalManagement } from './dto/withdrawal-management.schema';

// `sharp` is a native module pulled in transitively (file-upload → file-tools) when importing
// the real WxMPApiService/MemberManagementService for DI typing. It is irrelevant to this unit
// test (everything is mocked), so stub it to avoid loading its platform binary.
jest.mock('sharp', () => jest.fn());

const makeConfig = (overrides: Record<string, string> = {}) => ({
    [DC0015.启用]: 'true',
    [DC0015.财务接收人]: 'fu1,fu2',
    [DC0015.申请创建模板ID]: 'TPL_CREATE',
    [DC0015.审核通过模板ID]: 'TPL_APPROVE',
    [DC0015.拒绝模板ID]: 'TPL_REJECT',
    [DC0015.审核列表跳转地址]: 'https://admin.example.com/business/withdrawalManagement',
    ...overrides,
});

const makeRecord = (over: Partial<WithdrawalManagement> = {}): WithdrawalManagement =>
    ({
        memberUUID: 'member-uuid-1',
        userSnapshot: JSON.stringify({ name: '小明' }),
        amount: 10000,
        withdrawalNo: 'WD123',
        rejectReason: '材料不全',
        reviewedCheckType: DC0012.会员提现,
        ...over,
    } as WithdrawalManagement);

describe('WithdrawalNotificationService', () => {
    let service: WithdrawalNotificationService;
    let sendTplMsg: jest.Mock;
    let getConfigObjByConfType: jest.Mock;
    let getDetailByUUID: jest.Mock;

    beforeEach(() => {
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        sendTplMsg = jest.fn().mockResolvedValue({ errcode: 0 });
        getConfigObjByConfType = jest.fn().mockResolvedValue(makeConfig());
        getDetailByUUID = jest.fn().mockResolvedValue({ unionID: 'user-union-1' });
        service = new WithdrawalNotificationService(
            { getConfigObjByConfType } as any,
            { sendTplMsg } as any,
            { getDetailByUUID } as any,
        );
    });

    afterEach(() => jest.restoreAllMocks());

    describe('master switch', () => {
        it('does not send anything when DC00150001 is disabled', async () => {
            getConfigObjByConfType.mockResolvedValue(makeConfig({ [DC0015.启用]: 'false' }));
            await service.notifyFinanceOnCreate(makeRecord());
            await service.notifyUserOnApprove(makeRecord());
            await service.notifyUserOnReject(makeRecord());
            expect(sendTplMsg).not.toHaveBeenCalled();
        });
    });

    describe('notifyFinanceOnCreate', () => {
        it('sends to every configured finance unionid individually', async () => {
            await service.notifyFinanceOnCreate(makeRecord());
            expect(sendTplMsg).toHaveBeenCalledTimes(2);
            expect(sendTplMsg.mock.calls[0][0]).toBe('fu1');
            expect(sendTplMsg.mock.calls[1][0]).toBe('fu2');
        });

        it('builds the finance template with configured template_id, audit url and 会员 prefix', async () => {
            await service.notifyFinanceOnCreate(makeRecord({ reviewedCheckType: DC0012.会员提现, userSnapshot: JSON.stringify({ name: '小明' }) }));
            const dto = sendTplMsg.mock.calls[0][1];
            expect(dto.template_id).toBe('TPL_CREATE');
            expect(dto.url).toBe('https://admin.example.com/business/withdrawalManagement');
            expect(dto.data.keyword1.value).toBe('会员-小明');
            expect(dto.data.keyword2.value).toBe('100.00元');
        });

        it('uses the 服务人员 prefix when reviewedCheckType is not 会员提现', async () => {
            await service.notifyFinanceOnCreate(makeRecord({ reviewedCheckType: undefined, userSnapshot: JSON.stringify({ name: '员工A' }) }));
            const dto = sendTplMsg.mock.calls[0][1];
            expect(dto.data.keyword1.value).toBe('服务人员-员工A');
        });

        it('keeps sending to remaining recipients when one send fails', async () => {
            sendTplMsg.mockRejectedValueOnce(new Error('fu1 未关注公众号')).mockResolvedValueOnce({ errcode: 0 });
            await expect(service.notifyFinanceOnCreate(makeRecord())).resolves.toBeUndefined();
            expect(sendTplMsg).toHaveBeenCalledTimes(2);
        });
    });

    describe('notifyUserOnApprove', () => {
        it('resolves the withdrawer unionID and sends the approve template', async () => {
            const record = makeRecord({ memberUUID: 'm-9', withdrawalNo: 'WD999' });
            await service.notifyUserOnApprove(record);
            expect(getDetailByUUID).toHaveBeenCalledWith('m-9');
            expect(sendTplMsg).toHaveBeenCalledTimes(1);
            expect(sendTplMsg.mock.calls[0][0]).toBe('user-union-1');
            const dto = sendTplMsg.mock.calls[0][1];
            expect(dto.template_id).toBe('TPL_APPROVE');
            expect(dto.data.keyword2.value).toBe('通过');
            expect(dto.data.keyword3.value).toBe('WD999');
        });

        it('skips without throwing when the withdrawer has no unionID', async () => {
            getDetailByUUID.mockResolvedValue(null);
            await expect(service.notifyUserOnApprove(makeRecord())).resolves.toBeUndefined();
            expect(sendTplMsg).not.toHaveBeenCalled();
        });

        it('swallows send errors and never rethrows', async () => {
            sendTplMsg.mockRejectedValue(new Error('用户未关注公众号'));
            await expect(service.notifyUserOnApprove(makeRecord())).resolves.toBeUndefined();
        });
    });

    describe('notifyUserOnReject', () => {
        it('sends the reject template containing the reject reason', async () => {
            await service.notifyUserOnReject(makeRecord({ rejectReason: '资料缺失' }));
            expect(sendTplMsg.mock.calls[0][0]).toBe('user-union-1');
            const dto = sendTplMsg.mock.calls[0][1];
            expect(dto.template_id).toBe('TPL_REJECT');
            expect(dto.data.keyword2.value).toBe('拒绝');
            expect(dto.data.keyword3.value).toBe('资料缺失');
        });
    });
});
