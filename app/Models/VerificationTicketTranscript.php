<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class VerificationTicketTranscript extends Model
{
    use HasUuids;

    protected $table = 'verification.verification_ticket_transcripts';
    protected $primaryKey = 'verification_ticket_transcripts_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'verification_ticket_transcripts_id',
        'verification_tickets_id',
        'message_count',
        'messages',
        'plain_text',
        'archived_at',
    ];

    protected $casts = [
        'message_count' => 'integer',
        'messages' => 'array',
        'archived_at' => 'datetime',
    ];

    public function ticket()
    {
        return $this->belongsTo(
            VerificationTicket::class,
            'verification_tickets_id',
            'verification_tickets_id'
        );
    }
}
