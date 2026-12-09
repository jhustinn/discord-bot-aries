<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DiscordUser extends Model
{
    protected $table = 'discord_users';
    protected $primaryKey = 'user_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'user_id',
        'username',
        'joined_at',
    ];

    protected $casts = [
        'joined_at' => 'datetime',
    ];
}
