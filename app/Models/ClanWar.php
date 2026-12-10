<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanWar extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_wars';
    protected $primaryKey = 'clan_wars_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_wars_id',
        'global_departemen_id',
        'clan_teams_id',
        'opponent_name',
        'opponent_team',
        'war_type',
        'team_size',
        'scheduled_at',
        'duration_minutes',
        'timezone',
        'status',
        'our_score',
        'their_score',
        'result',
        'strategy_notes',
        'war_notes',
        'created_by',
    ];

    protected $casts = [
        'scheduled_at' => 'datetime',
        'team_size' => 'integer',
        'duration_minutes' => 'integer',
        'our_score' => 'integer',
        'their_score' => 'integer',
    ];

    public function team()
    {
        return $this->belongsTo(ClanTeam::class, 'clan_teams_id', 'clan_teams_id');
    }

    public function rosters()
    {
        return $this->hasMany(WarRoster::class, 'clan_wars_id', 'clan_wars_id');
    }
}
