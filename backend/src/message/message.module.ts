import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MemberMessage, MemberMessageSchema } from './dto/member-message.schema';
import { MessageService } from './message.service';
import { MessageController } from './message.controller';

@Module({
    imports: [
        MongooseModule.forFeature([{ name: MemberMessage.name, schema: MemberMessageSchema }]),
    ],
    providers: [MessageService],
    exports: [MessageService],
    controllers: [MessageController],
})
export class MessageModule { }
