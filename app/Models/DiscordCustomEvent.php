<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class DiscordCustomEvent extends Model
{
    use HasUuids, BelongsToDepartemen;

    protected $table = 'discord.discord_custom_events';
    protected $primaryKey = 'discord_custom_events_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_custom_events_id',
        'global_departemen_id',
        'event_key',
        'name',
        'description',
        'icon',
        'trigger_mode',
        'webhook_token',
        'schedule_cron',
        'schedule_timezone',
        'default_payload',
        'is_enabled',
        'trigger_count',
        'last_triggered_at',
    ];

    protected $casts = [
        'default_payload' => 'array',
        'is_enabled' => 'boolean',
        'trigger_count' => 'integer',
        'last_triggered_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $event) {
            if (empty($event->webhook_token)) {
                $event->webhook_token = 'evt_' . Str::random(40);
            }
            if (empty($event->event_key)) {
                $event->event_key = Str::slug($event->name, '_');
            }
        });
    }

    public function fullEventType(): string
    {
        return 'custom:' . $this->event_key;
    }

    public function triggerUrl(): string
    {
        return url('/webhooks/events/' . $this->webhook_token);
    }

    public function toCatalogEntry(): array
    {
        $modeLabelId = match ($this->trigger_mode) {
            'schedule' => "Jadwal otomatis ({$this->schedule_cron})",
            'manual' => 'Trigger manual dari dashboard',
            default => 'Incoming Webhook URL / Trigger manual',
        };
        $modeLabelEn = match ($this->trigger_mode) {
            'schedule' => "Scheduled cron ({$this->schedule_cron})",
            'manual' => 'Manual dashboard trigger',
            default => 'Incoming Webhook URL / Manual trigger',
        };

        return [
            'icon' => $this->icon ?: '⚡',
            'label_id' => $this->name,
            'label_en' => $this->name,
            'desc_id' => $this->description ?: $modeLabelId,
            'desc_en' => $this->description ?: $modeLabelEn,
            'is_custom' => true,
            'trigger_mode' => $this->trigger_mode,
            'custom_event_id' => $this->discord_custom_events_id,
        ];
    }
}
