import { ApiProperty } from "@nestjs/swagger";

export class SendMessageDto {
    @ApiProperty({ description: '目标用户UUID列表' })
    userUUIDs: string[];

    @ApiProperty({ description: '消息标题' })
    title: string;

    @ApiProperty({ description: '消息内容' })
    content: string;

    @ApiProperty({ description: '消息类型: system=系统通知, order=订单通知, activity=活动通知' })
    type?: string;
}

export class MessagePageForm {
    @ApiProperty({ description: '页码' })
    pageIndex: number = 1;

    @ApiProperty({ description: '每页条数' })
    pageSize: number = 10;

    @ApiProperty({ description: '用户UUID(筛选)', required: false })
    userUUID?: string;

    @ApiProperty({ description: '消息状态: 0=未发送, 1=已发送', required: false })
    status?: number;
}
