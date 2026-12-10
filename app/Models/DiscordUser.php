<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DiscordUser extends Model
{
    protected $table = 'discord.discord_users';
    protected $primaryKey = 'discord_users_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_users_id',
        'username',
        'global_name',
        'avatar',
        'is_bot',
        'joined_at',
    ];

    protected $casts = [
        'is_bot' => 'boolean',
        'joined_at' => 'datetime',
    ];
}
