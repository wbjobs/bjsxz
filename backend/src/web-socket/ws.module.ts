import { Module } from '@nestjs/common';
import { WsGateway } from './ws.gateway';
import { MemberManagementModule } from 'src/member-management/member-management.module';
import { TaskManagementModule } from 'src/task-management/task-management.module';
import { MessageModule } from 'src/message/message.module';
import { SystemLogModule } from 'src/system-log/system-log.module';
import { PushService } from './push.service';
import { MessagePushController } from './message-push.controller';

@Module({
    imports: [
        MemberManagementModule,
        TaskManagementModule,
        MessageModule,
        SystemLogModule,
    ],
    providers: [WsGateway, PushService],
    controllers: [MessagePushController],
    exports: [WsGateway],
})
export class WSModule { }
