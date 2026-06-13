import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from 'mongoose';
import { BaseSchema } from "src/common-dto/base.schema";
import { CLIENT_TYPE } from "src/common-dto/client-type.enum";

/**
 * 会员的单个端连接（同一会员可多端同时在线）
 */
@Schema({ _id: false })
export class MemberConnection {
    @ApiProperty({ description: 'socket连接id' })
    @Prop()
    socketId: string;

    @ApiProperty({ description: '端类型：miniProgram/admin' })
    @Prop()
    client: CLIENT_TYPE;

    @ApiProperty({ description: '连接时间' })
    @Prop()
    connectAt: Date;
}
export const MemberConnectionSchema = SchemaFactory.createForClass(MemberConnection);

@Schema()
export class MemberManagement extends BaseSchema {

    /**
     * 会员管理模型
     * 
     */
    @ApiProperty({
        description: '用户名称',
    })
    @Prop()
    userName: string;

    @ApiProperty({
        description: '用户头像',
    })
    @Prop()
    avatar: string;

    @ApiProperty({
        description: '用户UUID',
    })
    @Prop({
        required: true
    })
    UUID: string;

    @ApiProperty({
        description: 'openId',
    })
    @Prop({
        required: true
    })
    openId: string;

    /**
     * UnionID
     */
    @ApiProperty({
        description: 'UnionID',
    })
    @Prop()
    unionID: string;

    @ApiProperty({
        description: '会员二维码',
    })
    @Prop()
    memberQR: string;
    @ApiProperty({
        description: '性别：1男，2女，0未知',
    })
    @Prop()
    sex: number;
    @ApiProperty({
        description: '年龄',
    })
    @Prop()
    age: number;
    @ApiProperty({
        description: '电话号码',
    })
    @Prop()
    phoneNumber: string;
    @ApiProperty({
        description: '用户角色',
    })
    @Prop({
        required: true
    })
    role: string[];
    @ApiProperty({
        description: '会员等级',
    })
    @Prop({
        required: true
    })
    rank: String;
    @ApiProperty({
        description: '会员等级名称',
    })
    @Prop()
    rankText: String;

    @ApiProperty({
        description: '在线连接列表，每个元素代表一个在线的端；为空则全部不在线',
        type: [MemberConnection],
    })
    @Prop({ type: [MemberConnectionSchema], default: [] })
    connections: MemberConnection[];
}
export type MemberManagementDocument = MemberManagement & Document;

export const MemberManagementSchema = SchemaFactory.createForClass(MemberManagement);