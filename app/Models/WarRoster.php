<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class WarRoster extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'clan.clan_war_rosters';
    protected $primaryKey = 'clan_war_rosters_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_war_rosters_id',
        'global_departemen_id',
        'clan_wars_id',
        'verification_players_id',
        'team_side',
        'role',
        'availability',
        'availability_notes',
        'ship_loadout',
        'score',
        'kills',
        'deaths',
    ];
}
