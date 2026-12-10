<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class VerificationTicket extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'verification.verification_tickets';
    protected $primaryKey = 'verification_tickets_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'verification_tickets_id',
        'global_departemen_id',
        'discord_users_id',
        'in_game_name',
        'player_id',
        'player_name',
        'player_level',
        'extracted_text',
        'permanent_image_url',
        'ticket_status',
    ];

    public function discordUser()
    {
        return $this->belongsTo(DiscordUser::class, 'discord_users_id', 'discord_users_id');
    }

    public function transcripts()
    {
        return $this->hasMany(
            VerificationTicketTranscript::class,
            'verification_tickets_id',
            'verification_tickets_id'
        );
    }
}
