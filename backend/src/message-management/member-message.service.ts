import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MemberMessage, MemberMessageDocument, MESSAGE_STATUS } from './dto/member-message.schema';
import { SendMessageDto, MessagePageForm } from './dto/member-message.dto';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import { MemberManagementService } from 'src/member-management/member-management.service';

@Injectable()
export class MemberMessageService {
    private readonly logger = new Logger(MemberMessageService.name);

    constructor(
        @InjectModel(MemberMessage.name) private memberMessageModel: Model<MemberMessageDocument>,
        private memberManagementService: MemberManagementService,
    ) { }

    /**
     * 创建消息（存储）
     * 在线用户标记为已发送，离线用户标记为未发送
     * 返回需要实时推送的在线用户socketId映射
     */
    async createMessages(dto: SendMessageDto, req: any): Promise<{ sent: number; unsent: number; onlinePushMap: Map<string, string[]> }> {
        const sentBy = req?.user?.userName || '系统';
        let sent = 0;
        let unsent = 0;
        const onlinePushMap = new Map<string, string[]>();

        for (const userUUID of dto.userUUIDs) {
            const socketIds = await this.memberManagementService.getSocketIds(userUUID);

            if (socketIds.length > 0) {
                await new this.memberMessageModel({
                    userUUID,
                    title: dto.title,
                    content: dto.content,
                    type: dto.type || 'system',
                    status: MESSAGE_STATUS.已发送,
                    sentAt: new Date(),
                    sentBy,
                    addDate: new Date(),
                }).save();
                onlinePushMap.set(userUUID, socketIds);
                sent++;
            } else {
                await new this.memberMessageModel({
                    userUUID,
                    title: dto.title,
                    content: dto.content,
                    type: dto.type || 'system',
                    status: MESSAGE_STATUS.未发送,
                    sentBy,
                    addDate: new Date(),
                }).save();
                unsent++;
            }
        }

        this.logger.log(`消息创建完成: 在线${sent}人, 离线${unsent}人`);
        return { sent, unsent, onlinePushMap };
    }

    /**
     * 获取用户所有未发送消息（用于上线补发）
     */
    async getPendingMessages(userUUID: string): Promise<MemberMessage[]> {
        return await this.memberMessageModel.find({
            userUUID,
            status: MESSAGE_STATUS.未发送,
        }).sort({ addDate: 1 });
    }

    /**
     * 批量标记消息为已发送
     */
    async markAsSent(messageIds: any[]): Promise<void> {
        if (messageIds.length === 0) return;
        await this.memberMessageModel.updateMany(
            { _id: { $in: messageIds } },
            { $set: { status: MESSAGE_STATUS.已发送, sentAt: new Date() } }
        );
    }

    /**
     * 获取消息分页列表
     */
    async getMessagePage(pageForm: MessagePageForm): Promise<PageResponseDto<MemberMessage>> {
        const map: any = {};
        if (pageForm.userUUID) {
            map.userUUID = pageForm.userUUID;
        }
        if (pageForm.status !== undefined && pageForm.status !== null) {
            map.status = pageForm.status;
        }

        const pageData = new PageResponseDto<MemberMessage>();
        pageData.total = await this.memberMessageModel.countDocuments(map);
        pageData.list = await this.memberMessageModel.find(map)
            .limit(pageForm.pageSize)
            .skip((pageForm.pageIndex - 1) * pageForm.pageSize)
            .sort({ addDate: -1 });
        return pageData;
    }

    /**
     * 获取指定用户的未发送消息数
     */
    async getUnsentCount(userUUID: string): Promise<number> {
        return await this.memberMessageModel.countDocuments({
            userUUID,
            status: MESSAGE_STATUS.未发送,
        });
    }

    /**
     * 删除消息
     */
    async deleteMessage(id: string): Promise<any> {
        return await this.memberMessageModel.deleteOne({ _id: id });
    }
}
