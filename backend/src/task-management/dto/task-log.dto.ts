import { BaseDTO } from "src/common-dto/base.dto";
import { TaskLog } from "./task-log.schema";

export class TaskLogDto extends BaseDTO {
    taskType: string;
    taskTypeText: string;
    trigger: string;
    taskStatus: string;
    startTime: Date;
    endTime: Date;
    duration: number;
    newCount: number;
    deleteCount: number;
    totalCount: number;
    errorMessage: string;
    operator: string;

    constructor(taskLog?: TaskLog) {
        super();
        if (taskLog) {
            this.taskType = taskLog.taskType;
            this.taskTypeText = taskLog.taskTypeText;
            this.trigger = taskLog.trigger;
            this.taskStatus = taskLog.taskStatus;
            this.startTime = taskLog.startTime;
            this.endTime = taskLog.endTime;
            this.duration = taskLog.duration;
            this.newCount = taskLog.newCount;
            this.deleteCount = taskLog.deleteCount;
            this.totalCount = taskLog.totalCount;
            this.errorMessage = taskLog.errorMessage;
            this.operator = taskLog.operator;
        }
    }
}
