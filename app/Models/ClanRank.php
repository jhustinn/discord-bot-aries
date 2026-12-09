<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ClanRank extends Model
{
    use HasUuids;

    protected $table = 'clan_ranks';
    protected $primaryKey = 'id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'rank_name',
        'min_points',
        'emoji',
        'color',
        'role_id',
        'permissions',
    ];

    protected $casts = [
        'min_points' => 'integer',
        'permissions' => 'array',
    ];
}
