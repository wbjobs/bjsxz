import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from "mongoose";
import { BaseSchema } from "src/common-dto/base.schema";

/**
 * 参数配置-分组（自定义配置重构：分组结构持久化）。
 * 仅承载布局信息（分组名称/说明/排序/链接）。配置值仍存放于 SystemConfig 集合。
 */
@Schema()
export class ConfigGroup extends BaseSchema {

    @ApiProperty({
        description: '分组名称',
        required: true
    })
    @Prop({
        required: true,
        type: String
    })
    name: string;

    @ApiProperty({
        description: '分组说明',
        required: false
    })
    @Prop()
    description: string;

    @ApiProperty({
        description: '排序，升序',
        required: false
    })
    @Prop()
    sortAsc: number;

    @ApiProperty({
        description: '分组链接',
        required: false
    })
    @Prop({
        type: [{ linkName: String, linkUrl: String }],
        default: []
    })
    linkArr: { linkName: string; linkUrl: string }[];
}

export type ConfigGroupDocument = ConfigGroup & Document;

export const ConfigGroupSchema = SchemaFactory.createForClass(ConfigGroup);
