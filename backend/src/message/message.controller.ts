import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { PowerGuard } from 'src/auth/guard/power.guard';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import { ResponseInfoDto } from 'src/common-dto/response-info.dto';
import { AuthTag } from 'src/decorator/auth-tag.decorator';
import { MessageService } from './message.service';
import { MessagePageForm } from './dto/message-page-form.dto';
import { MemberMessage } from './dto/member-message.schema';

@ApiTags('会员消息')
@Controller('member-message')
export class MessageController {
    constructor(private messageService: MessageService) { }

    @Get('getPage')
    @AuthTag('getMemberMessagePage')
    @ApiOperation({ description: 'getMemberMessagePage:获取会员消息分页' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async getPage(@Query() pageForm: MessagePageForm, @Req() req: any): Promise<ResponseInfoDto<PageResponseDto<MemberMessage>>> {
        const info = new ResponseInfoDto<PageResponseDto<MemberMessage>>(req);
        try {
            info.success('成功', await this.messageService.getPage(pageForm));
        } catch (e) {
            info.warring(e.toString());
        }
        return info;
    }
}
