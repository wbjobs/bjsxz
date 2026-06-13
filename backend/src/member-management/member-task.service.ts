import { Injectable, Logger } from "@nestjs/common";
import { TaskRunService } from "src/task-management/dto/task-service.interface";
import { TaskDto } from "src/task-management/dto/task.dto";
import { MEMBER_TASK_TYPE, MemberTaskCommand } from "./dto/member-task.dto";
import { MemberManagementService } from "./member-management.service";
import { IsMemberTask } from "src/decorator/is-member-task.decorator";

/**
 * 任务防抖
 */
const antiShake: TaskDto<MemberTaskCommand>[] = [];
@Injectable()
export class MemberTaskService implements TaskRunService {
    private readonly logger = new Logger(MemberTaskService.name);

    constructor(
        private memberManagementService: MemberManagementService,
    ) { }
    runDay(): void {

    }

    @IsMemberTask()
    async run(task: TaskDto<MemberTaskCommand>): Promise<void> {
        antiShake.push(task);
        const runTask = async () => {
            if (antiShake.length > 0) {
                // 先进先出，保证多端连接/下线事件按到达顺序处理
                const { data } = antiShake.shift();
                const start = new Date();
                switch (Number(data.type)) {
                    case MEMBER_TASK_TYPE.上线:
                        await this.memberManagementService.addConnection(data.UUID, data.data, data.client);
                        this.logger.log(`会员上线 UUID:${data.UUID} 端:${data.client} socket:${data.data}`);
                        break;
                    case MEMBER_TASK_TYPE.下线:
                        await this.memberManagementService.removeConnection(data.UUID, data.data);
                        this.logger.log(`会员下线 UUID:${data.UUID} 端:${data.client} socket:${data.data}`);
                        break;
                }
                this.logger.log(`耗时：${((new Date().getTime() - start.getTime()) / 1000).toFixed(2)}s`)
                await runTask();
            }
        }
        await runTask();
    }
    runMonth(): void {

    }
}