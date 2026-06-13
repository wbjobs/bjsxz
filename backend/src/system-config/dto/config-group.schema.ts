import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from 'mongoose';

@Schema()
export class ConfigGroup extends Document {
    @ApiProperty({ description: '分组唯一标识' })
    @Prop({ required: true, unique: true })
    uuid: string;

    @ApiProperty({ description: '分组名称' })
    @Prop({ required: true })
    name: string;

    @ApiProperty({ description: '分组说明', required: false })
    @Prop({ required: false })
    description: string;

    @ApiProperty({ description: '分组链接', required: false })
    @Prop({ required: false, type: [{ linkName: String, linkUrl: String }], _id: false })
    linkArr: GroupLink[];

    @ApiProperty({ description: '排序，升序' })
    @Prop({ required: false, default: 0 })
    sortAsc: number;
}

export class GroupLink {
    @ApiProperty({ description: '链接名称' })
    linkName: string;
    @ApiProperty({ description: '链接URL' })
    linkUrl: string;
}

export type ConfigGroupDocument = ConfigGroup & Document;
export const ConfigGroupSchema = SchemaFactory.createForClass(ConfigGroup);

@Schema()
export class ConfigGroupItem extends Document {
    @ApiProperty({ description: '关联分组UUID' })
    @Prop({ required: true })
    groupUuid: string;

    @ApiProperty({ description: '配置选项字典值，关联SystemConfig' })
    @Prop({ required: true, unique: true })
    confSelect: string;

    @ApiProperty({ description: '配置字典类型' })
    @Prop({ required: false })
    confType: string;

    @ApiProperty({ description: '配置名称' })
    @Prop({ required: false })
    labelName: string;

    @ApiProperty({ description: '是否允许查看' })
    @Prop({ required: false })
    allowFetch: boolean;

    @ApiProperty({ description: '是否公开' })
    @Prop({ required: false })
    isOpen: boolean;

    @ApiProperty({ description: '配置说明' })
    @Prop({ required: false })
    description: string;

    @ApiProperty({ description: '绑定DOM控件类型' })
    @Prop({ required: false })
    dom: string;

    @ApiProperty({ description: '下拉选项数据源URL' })
    @Prop({ required: false })
    dataUrl: string;

    @ApiProperty({ description: '选项标签字段' })
    @Prop({ required: false })
    dataLabel: string;

    @ApiProperty({ description: '选项值字段' })
    @Prop({ required: false })
    dataValue: string;

    @ApiProperty({ description: '排序，升序' })
    @Prop({ required: false, default: 0 })
    sortAsc: number;

    @ApiProperty({ description: '默认值' })
    @Prop({ required: false })
    defaultValue: string;
}

export type ConfigGroupItemDocument = ConfigGroupItem & Document;
export const ConfigGroupItemSchema = SchemaFactory.createForClass(ConfigGroupItem);
