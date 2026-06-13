
import { Injectable, Logger, UseFilters, UseGuards } from "@nestjs/common";
import {
    ConnectedSocket,
    MessageBody,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from "@nestjs/websockets";
import { OnGatewayConnection } from "@nestjs/websockets/interfaces/hooks";
import { Server, Socket } from "socket.io";
import { JwtWsAuthGuard } from "src/auth/guard/jwt-ws-auth.guard";
import { WSReq } from "src/decorator/ws-req.decorator";
import { MEMBER_TASK_TYPE, MemberTaskDto } from "src/member-management/dto/member-task.dto";
import { MemberManagementService } from "src/member-management/member-management.service";
import { CreateTaskService } from "src/task-management/create-task.service";
import { MessageService } from "src/message/message.service";
import { toClientType } from "src/common-dto/client-type.enum";
/**
 * 服务端参考
 * 官方文档： https://nestjs.bootcss.com/websockets/gateways.html
 * github案例：
 */
@WebSocketGateway({ cors: { origin: "*" } })
@UseGuards(JwtWsAuthGuard)
@Injectable()
export class WsGateway implements OnGatewayConnection {
    // 广播
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(WsGateway.name);

    constructor(
        private memberManagementService: MemberManagementService,
        private createTaskService: CreateTaskService,
        private messageService: MessageService,
    ) {
        this.memberManagementService.allOffline();
    }
    @WSReq()
    async handleConnection(client: Socket, req: any) {
        // 端类型：握手 query.client，缺省回退到小程序
        const clientType = toClientType(client.handshake?.query?.client);
        console.log('客户端连接成功', client.id, clientType);
        // 用户上线：经任务队列把该端的连接写入会员的 connections
        await this.createTaskService.createTask(new MemberTaskDto(
            req.user.UUID,
            MEMBER_TASK_TYPE.上线,
            client.id,
            clientType,
        ));
        // 补发离线期间堆积的未发送消息（仅当前端），下发后标记已发送
        try {
            const undelivered = await this.messageService.getUndelivered(req.user.UUID, clientType);
            for (const record of undelivered) {
                client.emit('message', {
                    messageUUID: record.messageUUID,
                    batchId: record.batchId,
                    title: record.title,
                    content: record.content,
                    type: record.type,
                });
                await this.messageService.markSent(record.messageUUID, client.id);
            }
            if (undelivered.length) {
                this.logger.log(`重连补发 ${undelivered.length} 条消息 UUID:${req.user.UUID} 端:${clientType}`);
            }
        } catch (e) {
            this.logger.error('补发离线消息失败', e);
        }

        client.on('disconnect', async () => {
            console.log('客户端连接销毁', client.id, clientType);
            // 用户下线：经任务队列移除该端对应 socket 的连接
            await this.createTaskService.createTask(new MemberTaskDto(
                req.user.UUID,
                MEMBER_TASK_TYPE.下线,
                client.id,
                clientType,
            ));
        });
        client.emit('message', "连接成功");
    }

    @WSReq()
    @SubscribeMessage('message')
    handleMessage(@MessageBody() data: any, @ConnectedSocket() client: Socket, req: any): void {
        console.log('收到消息', { data })
        // 单播
        // this.server.to(client.id).emit('message', data.msg);
        // 广播
        // this.server.emit('message', data.msg);
    }

    /**
     * 发送给所有连接的用户
     * @param event 事件命名
     * @param data 发送数据
     */
    toAll(event: string, data: any) {
        this.server.emit(event, data);
    }
    
    /**
     * 发送给指定socket
     * @param event 事件名称
     * @param socketId socketId
     * @param data 发送数据
     */
    to(event: string, socketId: string, data: any) {
        this.server.to(socketId).emit(event, data);
    }

}