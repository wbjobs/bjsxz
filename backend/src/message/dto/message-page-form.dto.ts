import { ApiProperty } from "@nestjs/swagger";
import { CLIENT_TYPE } from "src/common-dto/client-type.enum";
import { PageRequestDto } from "src/common-dto/page-request.dto";
import { MESSAGE_STATUS } from "./member-message.schema";

export class MessagePageForm extends PageRequestDto {
    @ApiProperty({ description: '按接收会员UUID筛选', required: false })
    memberUUID?: string;

    @ApiProperty({ description: '按端筛选：miniProgram/admin', required: false })
    client?: CLIENT_TYPE;

    @ApiProperty({ description: '按状态筛选：0未发送，1已发送', required: false })
    status?: MESSAGE_STATUS;
}
