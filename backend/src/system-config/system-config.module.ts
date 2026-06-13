import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SystemLogModule } from 'src/system-log/system-log.module';
import { SystemConfigController } from './system-config.controller';
import { SystemConfigService } from './system-config.service';
import { SystemConfig, SystemConfigSchema } from './dto/system-config.schema';
import { ConfigGroup, ConfigGroupSchema } from './dto/config-group.schema';
import { ConfigGroupItem, ConfigGroupItemSchema } from './dto/config-group-item.schema';

/**
 * 自定义配置（参数配置页面）数据结构：
 * - ConfigGroup        分组：_id(UUID)、名称、说明、排序、链接
 * - ConfigGroupItem    分组项：groupId 关联分组、confSelect(dicCode 唯一) 及渲染元数据
 * - SystemConfig       配置值：confSelect -> confValue（短信/支付/公众号等按此读取，保持不变）
 */
@Module({
    imports: [MongooseModule.forFeature([
        { name: SystemConfig.name, schema: SystemConfigSchema },
        { name: ConfigGroup.name, schema: ConfigGroupSchema },
        { name: ConfigGroupItem.name, schema: ConfigGroupItemSchema },
    ]), SystemLogModule],
    providers: [SystemConfigService],
    exports: [SystemConfigService],
    controllers: [SystemConfigController]
})
export class SystemConfigModule { }
