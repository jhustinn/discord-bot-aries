<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanTeam extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_teams';
    protected $primaryKey = 'clan_teams_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_teams_id',
        'global_departemen_id',
        'team_name',
        'team_tier',
        'description',
        'max_members',
        'captain_player_id',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'max_members' => 'integer',
    ];

    public function members()
    {
        return $this->hasMany(TeamMember::class, 'clan_teams_id', 'clan_teams_id');
    }
}
