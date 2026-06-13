import { Injectable, Logger } from "@nestjs/common";
import { ALL_CLIENT_TYPES, CLIENT_TYPE } from "src/common-dto/client-type.enum";
import { MemberManagementService } from "src/member-management/member-management.service";
import { MessagePayload, MessageService } from "src/message/message.service";
import { UUID } from "src/utils/random-tools";
import { WsGateway } from "./ws.gateway";

/** 一次推送的结果统计 */
export interface PushResult {
    batchId: string;
    /** 生成的消息记录总数（接收者数 × 端数） */
    total: number;
    /** 接收端在线、已即时下发的条数 */
    delivered: number;
    /** 接收端离线、留待重连补发的条数 */
    queued: number;
}

/**
 * 推送服务：后台按用户（单个或多个 UUID）推送消息。
 * 为每个接收者 × 每个目标端生成一条消息记录；该端在线则即时下发并标记已发送，
 * 离线则保持未发送，等待该端重连时由网关补发。
 */
@Injectable()
export class PushService {
    private readonly logger = new Logger(PushService.name);
    constructor(
        private readonly wsGateway: WsGateway,
        private readonly messageService: MessageService,
        private readonly memberManagementService: MemberManagementService,
    ) { }

    /**
     * 按用户推送消息。
     * @param memberUUIDs 接收会员UUID列表
     * @param clients 目标端，缺省推送到全部端
     * @param payload 消息体
     * @param req 操作人请求
     */
    async pushToUsers(
        memberUUIDs: string[],
        clients: CLIENT_TYPE[] | undefined,
        payload: MessagePayload,
        req: any,
    ): Promise<PushResult> {
        const targetClients = clients && clients.length ? clients : ALL_CLIENT_TYPES;
        const batchId = UUID();
        const records = await this.messageService.createForRecipients(memberUUIDs, targetClients, payload, req, batchId);
        let delivered = 0;
        let queued = 0;
        for (const record of records) {
            const conns = await this.memberManagementService.getOnlineConnections(record.memberUUID, [record.client]);
            if (conns.length) {
                const data = {
                    messageUUID: record.messageUUID,
                    batchId: record.batchId,
                    title: record.title,
                    content: record.content,
                    type: record.type,
                };
                conns.forEach(c => this.wsGateway.to('message', c.socketId, data));
                await this.messageService.markSent(record.messageUUID, conns[0].socketId);
                delivered++;
            } else {
                queued++;
            }
        }
        this.logger.log(`推送批次 ${batchId}：总计 ${records.length}，即时下发 ${delivered}，待补发 ${queued}`);
        return { batchId, total: records.length, delivered, queued };
    }
}
