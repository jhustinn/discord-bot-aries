<?php

namespace App\Services\Discord;

use App\Models\DiscordCustomEvent;
use App\Services\DepartemenContext;
use Carbon\Carbon;
use Cron\CronExpression;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class ScheduledEventRunner
{
    public function __construct(
        private readonly DiscordHookDispatcher $dispatcher,
        private readonly DepartemenContext $departemenContext
    ) {}

    /**
     * Dispatch all due scheduled Custom Events with same-minute DB and atomic cache deduplication.
     *
     * @param  (callable(string, bool): void)|null  $logCallback
     */
    public function runDueEvents(?callable $logCallback = null): int
    {
        if (!Schema::hasTable('discord.discord_custom_events')) {
            return 0;
        }

        $fetchEvents = fn () => DiscordCustomEvent::withoutGlobalScope('departemen')
            ->where('trigger_mode', 'schedule')
            ->where('is_enabled', true)
            ->whereNotNull('schedule_cron')
            ->where('schedule_cron', '!=', '')
            ->get();

        try {
            $events = $fetchEvents();
        } catch (QueryException) {
            DB::reconnect();
            $events = $fetchEvents();
        }

        $dispatched = 0;

        foreach ($events as $event) {
            try {
                $tz = $event->schedule_timezone ?: 'Asia/Jakarta';
                try {
                    $now = Carbon::now($tz);
                } catch (\Throwable) {
                    $tz = 'Asia/Jakarta';
                    $now = Carbon::now($tz);
                }

                if (!CronExpression::isValidExpression($event->schedule_cron)) {
                    continue;
                }

                $cron = new CronExpression($event->schedule_cron);
                if (!$cron->isDue($now)) {
                    continue;
                }

                // Prevent double execution within the same minute (DB check)
                if ($event->last_triggered_at && $event->last_triggered_at->timezone($tz)->format('Y-m-d H:i') === $now->format('Y-m-d H:i')) {
                    continue;
                }

                // Cross-process atomic lock so bot daemon timer + system crontab never double-fire
                $lockKey = "scheduled_event_lock:{$event->discord_custom_events_id}:{$now->format('Y-m-d_H:i')}";
                if (!Cache::add($lockKey, true, 90)) {
                    continue;
                }

                $prevDepId = $this->departemenContext->currentId();
                try {
                    if ($event->global_departemen_id) {
                        $this->departemenContext->setCurrent($event->global_departemen_id);
                        BotConfigService::flushMemo();
                    }

                    $defaults = is_array($event->default_payload) ? $event->default_payload : [];
                    $context = array_merge([
                        'event_name' => $event->name,
                        'event_key' => $event->event_key,
                        'trigger_source' => 'schedule',
                        'username' => 'Scheduler',
                        'display_name' => $event->name,
                        'message' => $defaults['message'] ?? "Scheduled event '{$event->name}' executed.",
                        'timestamp' => $now->format('Y-m-d H:i:s T'),
                    ], $defaults);

                    $results = $this->dispatcher->dispatch(
                        $event->fullEventType(),
                        $context,
                        $event->global_departemen_id
                    );
                } finally {
                    $this->departemenContext->setCurrent($prevDepId);
                    BotConfigService::flushMemo();
                }

                $event->increment('trigger_count');
                $event->forceFill(['last_triggered_at' => now()])->save();
                $dispatched++;

                if ($logCallback) {
                    $logCallback("⏰ Dispatched scheduled event [{$event->event_key}] -> " . count($results) . ' hook(s)', false);
                }
            } catch (\Throwable $e) {
                Log::error("Failed scheduled event [{$event->event_key}]: {$e->getMessage()}", [
                    'event_id' => $event->discord_custom_events_id,
                    'exception' => $e,
                ]);
                if ($logCallback) {
                    $logCallback("Failed scheduled event [{$event->event_key}]: {$e->getMessage()}", true);
                }
            }
        }

        return $dispatched;
    }
}
