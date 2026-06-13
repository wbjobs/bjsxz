import { ApiProperty } from "@nestjs/swagger";
import { CLIENT_TYPE } from "src/common-dto/client-type.enum";

/** 后台按用户推送消息的入参 */
export class PushMessageForm {
    @ApiProperty({ description: '单个接收会员UUID（与 memberUUIDs 二选一）', required: false })
    memberUUID?: string;

    @ApiProperty({ description: '多个接收会员UUID（与 memberUUID 二选一）', required: false, type: [String] })
    memberUUIDs?: string[];

    @ApiProperty({ description: '目标端，缺省推送到全部端', required: false, isArray: true, enum: CLIENT_TYPE })
    clients?: CLIENT_TYPE[];

    @ApiProperty({ description: '消息标题', required: false })
    title?: string;

    @ApiProperty({ description: '消息内容（任意结构）' })
    content: any;

    @ApiProperty({ description: '消息类型，默认 system', required: false })
    type?: string;
}
