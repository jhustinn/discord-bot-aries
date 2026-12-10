<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class BattleRecord extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'game.game_battle_records';
    protected $primaryKey = 'game_battle_records_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'game_battle_records_id',
        'global_departemen_id',
        'discord_users_id',
        'verification_players_id',
        'game_ships_id',
        'player_name',
        'ship_name',
        'ship_class',
        'damage',
        'kills',
        'assists',
        'map_name',
        'game_mode',
        'screenshot_url',
        'rewards_screenshot_url',
        'extracted_ocr_text',
        'raw_ocr_data',
        'status',
        'is_ship_record',
        'submitted_at',
    ];

    protected $casts = [
        'raw_ocr_data' => 'array',
        'is_ship_record' => 'boolean',
        'damage' => 'integer',
        'kills' => 'integer',
        'assists' => 'integer',
    ];

    public function ship()
    {
        return $this->belongsTo(Ship::class, 'game_ships_id', 'game_ships_id');
    }
}
