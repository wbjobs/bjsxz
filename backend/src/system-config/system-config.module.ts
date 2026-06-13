import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SystemLogModule } from 'src/system-log/system-log.module';
import { SystemConfigController } from './system-config.controller';
import { SystemConfigService } from './system-config.service';
import { SystemConfig, SystemConfigSchema } from './dto/system-config.schema';
import { ConfigGroup, ConfigGroupSchema, ConfigGroupItem, ConfigGroupItemSchema } from './dto/config-group.schema';
import { ConfigGroupService } from './config-group.service';
import { ConfigGroupController } from './config-group.controller';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: SystemConfig.name, schema: SystemConfigSchema },
            { name: ConfigGroup.name, schema: ConfigGroupSchema },
            { name: ConfigGroupItem.name, schema: ConfigGroupItemSchema },
        ]),
        SystemLogModule
    ],
    providers: [SystemConfigService, ConfigGroupService],
    exports: [SystemConfigService, ConfigGroupService],
    controllers: [SystemConfigController, ConfigGroupController]
})
export class SystemConfigModule { }
