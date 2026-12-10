<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class RankHistory extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'game.game_rank_histories';
    protected $primaryKey = 'game_rank_histories_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'game_rank_histories_id',
        'global_departemen_id',
        'discord_users_id',
        'verification_players_id',
        'player_name',
        'player_level',
        'season_number',
        'season_name',
        'current_rank',
        'best_rank',
        'rank_points',
        'clan_points',
        'permanent_image_url',
        'extracted_text',
        'raw_ocr_data',
        'submitted_at',
    ];

    protected $casts = [
        'raw_ocr_data' => 'array',
        'season_number' => 'integer',
        'rank_points' => 'integer',
        'clan_points' => 'integer',
    ];
}
