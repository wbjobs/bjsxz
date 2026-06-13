import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from 'mongoose';
import { BaseSchema } from "src/common-dto/base.schema";

@Schema()
export class TaskLog extends BaseSchema {

    @Prop({ required: true })
    taskType: string;

    @Prop({ required: true })
    taskTypeText: string;

    @Prop({ required: true })
    trigger: string;

    @Prop({ required: true, default: 'running' })
    taskStatus: string;

    @Prop()
    startTime: Date;

    @Prop()
    endTime: Date;

    @Prop()
    duration: number;

    @Prop({ default: 0 })
    newCount: number;

    @Prop({ default: 0 })
    deleteCount: number;

    @Prop({ default: 0 })
    totalCount: number;

    @Prop()
    errorMessage: string;

    @Prop()
    operator: string;
}

export type TaskLogDocument = TaskLog & Document;
export const TaskLogSchema = SchemaFactory.createForClass(TaskLog);
