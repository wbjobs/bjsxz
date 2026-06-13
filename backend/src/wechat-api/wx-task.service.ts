import { Injectable, Logger } from "@nestjs/common";
import { TaskRunService } from "src/task-management/dto/task-service.interface";
import { TaskDto } from "src/task-management/dto/task.dto";
import { WX_TASK_TYPE, WxTaskCommand, WxTaskDto } from "./dto/wx-task.dto";
import { IsWxTask } from "src/decorator/is-wx-task.decorator";
import { WxMPApiService } from "./wx-mp-api.service";
import { SystemConfigService } from "src/system-config/system-config.service";
import { RedisCacheService } from "src/redis-cache/redis-cache.service";
import { TaskLogService } from "src/task-management/task-log.service";
import { DC0014 } from "src/data-dictionary/dic-enum";

const WX_SYNC_LOCK = 'WX_SYNC_LOCK';
const WX_SYNC_LAST_TIME = 'WX_SYNC_LAST_TIME';
const SYNC_LOCK_TTL = 600;                    // 10 分钟（秒）
const SYNC_COOLDOWN = 12 * 60 * 60 * 1000;   // 12 小时（毫秒，用于比较）
const SYNC_LAST_TTL = 86400;                  // 24 小时（秒）

const TASK_TYPE = 'wx_mp_user_sync';
const TASK_TYPE_TEXT = '微信公众号用户同步';

/**
 * 任务防抖
 */
const antiShake: TaskDto<WxTaskCommand>[] = [];

@Injectable()
export class WxTaskService implements TaskRunService {
    private readonly logger = new Logger(WxTaskService.name);
    private readonly req = { userName: '系统-微信任务' }

    constructor(
        private wxMPApiService: WxMPApiService,
        private systemConfigService: SystemConfigService,
        private redisCacheService: RedisCacheService,
        private taskLogService: TaskLogService,
    ) { }

    @IsWxTask()
    async run(task: TaskDto<WxTaskCommand>): Promise<void> {
        antiShake.push(task);
        const runTask = async () => {
            if (antiShake.length > 0) {
                const { data } = antiShake.pop();
                const start = new Date();
                switch (data.type) {
                    case WX_TASK_TYPE.拉取微信公众号订阅用户:
                        await this.doSync(data.trigger || 'manual', data.force || false);
                        break;
                }
                this.logger.log(`耗时：${((new Date().getTime() - start.getTime()) / 1000).toFixed(2)}s`)
                await runTask();
            }
        }
        await runTask();
    }

    async runMonth(): Promise<void> { }

    /**
     * 每天0点由 CronTaskService 调用
     */
    async runDay(): Promise<void> {
        // 1. 检查配置开关
        const syncSwitch = await this.systemConfigService.getValueByConfSelect(DC0014.是否启用自动同步);
        if (syncSwitch !== '1') {
            await this.taskLogService.skip(TASK_TYPE, TASK_TYPE_TEXT, 'cron', '自动同步已关闭');
            this.logger.log('自动同步已关闭，跳过本次 cron 执行');
            return;
        }

        // 2. 检查冷却时间
        const lastTimeStr = await this.redisCacheService.get(WX_SYNC_LAST_TIME);
        if (lastTimeStr) {
            const lastTime = Number(lastTimeStr);
            const elapsed = Date.now() - lastTime;
            if (elapsed < SYNC_COOLDOWN) {
                const remainMin = Math.ceil((SYNC_COOLDOWN - elapsed) / 60000);
                await this.taskLogService.skip(TASK_TYPE, TASK_TYPE_TEXT, 'cron', `距上次同步不足12h，剩余冷却${remainMin}分钟`);
                this.logger.log(`距上次同步不足12h，跳过，剩余冷却${remainMin}分钟`);
                return;
            }
        }

        // 3. 执行同步
        await this.doSync('cron', false);
    }

    /**
     * 手动强制同步入口（供 Controller 调用）
     * 忽略开关和冷却，仅受防并发锁保护
     */
    async forceSync(req: any): Promise<any> {
        return await this.doSync('manual_force', true);
    }

    /**
     * 核心同步方法
     */
    private async doSync(trigger: string, force: boolean): Promise<any> {
        // 获取防并发锁
        const locked = await this.redisCacheService.get(WX_SYNC_LOCK);
        if (locked) {
            this.logger.warn('同步任务正在执行中，跳过本次请求');
            throw new Error('同步任务正在执行中，请稍后再试');
        }

        await this.redisCacheService.set(WX_SYNC_LOCK, '1', SYNC_LOCK_TTL);
        const logId = await this.taskLogService.start(TASK_TYPE, TASK_TYPE_TEXT, trigger, this.req.userName);

        try {
            const result = await this.wxMPApiService.getAllMpUserInfo(this.req);

            // 记录同步完成时间
            await this.redisCacheService.set(WX_SYNC_LAST_TIME, String(Date.now()), SYNC_LAST_TTL);

            // 更新任务日志
            await this.taskLogService.finish(logId, result);

            return result;
        } catch (e) {
            const errMsg = e?.message || e?.toString() || '未知错误';
            await this.taskLogService.fail(logId, errMsg);
            throw e;
        } finally {
            // 释放锁（无论成功失败）
            try {
                await this.redisCacheService.del(WX_SYNC_LOCK);
            } catch (e) {
                this.logger.warn('释放同步锁失败', e);
            }
        }
    }
}
