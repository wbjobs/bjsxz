import { Injectable, Logger } from "@nestjs/common";
import { TaskRunService } from "src/task-management/dto/task-service.interface";
import { TaskDto } from "src/task-management/dto/task.dto";
import { MEMBER_TASK_TYPE, MemberTaskCommand } from "./dto/member-task.dto";
import { MemberManagementService } from "./member-management.service";
import { MemberMessageService } from "src/message-management/member-message.service";
import { WsGateway } from "src/web-socket/ws.gateway";
import { IsMemberTask } from "src/decorator/is-member-task.decorator";

/**
 * 任务防抖
 */
const antiShake: TaskDto<MemberTaskCommand>[] = [];
@Injectable()
export class MemberTaskService implements TaskRunService {
    private readonly logger = new Logger(MemberTaskService.name);
    private readonly req = { userName: '系统-会员任务' }

    constructor(
        private memberManagementService: MemberManagementService,
        private memberMessageService: MemberMessageService,
        private wsGateway: WsGateway,
    ) { }
    runDay(): void {

    }

    @IsMemberTask()
    async run(task: TaskDto<MemberTaskCommand>): Promise<void> {
        antiShake.push(task);
        const runTask = async () => {
            if (antiShake.length > 0) {
                const { data } = antiShake.pop();
                const start = new Date();
                switch (data.type) {
                    case MEMBER_TASK_TYPE.上线:
                        await this.memberManagementService.addConnection(
                            data.UUID,
                            data.data,
                            data.deviceType || 'miniProgram',
                            this.req
                        );
                        // 上线后补发未发送消息
                        await this.pushPendingMessages(data.UUID, data.data);
                        break;
                    case MEMBER_TASK_TYPE.下线:
                        await this.memberManagementService.removeConnection(
                            data.UUID,
                            data.data,
                            this.req
                        );
                        break;
                }
                this.logger.log(`耗时：${((new Date().getTime() - start.getTime()) / 1000).toFixed(2)}s`)
                await runTask();
            }
        }
        await runTask();
    }

    /**
     * 用户上线时推送所有未发送消息到当前连接
     */
    private async pushPendingMessages(userUUID: string, socketId: string): Promise<void> {
        const pendingMessages = await this.memberMessageService.getPendingMessages(userUUID);
        if (pendingMessages.length === 0) return;

        const messageIds: any[] = [];
        for (const msg of pendingMessages) {
            const payload = {
                title: msg.title,
                content: msg.content,
                type: msg.type,
                sentAt: msg.sentAt || new Date(),
            };
            this.wsGateway.to('message', socketId, payload);
            messageIds.push(msg._id);
        }

        await this.memberMessageService.markAsSent(messageIds);
        this.logger.log(`用户${userUUID}上线补发${pendingMessages.length}条消息`);
    }

    runMonth(): void {

    }
}
