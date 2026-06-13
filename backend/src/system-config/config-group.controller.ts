import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { PowerGuard } from 'src/auth/guard/power.guard';
import { ResponseInfoDto } from 'src/common-dto/response-info.dto';
import { AuthTag } from 'src/decorator/auth-tag.decorator';
import { SystemLogService } from 'src/system-log/system-log.service';
import { ConfigGroupService } from './config-group.service';
import { ConfigGroup, ConfigGroupItem } from './dto/config-group.schema';

@ApiTags('配置分组管理')
@Controller('configGroup')
@UseGuards(JwtAuthGuard, PowerGuard)
export class ConfigGroupController {
    constructor(
        private configGroupService: ConfigGroupService,
        private systemLogService: SystemLogService,
    ) { }

    @Get('list')
    @AuthTag('getConfigGroupList')
    @ApiOperation({ description: 'getConfigGroupList:获取所有配置分组（含分组项）' })
    async list(@Req() req: any): Promise<ResponseInfoDto<any[]>> {
        const info = new ResponseInfoDto<any[]>(req);
        try {
            info.success('成功', await this.configGroupService.getAllGroups());
        } catch (e) {
            info.warring(e.toString());
        }
        return info;
    }

    @Post('create')
    @AuthTag('createConfigGroup')
    @ApiOperation({ description: 'createConfigGroup:创建配置分组' })
    async create(@Body() form: ConfigGroup, @Req() req: any): Promise<ResponseInfoDto<ConfigGroup>> {
        const rsp = new ResponseInfoDto<ConfigGroup>(req);
        try {
            rsp.success('创建成功', await this.configGroupService.createGroup(form));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组', `创建配置分组,${rsp.message}`, req);
        return rsp;
    }

    @Post('update/:uuid')
    @AuthTag('updateConfigGroup')
    @ApiOperation({ description: 'updateConfigGroup:更新配置分组' })
    async update(@Body() form: ConfigGroup, @Param('uuid') uuid: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('更新成功', await this.configGroupService.updateGroup(uuid, form));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组', `更新配置分组,${rsp.message},uuid:${uuid}`, req);
        return rsp;
    }

    @Delete('delete/:uuid')
    @AuthTag('deleteConfigGroup')
    @ApiOperation({ description: 'deleteConfigGroup:删除配置分组' })
    async delete(@Param('uuid') uuid: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('删除成功', await this.configGroupService.deleteGroup(uuid));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组', `删除配置分组,${rsp.message},uuid:${uuid}`, req);
        return rsp;
    }

    @Post('item/create')
    @AuthTag('createConfigGroupItem')
    @ApiOperation({ description: 'createConfigGroupItem:创建配置分组项' })
    async createItem(@Body() form: ConfigGroupItem, @Req() req: any): Promise<ResponseInfoDto<ConfigGroupItem>> {
        const rsp = new ResponseInfoDto<ConfigGroupItem>(req);
        try {
            rsp.success('创建成功', await this.configGroupService.createItem(form));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组项', `创建配置分组项,${rsp.message}`, req);
        return rsp;
    }

    @Post('item/update/:id')
    @AuthTag('updateConfigGroupItem')
    @ApiOperation({ description: 'updateConfigGroupItem:更新配置分组项' })
    async updateItem(@Body() form: ConfigGroupItem, @Param('id') id: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('更新成功', await this.configGroupService.updateItem(id, form));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组项', `更新配置分组项,${rsp.message},id:${id}`, req);
        return rsp;
    }

    @Delete('item/delete/:id')
    @AuthTag('deleteConfigGroupItem')
    @ApiOperation({ description: 'deleteConfigGroupItem:删除配置分组项' })
    async deleteItem(@Param('id') id: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('删除成功', await this.configGroupService.deleteItem(id));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组项', `删除配置分组项,${rsp.message},id:${id}`, req);
        return rsp;
    }

    @Post('saveValues/:uuid')
    @AuthTag('saveConfigGroupValues')
    @ApiOperation({ description: 'saveConfigGroupValues:批量保存指定分组下所有配置值' })
    async saveGroupValues(
        @Param('uuid') uuid: string,
        @Body() values: Record<string, string>,
        @Req() req: any
    ): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            await this.configGroupService.saveGroupValues(uuid, values, req);
            rsp.success('保存成功');
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组', `保存分组配置值,${rsp.message},uuid:${uuid}`, req);
        return rsp;
    }

    @Post('migrate')
    @AuthTag('migrateConfigGroup')
    @ApiOperation({ description: 'migrateConfigGroup:从SYSTEM_PAGE_CONFIG迁移数据到新集合（一次性）' })
    async migrate(@Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            const result = await this.configGroupService.migrateFromPageConfig();
            rsp.success(`迁移完成：${result.groups}个分组，${result.items}个分组项`, result);
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('配置分组', `数据迁移,${rsp.message}`, req);
        return rsp;
    }
}
