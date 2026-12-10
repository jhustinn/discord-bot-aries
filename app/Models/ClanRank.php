<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanRank extends Model
{
    use HasUuids;

    protected $table = 'clan.clan_ranks';
    protected $primaryKey = 'clan_ranks_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_ranks_id',
        'rank_name',
        'min_points',
        'emoji',
        'color',
        'discord_role_id',
        'permissions',
    ];

    protected $casts = [
        'min_points' => 'integer',
        'permissions' => 'array',
    ];
}
