import { Module } from '@nestjs/common';
import { RunTaskService } from './run-task.service';
import { CronTaskService } from './cron-task.service';
import { ScheduleModule } from '@nestjs/schedule';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { EnvConfig } from 'src/utils/env-config';
import { CreateTaskService } from './create-task.service';
import { MemberManagementModule } from 'src/member-management/member-management.module';
import { MemberTaskService } from 'src/member-management/member-task.service';
import { MemberMessageModule } from 'src/message-management/member-message.module';
import { WSModule } from 'src/web-socket/ws.module';
import { WeChatApiModule } from 'src/wechat-api/wechat-api.module';
import { RedisCacheModule } from 'src/redis-cache/redis-cache.module';
const envConfig = new EnvConfig();
@Module({
    imports: [
        ScheduleModule.forRoot(),
        RabbitMQModule.forRootAsync(RabbitMQModule, {
            useFactory: () => {
                return {
                    uri: envConfig.RABBIT_URL,
                    enableControllerDiscovery: true,
                }
            },
        }),
        MemberManagementModule,
        MemberMessageModule,
        WSModule,
        WeChatApiModule,
        RedisCacheModule
    ],
    providers: [CronTaskService, CreateTaskService, RunTaskService, MemberTaskService],
    exports: [CronTaskService, RunTaskService],
    controllers: []
})
export class TaskRunModule { }
