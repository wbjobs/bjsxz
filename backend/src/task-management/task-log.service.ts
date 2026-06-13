import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import { TaskLog, TaskLogDocument } from './dto/task-log.schema';
import { TaskLogDto } from './dto/task-log.dto';
import { TaskLogPageDto } from './dto/task-log-page.dto';

export interface SyncResult {
    totalCount: number;
    newCount: number;
    deleteCount: number;
}

@Injectable()
export class TaskLogService {
    private readonly logger = new Logger(TaskLogService.name);

    constructor(
        @InjectModel(TaskLog.name) private taskLogModel: Model<TaskLogDocument>
    ) { }

    async start(taskType: string, taskTypeText: string, trigger: string, operator: string): Promise<string> {
        const log = new this.taskLogModel({
            taskType,
            taskTypeText,
            trigger,
            taskStatus: 'running',
            startTime: new Date(),
            operator,
            addDate: new Date(),
            addUser: operator,
        });
        const saved = await log.save();
        this.logger.log(`任务开始: ${taskTypeText}, 触发方式: ${trigger}`);
        return saved._id.toString();
    }

    async finish(logId: string, result: SyncResult): Promise<void> {
        const endTime = new Date();
        const log = await this.taskLogModel.findById(logId);
        if (!log) return;
        const duration = ((endTime.getTime() - log.startTime.getTime()) / 1000);
        await this.taskLogModel.updateOne({ _id: logId }, {
            $set: {
                taskStatus: 'success',
                endTime,
                duration: Number(duration.toFixed(2)),
                totalCount: result.totalCount,
                newCount: result.newCount,
                deleteCount: result.deleteCount,
                updateDate: new Date(),
            }
        });
        this.logger.log(`任务完成: ${log.taskTypeText}, 耗时: ${duration.toFixed(2)}s, 新增: ${result.newCount}, 删除: ${result.deleteCount}, 总计: ${result.totalCount}`);
    }

    async fail(logId: string, errorMessage: string): Promise<void> {
        const endTime = new Date();
        const log = await this.taskLogModel.findById(logId);
        if (!log) return;
        const duration = ((endTime.getTime() - log.startTime.getTime()) / 1000);
        await this.taskLogModel.updateOne({ _id: logId }, {
            $set: {
                taskStatus: 'failed',
                endTime,
                duration: Number(duration.toFixed(2)),
                errorMessage,
                updateDate: new Date(),
            }
        });
        this.logger.error(`任务失败: ${log.taskTypeText}, 错误: ${errorMessage}`);
    }

    async skip(taskType: string, taskTypeText: string, trigger: string, reason: string): Promise<void> {
        await new this.taskLogModel({
            taskType,
            taskTypeText,
            trigger,
            taskStatus: 'skipped',
            errorMessage: reason,
            startTime: new Date(),
            endTime: new Date(),
            duration: 0,
            addDate: new Date(),
            addUser: '系统',
        }).save();
        this.logger.log(`任务跳过: ${taskTypeText}, 原因: ${reason}`);
    }

    async getPage(pageDto: TaskLogPageDto): Promise<PageResponseDto<TaskLogDto>> {
        const map: any = {};
        if (pageDto.taskType) {
            map.taskType = pageDto.taskType;
        }
        if (pageDto.taskStatus) {
            map.taskStatus = pageDto.taskStatus;
        }
        if (pageDto.startTime || pageDto.endTime) {
            map.startTime = {};
            if (pageDto.startTime) {
                map.startTime.$gte = new Date(pageDto.startTime);
            }
            if (pageDto.endTime) {
                map.startTime.$lte = new Date(pageDto.endTime);
            }
        }
        const pageData = new PageResponseDto<TaskLogDto>();
        pageData.total = await this.taskLogModel.countDocuments(map);
        const list = await this.taskLogModel.find(map)
            .limit(pageDto.pageSize)
            .skip((pageDto.pageIndex - 1) * pageDto.pageSize)
            .sort({ startTime: -1 });
        pageData.list = list.map(item => new TaskLogDto(item));
        return pageData;
    }
}
