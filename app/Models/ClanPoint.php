<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanPoint extends Model
{
    use HasUuids;

    protected $table = 'clan.clan_points';
    protected $primaryKey = 'clan_points_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'clan_points_id',
        'verification_players_id',
        'clan_seasons_id',
        'total_points',
        'lifetime_points',
        'lifetime_spent',
        'rank',
        'rank_updated_at',
    ];

    protected $casts = [
        'total_points' => 'integer',
        'lifetime_points' => 'integer',
        'lifetime_spent' => 'integer',
        'rank_updated_at' => 'datetime',
    ];

    public function player()
    {
        return $this->belongsTo(VerifiedPlayer::class, 'verification_players_id', 'verification_players_id');
    }
}
