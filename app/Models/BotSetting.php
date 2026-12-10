<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use App\Services\Discord\BotConfigService;
use Illuminate\Database\Eloquent\Model;

class BotSetting extends Model
{
    use BelongsToDepartemen;

    protected static function booted(): void
    {
        static::saved(fn () => BotConfigService::flushMemo());
        static::deleted(fn () => BotConfigService::flushMemo());
    }

    protected $table = 'discord.discord_bot_settings';
    protected $primaryKey = 'discord_bot_settings_id';

    protected $fillable = [
        'global_departemen_id',
        'label',
        'discord_application_id',
        'discord_token',
        'guild_id',
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
        'gemini_api_key',
        'ocr_api_key',
        'auto_reconnect',
        'is_active',
        'is_primary',
        'bot_name',
        'bot_description',
        'bot_avatar_url',
        'bot_banner_url',
        'bot_status',
        'bot_activity_type',
        'bot_activity_text',
    ];

    protected $casts = [
        'discord_token' => 'encrypted',
        'gemini_api_key' => 'encrypted',
        'auto_reconnect' => 'boolean',
        'is_active' => 'boolean',
        'is_primary' => 'boolean',
    ];

    public function servers()
    {
        return $this->hasMany(DiscordBotServer::class, 'discord_bot_settings_id', 'discord_bot_settings_id')
            ->orderByDesc('is_default_server')
            ->orderBy('server_name');
    }

    public function commands()
    {
        return $this->hasMany(DiscordBotCommand::class, 'discord_bot_settings_id', 'discord_bot_settings_id');
    }
}
