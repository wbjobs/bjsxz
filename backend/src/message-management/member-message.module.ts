import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MemberMessage, MemberMessageSchema } from './dto/member-message.schema';
import { MemberMessageService } from './member-message.service';
import { MemberMessageController } from './member-message.controller';
import { MemberManagementModule } from 'src/member-management/member-management.module';
import { WSModule } from 'src/web-socket/ws.module';
import { SystemLogModule } from 'src/system-log/system-log.module';

@Module({
    imports: [
        MongooseModule.forFeature([{ name: MemberMessage.name, schema: MemberMessageSchema }]),
        MemberManagementModule,
        WSModule,
        SystemLogModule,
    ],
    providers: [MemberMessageService],
    exports: [MemberMessageService],
    controllers: [MemberMessageController],
})
export class MemberMessageModule { }
