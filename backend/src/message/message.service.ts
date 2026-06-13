import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { PageResponseDto } from "src/common-dto/page-response.dto";
import { CLIENT_TYPE } from "src/common-dto/client-type.enum";
import { UUID } from "src/utils/random-tools";
import { MemberMessage, MemberMessageDocument, MESSAGE_STATUS } from "./dto/member-message.schema";
import { MessagePageForm } from "./dto/message-page-form.dto";

/** 推送消息体 */
export interface MessagePayload {
    title?: string;
    content: any;
    type?: string;
}

@Injectable()
export class MessageService {
    private readonly logger = new Logger(MessageService.name);
    constructor(
        @InjectModel(MemberMessage.name) private memberMessageModel: Model<MemberMessageDocument>,
    ) { }

    /**
     * 为多个接收者 × 多个端创建消息记录（初始状态为未发送）。
     * @param memberUUIDs 接收会员UUID列表
     * @param clients 目标端列表
     * @param payload 消息体
     * @param req 操作人请求（用于记录操作人）
     * @param batchId 本次推送批次id
     * @returns 创建出的消息记录
     */
    async createForRecipients(
        memberUUIDs: string[],
        clients: CLIENT_TYPE[],
        payload: MessagePayload,
        req: any,
        batchId: string,
    ): Promise<MemberMessage[]> {
        const now = new Date();
        const docs: any[] = [];
        for (const memberUUID of memberUUIDs) {
            for (const client of clients) {
                docs.push({
                    messageUUID: UUID(),
                    batchId,
                    memberUUID,
                    client,
                    title: payload.title,
                    content: payload.content,
                    type: payload.type ?? 'system',
                    status: MESSAGE_STATUS.未发送,
                    addUser: req?.user?.userName,
                    addDate: now,
                    updateUser: req?.user?.userName,
                    updateDate: now,
                });
            }
        }
        if (!docs.length) {
            return [];
        }
        return await this.memberMessageModel.insertMany(docs);
    }

    /**
     * 标记某条消息为已发送，并记录送达时间与 socketId。
     * @param messageUUID 消息UUID
     * @param socketId 送达使用的 socketId
     */
    async markSent(messageUUID: string, socketId: string): Promise<any> {
        return await this.memberMessageModel.updateOne(
            { messageUUID },
            { $set: { status: MESSAGE_STATUS.已发送, sentAt: new Date(), socketId, updateDate: new Date() } }
        );
    }

    /**
     * 获取会员某端尚未发送（离线期间堆积）的消息，按时间正序，用于重连补发。
     * @param memberUUID 接收会员UUID
     * @param client 端类型
     */
    async getUndelivered(memberUUID: string, client: CLIENT_TYPE): Promise<MemberMessage[]> {
        return await this.memberMessageModel
            .find({ memberUUID, client, status: MESSAGE_STATUS.未发送 })
            .sort({ addDate: 1 });
    }

    /**
     * 消息分页（后台查看推送记录），支持按接收者/端/状态筛选。
     * @param pageForm 分页与筛选条件
     */
    async getPage(pageForm: MessagePageForm): Promise<PageResponseDto<MemberMessage>> {
        const keyWord = pageForm?.keyWord ? pageForm?.keyWord : '';
        const map: any = {
            $or: [
                { title: { $regex: keyWord } },
                { memberUUID: { $regex: keyWord } },
            ],
        };
        if (pageForm.memberUUID) {
            map.memberUUID = pageForm.memberUUID;
        }
        if (pageForm.client) {
            map.client = pageForm.client;
        }
        if (pageForm.status !== undefined && pageForm.status !== null && String(pageForm.status) !== '') {
            map.status = Number(pageForm.status);
        }
        const pageData = new PageResponseDto<MemberMessage>();
        pageData.total = await this.memberMessageModel.countDocuments(map);
        pageData.list = await this.memberMessageModel
            .find(map)
            .limit(pageForm.pageSize)
            .skip((pageForm.pageIndex - 1) * pageForm.pageSize)
            .sort({ addDate: -1 });
        return pageData;
    }
}
