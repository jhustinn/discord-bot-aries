<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanRank extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_ranks';
    protected $primaryKey = 'clan_ranks_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_ranks_id',
        'global_departemen_id',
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
