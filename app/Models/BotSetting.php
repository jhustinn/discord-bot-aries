<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Model;

class BotSetting extends Model
{
    use BelongsToDepartemen;

    protected $table = 'discord.discord_bot_settings';
    protected $primaryKey = 'discord_bot_settings_id';

    protected $fillable = [
        'global_departemen_id',
        'discord_token',
        'guild_id',
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
        'gemini_api_key',
        'ocr_api_key',
        'auto_reconnect',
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
    ];
}
