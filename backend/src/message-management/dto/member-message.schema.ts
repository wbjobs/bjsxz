import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from 'mongoose';

export enum MESSAGE_STATUS {
    '未发送' = 0,
    '已发送' = 1,
}

@Schema()
export class MemberMessage extends Document {

    @ApiProperty({ description: '目标用户UUID' })
    @Prop({ required: true, index: true })
    userUUID: string;

    @ApiProperty({ description: '消息标题' })
    @Prop()
    title: string;

    @ApiProperty({ description: '消息内容(JSON)' })
    @Prop({ required: true })
    content: string;

    @ApiProperty({ description: '消息类型: system=系统通知, order=订单通知, activity=活动通知' })
    @Prop({ default: 'system' })
    type: string;

    @ApiProperty({ description: '消息状态: 0=未发送, 1=已发送' })
    @Prop({ default: MESSAGE_STATUS.未发送, index: true })
    status: number;

    @ApiProperty({ description: '发送时间' })
    @Prop()
    sentAt: Date;

    @ApiProperty({ description: '发送人' })
    @Prop()
    sentBy: string;

    @ApiProperty({ description: '创建时间' })
    @Prop({ default: () => new Date() })
    addDate: Date;
}
export type MemberMessageDocument = MemberMessage & Document;

export const MemberMessageSchema = SchemaFactory.createForClass(MemberMessage);
