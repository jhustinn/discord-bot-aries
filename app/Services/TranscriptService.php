<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\VerificationTicket;
use App\Models\VerificationTicketTranscript;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\DiscordRestService;

class TranscriptService
{
    public function __construct(
        private DiscordRestService $discord,
        private BotConfigService $botConfig,
    ) {
    }

    public function generateTranscriptText(array $messages, ?VerificationTicket $ticket = null): string
    {
        $lines = [
            '====================================================',
            'ARIES CLAN VERIFICATION TICKET TRANSCRIPT',
            'Ticket ID  : ' . ($ticket?->verification_tickets_id ?? 'N/A'),
            'User ID    : ' . ($ticket?->discord_users_id ?? 'N/A'),
            'IGN        : ' . ($ticket?->in_game_name ?? $ticket?->player_name ?? 'N/A'),
            'Generated  : ' . now()->toIso8601String(),
            'Messages   : ' . count($messages),
            '====================================================',
            '',
        ];

        foreach ($messages as $m) {
            $author = $m['author'] ?? [];
            $tag = !empty($author['isBot']) ? '[BOT]' : '[USER]';
            $ts = $m['timestamp'] ?? '';
            $display = $author['displayName'] ?? $author['username'] ?? 'Unknown';
            $uname = $author['username'] ?? 'unknown';
            $lines[] = "[{$ts}] {$tag} {$display} (@{$uname}):";
            if (!empty($m['content'])) {
                $lines[] = '  ' . $m['content'];
            }
            foreach (($m['attachments'] ?? []) as $att) {
                $lines[] = "  [Attachment: {$att['name']} -> {$att['url']}]";
            }
            foreach (($m['embeds'] ?? []) as $emb) {
                $title = $emb['title'] ?? 'Embed';
                $desc = $emb['description'] ?? '';
                $lines[] = "  [Embed: {$title}" . ($desc ? " - {$desc}" : '') . ']';
            }
            $lines[] = '';
        }

        return implode("\n", $lines);
    }

    public function saveTicketTranscript(string $ticketId, array $messages, ?VerificationTicket $ticket = null, ?string $channelId = null, ?string $archivedBy = null): void
    {
        $text = $this->generateTranscriptText($messages, $ticket);

        if ($ticket) {
            $ticket->extracted_text = $text;
            $ticket->save();
        }

        VerificationTicketTranscript::updateOrCreate(
            ['verification_tickets_id' => $ticketId],
            [
                'message_count' => count($messages),
                'messages' => $messages,
                'plain_text' => $text,
                'archived_at' => now(),
            ]
        );

        AuditLog::create([
            'action' => 'TICKET_ARCHIVED',
            'action_category' => 'TICKETS',
            'user_id' => 'system',
            'username' => $archivedBy ?? 'Laravel Bot / Admin',
            'target_id' => $ticketId,
            'target_type' => 'ticket',
            'target_name' => $ticket?->in_game_name ?? $ticketId,
            'details' => [
                'ticketId' => $ticketId,
                'messageCount' => count($messages),
            ],
            'status' => 'success',
        ]);
    }

    public function getTicketTranscript(string $ticketId): array
    {
        $ticket = VerificationTicket::withoutGlobalScope('departemen')->find($ticketId);
        $archived = VerificationTicketTranscript::withoutGlobalScope('departemen')
            ->where('verification_tickets_id', $ticketId)
            ->orderBy('archived_at', 'desc')
            ->first();

        $messages = [];
        $archivedAt = null;
        $isLive = false;

        if ($archived && is_array($archived->messages) && !empty($archived->messages)) {
            $messages = $archived->messages;
            $archivedAt = ($archived->archived_at ?? $archived->created_at)?->toIso8601String();
        } elseif ($ticket && $this->discord->isConfigured()) {
            $channel = $this->findTicketChannel($ticket);
            if ($channel) {
                $messages = $this->discord->getChannelMessages($channel['id'], 100);
                $isLive = true;
            }
        }

        return [
            'ticketId' => $ticketId,
            'ticket' => $ticket ? [
                'ticket_id' => $ticket->verification_tickets_id,
                'user_id' => $ticket->discord_users_id,
                'in_game_name' => $ticket->in_game_name,
                'player_id' => $ticket->player_id,
                'player_name' => $ticket->player_name,
                'player_level' => $ticket->player_level,
                'ticket_status' => $ticket->ticket_status,
                'permanent_image_url' => MediaStorageService::normalizeUrl($ticket->permanent_image_url),
                'extracted_text' => $ticket->extracted_text,
                'created_at' => $ticket->created_at?->toIso8601String(),
            ] : null,
            'messageCount' => count($messages),
            'messages' => $messages,
            'screenshotUrl' => MediaStorageService::normalizeUrl($ticket?->permanent_image_url),
            'ocrText' => $archived?->plain_text ?? $ticket?->extracted_text,
            'archivedAt' => $archivedAt,
            'isLive' => $isLive,
        ];
    }

    public function findTicketChannel(VerificationTicket $ticket): ?array
    {
        $channels = $this->discord->getChannels();
        foreach ($channels as $ch) {
            $name = strtolower($ch['name'] ?? '');
            if (!str_starts_with($name, 'open-ticket-') && !str_starts_with($name, 'closed-ticket-')) {
                continue;
            }

            foreach (($ch['permissionOverwrites'] ?? []) as $ow) {
                if (($ow['id'] ?? '') === $ticket->discord_users_id) {
                    return $ch;
                }
            }

            if ($ticket->in_game_name && str_contains($name, strtolower(preg_replace('/[^a-z0-9_-]/i', '', $ticket->in_game_name)))) {
                return $ch;
            }
        }
        return null;
    }

    public function archiveTicket(VerificationTicket $ticket, bool $deleteChannel = false): array
    {
        $channel = $this->findTicketChannel($ticket);
        $messages = [];

        if ($channel) {
            $messages = $this->discord->getChannelMessages($channel['id'], 100);
            $this->saveTicketTranscript($ticket->verification_tickets_id, $messages, $ticket, $channel['id'] ?? null);

            if ($deleteChannel) {
                $this->discord->deleteChannel($channel['id']);
            } else {
                $newName = str_replace('open-ticket-', 'closed-ticket-', $channel['name']);
                $update = ['name' => $newName];
                if ($closedCat = $this->botConfig->get('closed_category_id')) {
                    $update['parentId'] = $closedCat;
                }
                $this->discord->updateChannel($channel['id'], $update);
            }
        }

        if ($ticket->ticket_status === 'PENDING') {
            $ticket->ticket_status = 'CLOSED';
            $ticket->save();
        }

        return [
            'archived' => true,
            'channelFound' => (bool) $channel,
            'messageCount' => count($messages),
            'deletedChannel' => $deleteChannel && (bool) $channel,
        ];
    }
}
