<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanSeason extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_seasons';
    protected $primaryKey = 'clan_seasons_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_seasons_id',
        'global_departemen_id',
        'season_name',
        'season_number',
        'description',
        'start_date',
        'end_date',
        'duration_days',
        'status',
        'total_wars',
        'wins',
        'losses',
        'draws',
        'total_points_earned',
        'total_points_spent',
        'total_participants',
    ];

    protected $casts = [
        'start_date' => 'datetime',
        'end_date' => 'datetime',
        'season_number' => 'integer',
        'duration_days' => 'integer',
    ];
}
