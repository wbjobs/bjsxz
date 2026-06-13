import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { PowerGuard } from 'src/auth/guard/power.guard';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import { ResponseInfoDto } from 'src/common-dto/response-info.dto';
import { AuthTag } from 'src/decorator/auth-tag.decorator';
import { SystemLogService } from 'src/system-log/system-log.service';
import { FileUploadService } from './file-upload.service';
import { FileUpload } from './dto/file-upload.schema';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { PageRequestDto } from 'src/common-dto/page-request.dto';
import { RedisCacheService } from 'src/redis-cache/redis-cache.service';
import { getPreviewCategory } from './dto/file-type.dto';
import { UUID } from 'src/utils/random-tools';
import { createReadStream, statSync, existsSync } from 'fs';

@ApiTags('文件管理')
@Controller('file')
export class FileUploadController {
    constructor(
        private fileUploadService: FileUploadService,
        private redisCacheService: RedisCacheService,
        private systemLogService: SystemLogService
    ) { };

    @Post('upload')
    @ApiOperation({ summary: 'uploadFile', description: '文件上传公开文件，无需登录' })
    @UseInterceptors(FileInterceptor('file'))
    async upload(@UploadedFile() file: any, @Req() req: any): Promise<any> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            const fileInfo: FileUpload = await this.fileUploadService.create(file);
            rsp.success('上传成功', fileInfo);
            this.systemLogService.create('文件管理', `上传公开文件成功,${JSON.stringify(fileInfo)}`, req);
        } catch (e) {
            rsp.warring(e.toString());
            this.systemLogService.create('文件管理', `上传公开文件失败,${e.toString()}`, req);
        }
        return rsp;
    }

    @Post('uploadPrivate')
    @AuthTag('uploadPrivate')
    @ApiOperation({ summary: 'uploadFile', description: 'uploadPrivate:上传私有文件，仅登录后可以查看' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    @UseInterceptors(FileInterceptor('file'))
    @HttpCode(200)
    async uploadPrivate(@UploadedFile() file, @Req() req: any): Promise<any> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            const fileInfo = await this.fileUploadService.create(file, true);
            rsp.success('上传成功', fileInfo);
            this.systemLogService.create('文件管理', `上传私有文件成功,${JSON.stringify(fileInfo)}`, req);
        } catch (e) {
            rsp.warring(e.toString());
            this.systemLogService.create('文件管理', `上传私有文件失败,${JSON.stringify(e.toString())}`, req);
        }
        return rsp;
    }

    @Get('private/:fileUUID')
    @AuthTag('getPrivateFile')
    @ApiOperation({ description: 'getPrivateFile:获取私有文件，需要登录以后才能使用' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async getPrivateFile(@Param('fileUUID') fileUUID: string, @Res() res: Response): Promise<any> {
        const { readStream, file } = await this.fileUploadService.getFileByUUID(fileUUID);
        res.contentType(
            file.contentType,
        );
        res.attachment(
            `${fileUUID}_${file.fileName}`,
        );
        readStream.pipe(res);
    }

    @Get('privateTemp/:viewUUID')
    @ApiOperation({ description: '获取临时开放私有文件,按类型内联预览,视频支持Range' })
    async getPrivateFileTemp(@Param('viewUUID') viewUUID: string, @Res() res: Response, @Req() req: any): Promise<any> {
        const fileUUID = await this.redisCacheService.get(viewUUID);
        if (!fileUUID) {
            res.json(new ResponseInfoDto(req).error('链接已过期'));
            res.send();
            return;
        }
        const { file } = await this.fileUploadService.getFileByUUID(fileUUID, true);
        if (!file || !existsSync(file.path)) {
            res.json(new ResponseInfoDto(req).error('找不到对应文件'));
            res.send();
            return;
        }
        const fileType = file.path.split('.').pop()?.toLowerCase();
        const category = getPreviewCategory(fileType);
        const dispositionName = encodeURIComponent(`${fileUUID}_${file.fileName}`);
        res.contentType(file.contentType);
        if (category === 'video') {
            const size = statSync(file.path).size;
            const range = req.headers['range'];
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Content-Disposition', `inline; filename=${dispositionName}`);
            if (range) {
                const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
                const start = parseInt(startStr, 10) || 0;
                const end = endStr ? parseInt(endStr, 10) : size - 1;
                const safeEnd = Math.min(end, size - 1);
                const chunkSize = safeEnd - start + 1;
                res.status(206);
                res.setHeader('Content-Range', `bytes ${start}-${safeEnd}/${size}`);
                res.setHeader('Content-Length', chunkSize);
                createReadStream(file.path, { start, end: safeEnd }).pipe(res);
            } else {
                res.setHeader('Content-Length', size);
                createReadStream(file.path).pipe(res);
            }
            return;
        }
        // image / pdf / office 内联预览；其余兜底为附件下载
        const disposition = category === 'download' ? 'attachment' : 'inline';
        res.setHeader('Content-Disposition', `${disposition}; filename=${dispositionName}`);
        createReadStream(file.path).pipe(res);
    }
    @Get('downPrivateTemp/:fileUUID')
    @AuthTag('downPrivateTemp')
    @ApiOperation({ description: 'downPrivateTemp:获取私有文件临时预览信息,可预览类型(图片/pdf/视频/office)生成viewUUID,30分钟过期;其余返回previewable:false由前端走下载' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async downPrivateTemp(@Param("fileUUID") fileUUID: string, @Res() res: Response, @Req() req: any): Promise<any> {
        const { file } = await this.fileUploadService.getFileByUUID(fileUUID, true);
        if (!file) {
            res.json(new ResponseInfoDto(req).error('找不到对应文件'));
            res.send();
            return;
        }
        const fileType = file.path.split('.').pop()?.toLowerCase();
        const category = getPreviewCategory(fileType);
        const baseInfo = { category, fileType, contentType: file.contentType, fileName: file.fileName };
        if (category === 'download') {
            res.json(new ResponseInfoDto(req).success('成功', { ...baseInfo, previewable: false }));
            res.send();
            return;
        }
        const viewUUID = UUID();
        await this.redisCacheService.set(viewUUID, file.UUID, 30 * 60);
        res.json(new ResponseInfoDto(req).success('成功', { ...baseInfo, previewable: true, viewUUID, file }));
        res.send();
    }
    @Get('downPrivate/:fileUUID')
    @AuthTag('downPrivate')
    @ApiOperation({ description: 'downPrivate:下载私有文件' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async downPrivate(@Param("fileUUID") fileUUID: string, @Res() res: Response): Promise<any> {
        const { readStream, file } = await this.fileUploadService.getFileByUUID(fileUUID);
        res.contentType(
            file.contentType,
        );
        res.attachment(
            `${file._id}_${file.fileName}`,
        );
        // btoa弃用，编码：Buffer.from(str, 'utf8').toString('base64'); 解码：Buffer.from(base64, 'base64').toString('utf8')
        res.setHeader('file-Name', Buffer.from(encodeURI(`${file._id}${file.fileName}`), 'utf8').toString('base64'));
        readStream.pipe(res);
    }

    @Delete('delete/:id')
    @AuthTag('deleteFile')
    @ApiOperation({ description: 'deleteFile:删除文件' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async delete(@Param("id") id: string, @Req() req: any): Promise<ResponseInfoDto<any>> {
        const rsp = new ResponseInfoDto<any>(req);
        try {
            rsp.success('删除成功', await this.fileUploadService.delete(id));
        } catch (e) {
            rsp.warring(e.toString());
        }
        this.systemLogService.create('文件管理', `删除文件,${rsp.message},${id}`, req);
        return rsp;
    }
    @Get("getPage")
    @AuthTag('getFileManagementPage')
    @ApiOperation({ description: 'getFileManagementPage:获取文件管理分页' })
    @UseGuards(JwtAuthGuard, PowerGuard)
    async getPage(@Query() pageForm: PageRequestDto, @Req() req: any): Promise<ResponseInfoDto<PageResponseDto<FileUpload>>> {
        const info = new ResponseInfoDto<PageResponseDto<FileUpload>>(req);
        try {
            info.success(`成功`, await this.fileUploadService.getPage(pageForm));
        } catch (e) {
            info.warring(e.toString());
        }
        return info;
    }
}
