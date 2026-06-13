import { ApiProperty } from "@nestjs/swagger";
import { PageRequestDto } from "src/common-dto/page-request.dto";

export class TaskLogPageDto extends PageRequestDto {

    @ApiProperty({
        description: '任务类型',
        type: String,
        required: false,
    })
    taskType: String;

    @ApiProperty({
        description: '任务状态',
        type: String,
        required: false,
    })
    taskStatus: String;

    @ApiProperty({
        description: '查询起始时间',
        required: false,
    })
    startTime: Date;

    @ApiProperty({
        description: '查询结束时间',
        required: false,
    })
    endTime: Date;
}
