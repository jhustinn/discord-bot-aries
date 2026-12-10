<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class TeamMember extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_team_members';
    protected $primaryKey = 'clan_team_members_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_team_members_id',
        'global_departemen_id',
        'clan_teams_id',
        'verification_players_id',
        'role',
        'joined_at',
    ];

    protected $casts = [
        'joined_at' => 'datetime',
    ];

    public function team()
    {
        return $this->belongsTo(ClanTeam::class, 'clan_teams_id', 'clan_teams_id');
    }

    public function player()
    {
        return $this->belongsTo(VerifiedPlayer::class, 'verification_players_id', 'verification_players_id');
    }
}
