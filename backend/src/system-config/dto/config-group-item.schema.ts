import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from "mongoose";
import { BaseSchema } from "src/common-dto/base.schema";

/**
 * 参数配置-分组项（自定义配置重构：分组与配置项的关系 + 渲染/绑定元数据）。
 *
 * - groupId 关联 ConfigGroup._id；
 * - confSelect 即字典 dicCode，全局唯一（一个配置项只能归属一个分组）；
 * - allowFetch/isOpen 不在此存储，由值文档（SystemConfig）作为唯一来源，
 *   因此短信/支付/公众号等按 confSelect/confType 读取值的逻辑完全不受影响。
 */
@Schema()
export class ConfigGroupItem extends BaseSchema {

    @ApiProperty({
        description: '所属分组ID(ConfigGroup._id)',
        required: true
    })
    @Prop({
        required: true,
        type: String,
        index: true
    })
    groupId: string;

    @ApiProperty({
        description: '配置选项字典值(dicCode)，全局唯一',
        required: true
    })
    @Prop({
        required: true,
        type: String,
        unique: true
    })
    confSelect: string;

    @ApiProperty({
        description: '配置字典类型(仅展示用，值读取不依赖该字段)',
        required: false
    })
    @Prop()
    confType: string;

    @ApiProperty({
        description: '配置名称，默认为confSelect名称',
        required: false
    })
    @Prop()
    labelName: string;

    @ApiProperty({
        description: '配置说明',
        required: false
    })
    @Prop()
    description: string;

    @ApiProperty({
        description: '绑定dom',
        required: false
    })
    @Prop()
    dom: string;

    @ApiProperty({
        description: '绑定dom获取数据URL',
        required: false
    })
    @Prop()
    dataUrl: string;

    @ApiProperty({
        description: '选项标签字段',
        required: false
    })
    @Prop()
    dataLabel: string;

    @ApiProperty({
        description: '选项值字段',
        required: false
    })
    @Prop()
    dataValue: string;

    @ApiProperty({
        description: '排序，升序',
        required: false
    })
    @Prop()
    sortAsc: number;

    @ApiProperty({
        description: '默认值',
        required: false
    })
    @Prop()
    defaultValue: string;
}

export type ConfigGroupItemDocument = ConfigGroupItem & Document;

export const ConfigGroupItemSchema = SchemaFactory.createForClass(ConfigGroupItem);
