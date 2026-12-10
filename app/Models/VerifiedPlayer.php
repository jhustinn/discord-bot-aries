<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Model;

class VerifiedPlayer extends Model
{
    use BelongsToDepartemen;

    protected $table = 'verification.verification_players';
    protected $primaryKey = 'verification_players_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'verification_players_id',
        'global_departemen_id',
        'discord_users_id',
        'player_name',
        'player_level',
        'clan_tag',
        'timezone',
        'timezone_offset',
        'region',
        'status',
        'notes',
        'verified_at',
        'verified_by',
        'verification_tickets_id',
    ];

    protected $casts = [
        'verified_at' => 'datetime',
    ];

    public function discordUser()
    {
        return $this->belongsTo(DiscordUser::class, 'discord_users_id', 'discord_users_id');
    }

    public function ticket()
    {
        return $this->belongsTo(VerificationTicket::class, 'verification_tickets_id', 'verification_tickets_id');
    }
}
