<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use App\Services\Discord\BotConfigService;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class DiscordBotServer extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected static function booted(): void
    {
        static::saved(fn () => BotConfigService::flushMemo());
        static::deleted(fn () => BotConfigService::flushMemo());
    }

    protected $table = 'discord.discord_bot_servers';
    protected $primaryKey = 'discord_bot_servers_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_bot_servers_id',
        'global_departemen_id',
        'discord_bot_settings_id',
        'discord_guilds_id',
        'server_name',
        'server_icon',
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
        'is_active',
        'is_default_server',
        'assigned_at',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_default_server' => 'boolean',
        'assigned_at' => 'datetime',
    ];

    public function bot()
    {
        return $this->belongsTo(BotSetting::class, 'discord_bot_settings_id', 'discord_bot_settings_id');
    }

    public function guild()
    {
        return $this->belongsTo(DiscordGuild::class, 'discord_guilds_id', 'discord_guilds_id');
    }
}
