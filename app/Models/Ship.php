<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Ship extends Model
{
    use HasUuids;

    protected $table = 'game.game_ships';
    protected $primaryKey = 'game_ships_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'game_ships_id',
        'name',
        'class',
        'tier',
        'category',
        'country',
        'aliases',
        'image_url',
        'description',
        'is_active',
    ];

    protected $casts = [
        'aliases' => 'array',
        'tier' => 'integer',
        'is_active' => 'boolean',
    ];
}
