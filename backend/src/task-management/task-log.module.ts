import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskLog, TaskLogSchema } from './dto/task-log.schema';
import { TaskLogService } from './task-log.service';

@Module({
    imports: [MongooseModule.forFeature([{ name: TaskLog.name, schema: TaskLogSchema }])],
    providers: [TaskLogService],
    exports: [TaskLogService],
})
export class TaskLogModule { }
