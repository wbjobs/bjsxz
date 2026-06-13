import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { PowerGuard } from 'src/auth/guard/power.guard';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import { ResponseInfoDto } from 'src/common-dto/response-info.dto';
import { AuthTag } from 'src/decorator/auth-tag.decorator';
import { SystemLogService } from 'src/system-log/system-log.service';
import { MemberMessageService } from './member-message.service';
import { MemberMessage } from './dto/member-message.schema';
import { SendMessageDto, MessagePageForm } from './dto/member-message.dto';
import { WsGateway } from 'src/web-socket/ws.gateway';

@ApiTags('消息管理')
@Controller('message')
export class MemberMessageController {
    constructor(
        private memberMessageService: MemberMessageService,
        private systemLogService: SystemLogService,
        private wsGateway: WsGateway,
    ) { }

    @Post('send')
    @AuthTag('sendMessage')
    @ApiOperation({ description: 'sendMessage:发送消息给指定用户（支持批量）' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async sendMessage(@Body() dto: SendMessageDto, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            if (!dto.userUUIDs || dto.userUUIDs.length === 0) {
                throw new Error('用户UUID列表不能为空');
            }
            if (!dto.content) {
                throw new Error('消息内容不能为空');
            }
            const result = await this.memberMessageService.createMessages(dto, req);

            // 实时推送给在线用户
            const payload = {
                title: dto.title,
                content: dto.content,
                type: dto.type || 'system',
                sentAt: new Date(),
            };
            for (const [, socketIds] of result.onlinePushMap) {
                for (const socketId of socketIds) {
                    this.wsGateway.to('message', socketId, payload);
                }
            }

            rsp.success(`发送成功：已送达${result.sent}人，离线存储${result.unsent}人`, result);
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('消息管理', `发送消息,${rsp.message},${JSON.stringify(dto)}`, req);
        return rsp;
    }

    @Get('getPage')
    @AuthTag('getMessagePage')
    @ApiOperation({ description: 'getMessagePage:获取消息分页列表' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async getPage(@Query() pageForm: MessagePageForm, @Req() req: any): Promise<ResponseInfoDto<PageResponseDto<MemberMessage>>> {
        const rsp = new ResponseInfoDto<PageResponseDto<MemberMessage>>(req);
        try {
            rsp.success('获取成功', await this.memberMessageService.getMessagePage(pageForm));
        } catch (e) {
            rsp.warring(e.toString());
        }
        return rsp;
    }

    @Get('getUnsentCount/:userUUID')
    @AuthTag('getMessageUnsentCount')
    @ApiOperation({ description: 'getMessageUnsentCount:获取用户未发送消息数' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async getUnsentCount(@Param('userUUID') userUUID: string, @Req() req: any): Promise<ResponseInfoDto<number>> {
        const rsp = new ResponseInfoDto<number>(req);
        try {
            rsp.success('获取成功', await this.memberMessageService.getUnsentCount(userUUID));
        } catch (e) {
            rsp.warring(e.toString());
        }
        return rsp;
    }

    @Delete('delete/:id')
    @AuthTag('deleteMessage')
    @ApiOperation({ description: 'deleteMessage:删除消息' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async delete(@Param('id') id: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('删除成功', await this.memberMessageService.deleteMessage(id));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('消息管理', `删除消息,${rsp.message},id:${id}`, req);
        return rsp;
    }
}
