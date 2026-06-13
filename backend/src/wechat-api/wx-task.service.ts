import { Injectable, Logger } from "@nestjs/common";
import { TaskRunService } from "src/task-management/dto/task-service.interface";
import { TaskDto } from "src/task-management/dto/task.dto";
import { WX_TASK_TYPE, WxTaskCommand } from "./dto/wx-task.dto";
import { IsWxTask } from "src/decorator/is-wx-task.decorator";
import { WxMPApiService } from "./wx-mp-api.service";
import { SystemConfigService } from "src/system-config/system-config.service";
import { RedisCacheService } from "src/redis-cache/redis-cache.service";
import { SystemLogService } from "src/system-log/system-log.service";
import { DC0014 } from "src/data-dictionary/dic-enum";

/**
 * 节流窗口 redis key：存在即视为「距上次同步过近」
 */
const WX_MP_SYNC_LAST_AT = 'WX_MP_SYNC_LAST_AT';
/**
 * 节流窗口时长：12 小时（秒）
 */
const WX_MP_SYNC_THROTTLE_SECONDS = 12 * 60 * 60;
/**
 * 日志模块名
 */
const LOG_MODULE = '微信公众号';

@Injectable()
export class WxTaskService implements TaskRunService {
    private readonly logger = new Logger(WxTaskService.name);
    /**
     * 自动（cron/启动）路径的合成请求上下文，供日志归属
     */
    private readonly req = { user: { userName: '系统-微信任务' } };
    constructor(
        private wxMPApiService: WxMPApiService,
        private systemConfigService: SystemConfigService,
        private redisCacheService: RedisCacheService,
        private systemLogService: SystemLogService,
    ) { }

    @IsWxTask()
    async run(task: TaskDto<WxTaskCommand>): Promise<void> {
        const { data } = task;
        switch (data.type) {
            case WX_TASK_TYPE.拉取微信公众号订阅用户:
                await this.syncMpUsers({ force: !!data.force, req: this.req });
                break;
        }
    }

    async runMonth(): Promise<void> {
        // 本次无月度同步需求
    }

    async runDay(): Promise<void> {
        // 每天 0 点（及启动后）拉取一次微信公众号用户；开关与节流由 syncMpUsers 兜底
        await this.syncMpUsers({ force: false, req: this.req });
    }

    /**
     * 公众号订阅用户同步。
     * - 非 force：校验「每日同步开关」与节流窗口，命中则记跳过日志并返回。
     * - force：跳过开关与节流，但仍受 getAllMpUserInfo 内部并发锁约束。
     * 全量拉取本身的并发保护在 WxMPApiService.getAllMpUserInfo 内（SET NX）。
     */
    private async syncMpUsers({ force, req }: { force: boolean; req: any }): Promise<void> {
        if (!force) {
            // 开关：值为 "1" 视为开启，未配置或其它值视为关闭
            const open = await this.systemConfigService.getValueByConfSelect(DC0014.每日同步开关);
            if (open !== '1') {
                await this.systemLogService.create(LOG_MODULE, '公众号用户同步开关未开启，跳过本次执行', req);
                return;
            }
            // 节流：窗口内不重复全量
            const recent = await this.redisCacheService.get(WX_MP_SYNC_LAST_AT);
            if (recent) {
                await this.systemLogService.create(LOG_MODULE, '距上次公众号用户同步过近，跳过本次执行', req);
                return;
            }
        }
        await this.systemLogService.create(LOG_MODULE, `开始公众号用户同步${force ? '（强制）' : ''}`, req);
        try {
            const res = await this.wxMPApiService.getAllMpUserInfo(req);
            if (res?.skipped) {
                await this.systemLogService.create(LOG_MODULE, '已有公众号用户同步在执行（锁占用），跳过本次', req);
                return;
            }
            // 成功后写节流窗口（force 也写）
            await this.redisCacheService.set(WX_MP_SYNC_LAST_AT, String(Date.now()), WX_MP_SYNC_THROTTLE_SECONDS);
            const { total = 0, newCount = 0, deletedCount = 0 } = res || {};
            await this.systemLogService.create(
                LOG_MODULE,
                `公众号用户同步成功：总数${total}，新增${newCount}，清理取关${deletedCount}`,
                req,
            );
        } catch (e) {
            // 自动(cron)与队列路径均吞掉异常，避免影响调度器/消费者
            await this.systemLogService.create(LOG_MODULE, `公众号用户同步失败：${e?.message || e}`, req);
        }
    }
}
