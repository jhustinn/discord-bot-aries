<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Model;

class DiscordGuild extends Model
{
    use BelongsToDepartemen;

    protected $table = 'discord.discord_guilds';
    protected $primaryKey = 'discord_guilds_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_guilds_id',
        'global_departemen_id',
        'name',
        'icon',
        'member_count',
        'is_active',
    ];

    protected $casts = [
        'member_count' => 'integer',
        'is_active' => 'boolean',
    ];
}
