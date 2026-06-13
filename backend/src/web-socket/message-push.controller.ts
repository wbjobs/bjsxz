import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { PowerGuard } from 'src/auth/guard/power.guard';
import { ResponseInfoDto } from 'src/common-dto/response-info.dto';
import { AuthTag } from 'src/decorator/auth-tag.decorator';
import { SystemLogService } from 'src/system-log/system-log.service';
import { PushMessageForm } from './dto/push-message.form';
import { PushResult, PushService } from './push.service';

@ApiTags('会员消息')
@Controller('member-message')
export class MessagePushController {
    constructor(
        private pushService: PushService,
        private systemLogService: SystemLogService,
    ) { }

    @Post('push')
    @AuthTag('pushMemberMessage')
    @ApiOperation({ description: 'pushMemberMessage:后台按用户推送消息（可指定端，缺省全部端）' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async push(@Body() form: PushMessageForm, @Req() req: any): Promise<ResponseInfoDto<PushResult>> {
        const info = new ResponseInfoDto<PushResult>(req);
        try {
            const memberUUIDs = form.memberUUIDs?.length
                ? form.memberUUIDs
                : (form.memberUUID ? [form.memberUUID] : []);
            if (!memberUUIDs.length) {
                throw new Error('memberUUID 或 memberUUIDs 不能为空');
            }
            if (form.content === undefined || form.content === null || form.content === '') {
                throw new Error('content 不能为空');
            }
            const result = await this.pushService.pushToUsers(
                memberUUIDs,
                form.clients,
                { title: form.title, content: form.content, type: form.type },
                req,
            );
            info.success('推送完成', result);
        } catch (e) {
            info.warring(e.toString());
        }
        this.systemLogService.create(
            '会员消息',
            `后台推送消息,${info.message},${JSON.stringify({ memberUUID: form.memberUUID, memberUUIDs: form.memberUUIDs, clients: form.clients, title: form.title })}`,
            req,
        );
        return info;
    }
}
