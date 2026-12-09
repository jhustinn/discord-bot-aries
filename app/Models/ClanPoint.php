<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanPoint extends Model
{
    use HasUuids;

    protected $table = 'clan_points';
    protected $primaryKey = 'id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'player_id',
        'season_id',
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
        return $this->belongsTo(VerifiedPlayer::class, 'player_id', 'player_id');
    }
}
