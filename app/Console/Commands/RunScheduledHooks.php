<?php

namespace App\Console\Commands;

use App\Models\DiscordCustomEvent;
use App\Services\Discord\DiscordHookDispatcher;
use Carbon\Carbon;
use Cron\CronExpression;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

class RunScheduledHooks extends Command
{
    protected $signature = 'hooks:run-scheduled';
    protected $description = 'Dispatch due scheduled Custom Events to matching Discord Event Hooks';

    public function handle(DiscordHookDispatcher $dispatcher): int
    {
        if (!Schema::hasTable('discord.discord_custom_events')) {
            return self::SUCCESS;
        }

        $events = DiscordCustomEvent::withoutGlobalScope('departemen')
            ->where('trigger_mode', 'schedule')
            ->where('is_enabled', true)
            ->whereNotNull('schedule_cron')
            ->where('schedule_cron', '!=', '')
            ->get();

        $dispatched = 0;

        foreach ($events as $event) {
            try {
                $tz = $event->schedule_timezone ?: 'Asia/Jakarta';
                $now = Carbon::now($tz);

                if (!CronExpression::isValidExpression($event->schedule_cron)) {
                    continue;
                }

                $cron = new CronExpression($event->schedule_cron);
                if (!$cron->isDue($now)) {
                    continue;
                }

                // Prevent double execution within the same minute
                if ($event->last_triggered_at && $event->last_triggered_at->timezone($tz)->format('Y-m-d H:i') === $now->format('Y-m-d H:i')) {
                    continue;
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

                $results = $dispatcher->dispatch(
                    $event->fullEventType(),
                    $context,
                    $event->global_departemen_id
                );

                $event->increment('trigger_count');
                $event->forceFill(['last_triggered_at' => now()])->save();
                $dispatched++;

                $this->info("⏰ Dispatched scheduled event [{$event->event_key}] -> " . count($results) . ' hook(s)');
            } catch (\Throwable $e) {
                $this->error("Failed scheduled event [{$event->event_key}]: {$e->getMessage()}");
            }
        }

        return self::SUCCESS;
    }
}
