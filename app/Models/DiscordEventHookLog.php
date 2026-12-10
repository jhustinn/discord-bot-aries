<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class DiscordEventHookLog extends Model
{
    use HasUuids, BelongsToDepartemen;

    public const UPDATED_AT = null;

    protected $table = 'discord.discord_event_hook_logs';
    protected $primaryKey = 'discord_event_hook_logs_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_event_hook_logs_id',
        'global_departemen_id',
        'discord_event_hooks_id',
        'event_type',
        'action_type',
        'status',
        'http_status',
        'target',
        'summary',
        'payload',
        'duration_ms',
        'created_at',
    ];

    protected $casts = [
        'http_status' => 'integer',
        'payload' => 'array',
        'duration_ms' => 'integer',
        'created_at' => 'datetime',
    ];

    public function hook()
    {
        return $this->belongsTo(
            DiscordEventHook::class,
            'discord_event_hooks_id',
            'discord_event_hooks_id'
        );
    }
}
