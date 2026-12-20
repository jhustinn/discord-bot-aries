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
    /** @var array<string, bool> */
    private array $firedKeys = [];
    private static bool $tableReady = false;

    public function __construct(
        private readonly DiscordHookDispatcher $dispatcher,
        private readonly DepartemenContext $departemenContext
    ) {}

    /**
     * Dispatch all due scheduled Custom Events with same-minute in-memory and atomic cache deduplication.
     *
     * @param  (callable(string, bool): void)|null  $logCallback
     */
    public function runDueEvents(?callable $logCallback = null, string $source = 'cli'): int
    {
        return $this->runDueEventsDetailed($source, $logCallback)['dispatched'];
    }

    /**
     * Dispatch due scheduled Custom Events and return diagnostic execution details.
     *
     * @param  (callable(string, bool): void)|null  $logCallback
     * @return array{dispatched:int,checked:int,hooks_triggered:int,hooks_succeeded:int,server_time_wib:string,details:array<int,array<string,mixed>>}
     */
    public function runDueEventsDetailed(string $source = 'cli', ?callable $logCallback = null): array
    {
        if (!self::$tableReady) {
            try {
                self::$tableReady = Schema::hasTable('discord.discord_custom_events');
            } catch (QueryException) {
                DB::reconnect();
                self::$tableReady = Schema::hasTable('discord.discord_custom_events');
            }
            if (!self::$tableReady) {
                return [
                    'dispatched' => 0,
                    'checked' => 0,
                    'hooks_triggered' => 0,
                    'hooks_succeeded' => 0,
                    'server_time_wib' => Carbon::now('Asia/Jakarta')->format('H:i:s'),
                    'details' => [],
                ];
            }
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
        $hooksTriggered = 0;
        $hooksSucceeded = 0;
        $lastError = null;
        $details = [];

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

                // Prevent double execution within the same minute without blocking on manual dashboard triggers
                $lockKey = "scheduled_event_lock:{$event->discord_custom_events_id}:{$now->format('Y-m-d_H:i')}";
                if (isset($this->firedKeys[$lockKey])) {
                    continue;
                }

                $acquiredCacheLock = true;
                try {
                    $acquiredCacheLock = Cache::add($lockKey, true, 120);
                } catch (\Throwable) {
                    try {
                        DB::reconnect();
                        $acquiredCacheLock = Cache::add($lockKey, true, 120);
                    } catch (\Throwable) {
                        // Fall back to in-memory lock if cache store is transiently unavailable
                        $acquiredCacheLock = true;
                    }
                }

                if (!$acquiredCacheLock) {
                    $this->rememberFiredKey($lockKey);
                    continue;
                }

                $this->rememberFiredKey($lockKey);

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

                DiscordCustomEvent::withoutGlobalScope('departemen')
                    ->where('discord_custom_events_id', $event->discord_custom_events_id)
                    ->update([
                        'trigger_count' => DB::raw('trigger_count + 1'),
                        'last_triggered_at' => now(),
                    ]);

                $eventHookCount = count($results);
                $eventOkCount = collect($results)->where('ok', true)->count();
                $failedResult = collect($results)->firstWhere('ok', false);
                if (is_array($failedResult) && !empty($failedResult['summary'])) {
                    $lastError = (string) $failedResult['summary'];
                }

                $hooksTriggered += $eventHookCount;
                $hooksSucceeded += $eventOkCount;
                $dispatched++;

                $details[] = [
                    'event_key' => $event->event_key,
                    'event_name' => $event->name,
                    'hooks_triggered' => $eventHookCount,
                    'hooks_succeeded' => $eventOkCount,
                    'error' => is_array($failedResult) ? ($failedResult['summary'] ?? null) : null,
                ];

                if ($logCallback) {
                    $logCallback("⏰ Dispatched scheduled event [{$event->event_key}] -> {$eventOkCount}/{$eventHookCount} hook(s) OK", false);
                }
            } catch (\Throwable $e) {
                $lastError = $e->getMessage();
                Log::error("Failed scheduled event [{$event->event_key}]: {$e->getMessage()}", [
                    'event_id' => $event->discord_custom_events_id,
                    'exception' => $e,
                ]);
                if ($logCallback) {
                    $logCallback("Failed scheduled event [{$event->event_key}]: {$e->getMessage()}", true);
                }
            }
        }

        try {
            Cache::put('discord_scheduler_status', [
                'last_tick_at' => now()->toIso8601String(),
                'last_tick_ts' => time(),
                'source' => $source,
                'server_time_wib' => Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s'),
                'server_time_utc' => Carbon::now('UTC')->format('Y-m-d H:i:s'),
                'checked_events' => $events->count(),
                'dispatched_count' => $dispatched,
                'last_error' => $lastError,
            ], 180);
        } catch (\Throwable) {
            // Telemetry cache failure must never interrupt scheduled event dispatching
        }

        return [
            'dispatched' => $dispatched,
            'checked' => $events->count(),
            'hooks_triggered' => $hooksTriggered,
            'hooks_succeeded' => $hooksSucceeded,
            'server_time_wib' => Carbon::now('Asia/Jakarta')->format('H:i:s'),
            'details' => $details,
        ];
    }

    /**
     * Compute next run metadata for a scheduled Custom Event.
     *
     * @return array{is_valid_cron:bool,next_run_local:?string,next_run_iso:?string,tz_short:string}
     */
    public function nextRunInfo(DiscordCustomEvent $event): array
    {
        $tz = $event->schedule_timezone ?: 'Asia/Jakarta';
        $tzShort = match ($tz) {
            'Asia/Jakarta' => 'WIB',
            'Asia/Makassar' => 'WITA',
            'Asia/Jayapura' => 'WIT',
            default => 'UTC',
        };

        if ($event->trigger_mode !== 'schedule' || empty($event->schedule_cron) || !CronExpression::isValidExpression($event->schedule_cron)) {
            return [
                'is_valid_cron' => false,
                'next_run_local' => null,
                'next_run_iso' => null,
                'tz_short' => $tzShort,
            ];
        }

        try {
            $now = Carbon::now($tz);
        } catch (\Throwable) {
            $tz = 'Asia/Jakarta';
            $tzShort = 'WIB';
            $now = Carbon::now($tz);
        }

        try {
            $next = Carbon::instance(
                (new CronExpression($event->schedule_cron))->getNextRunDate($now, 0, false, $tz)
            )->timezone($tz);

            return [
                'is_valid_cron' => true,
                'next_run_local' => $next->format('d M H:i') . ' ' . $tzShort,
                'next_run_iso' => $next->toIso8601String(),
                'tz_short' => $tzShort,
            ];
        } catch (\Throwable) {
            return [
                'is_valid_cron' => false,
                'next_run_local' => null,
                'next_run_iso' => null,
                'tz_short' => $tzShort,
            ];
        }
    }

    private function rememberFiredKey(string $lockKey): void
    {
        $this->firedKeys[$lockKey] = true;
        if (count($this->firedKeys) > 200) {
            $this->firedKeys = array_slice($this->firedKeys, -100, null, true);
        }
    }
}
