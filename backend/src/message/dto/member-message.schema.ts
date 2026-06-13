import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from "mongoose";
import { BaseSchema } from "src/common-dto/base.schema";
import { CLIENT_TYPE } from "src/common-dto/client-type.enum";

/** 消息发送状态 */
export enum MESSAGE_STATUS {
    未发送 = 0,
    已发送 = 1,
}

/**
 * 会员消息：后台按用户推送时，为每个接收者 × 每个目标端各生成一条记录，
 * 在线即时下发并标记已发送，离线则保留未发送，待该端重连时补发。
 */
@Schema()
export class MemberMessage extends BaseSchema {
    @ApiProperty({ description: '消息UUID（单条消息唯一标识）' })
    @Prop({ required: true })
    messageUUID: string;

    @ApiProperty({ description: '批次id（同一次推送产生的所有消息共享）' })
    @Prop()
    batchId: string;

    @ApiProperty({ description: '接收会员UUID' })
    @Prop({ required: true })
    memberUUID: string;

    @ApiProperty({ description: '目标端：miniProgram/admin' })
    @Prop({ required: true })
    client: CLIENT_TYPE;

    @ApiProperty({ description: '消息标题' })
    @Prop()
    title: string;

    @ApiProperty({ description: '消息内容（任意结构）' })
    @Prop({ type: Object })
    content: any;

    @ApiProperty({ description: '消息类型，默认 system' })
    @Prop({ default: 'system' })
    type: string;

    @ApiProperty({ description: '状态：0未发送，1已发送' })
    @Prop({ default: MESSAGE_STATUS.未发送 })
    status: MESSAGE_STATUS;

    @ApiProperty({ description: '送达时间' })
    @Prop()
    sentAt: Date;

    @ApiProperty({ description: '送达时使用的socketId' })
    @Prop()
    socketId: string;
}
export type MemberMessageDocument = MemberMessage & Document;

export const MemberMessageSchema = SchemaFactory.createForClass(MemberMessage);
// 补发/分页常用查询：按接收者+端+状态
MemberMessageSchema.index({ memberUUID: 1, client: 1, status: 1 });
