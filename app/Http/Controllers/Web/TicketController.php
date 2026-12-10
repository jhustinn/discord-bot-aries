<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordUser;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use App\Services\TranscriptService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class TicketController extends Controller
{
    public function index(Request $request)
    {
        $tickets = VerificationTicket::orderBy('created_at', 'desc')
            ->get()
            ->map(fn ($t) => [
                'ticket_id' => $t->verification_tickets_id,
                'user_id' => $t->discord_users_id,
                'in_game_name' => $t->in_game_name,
                'player_id' => $t->player_id,
                'player_name' => $t->player_name,
                'player_level' => $t->player_level,
                'extracted_text' => $t->extracted_text,
                'permanent_image_url' => MediaStorageService::normalizeUrl($t->permanent_image_url),
                'ticket_status' => $t->ticket_status,
                'created_at' => $t->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Tickets/Index', [
            'tickets' => $tickets,
        ]);
    }

    public function updateStatus(Request $request, string $ticketId, DiscordRestService $discord, BotConfigService $botConfig)
    {
        $validated = $request->validate([
            'status' => ['required', 'in:PENDING,APPROVED,REJECTED,CLOSED'],
        ]);

        $ticket = VerificationTicket::findOrFail($ticketId);
        $ticket->ticket_status = $validated['status'];
        $ticket->save();

        if ($validated['status'] === 'APPROVED') {
            DiscordUser::updateOrCreate(
                ['discord_users_id' => $ticket->discord_users_id],
                [
                    'username' => $ticket->in_game_name ?: $ticket->player_name ?: $ticket->discord_users_id,
                    'is_verified' => true,
                ]
            );

            $defaultTag = app(\App\Services\DepartemenContext::class)->current()?->clan_tag ?: 'ARIES';
            $playerId = $ticket->player_id ?: ('discord_' . $ticket->discord_users_id);
            VerifiedPlayer::updateOrCreate(
                ['verification_players_id' => $playerId],
                [
                    'discord_users_id' => $ticket->discord_users_id,
                    'player_name' => $ticket->player_name ?: $ticket->in_game_name ?: 'Unknown',
                    'player_level' => $ticket->player_level ?: 1,
                    'clan_tag' => $defaultTag,
                    'status' => 'ACTIVE',
                    'verified_at' => now(),
                    'verified_by' => $request->user()?->name ?? 'Admin',
                    'verification_tickets_id' => $ticket->verification_tickets_id,
                ]
            );

            if ($verifiedRoleId = $botConfig->get('verified_role_id')) {
                $discord->assignMemberRole($ticket->discord_users_id, $verifiedRoleId);
            }
        }

        if (in_array($validated['status'], ['APPROVED', 'REJECTED'], true)) {
            $event = $validated['status'] === 'APPROVED' ? 'ticket_approved' : 'ticket_rejected';
            app(\App\Services\Discord\DiscordHookDispatcher::class)->dispatch($event, [
                'user_id' => (string) ($ticket->discord_users_id ?? ''),
                'username' => (string) ($ticket->in_game_name ?: $ticket->discord_users_id),
                'display_name' => (string) ($ticket->in_game_name ?: $ticket->discord_users_id),
                'ticket_id' => (string) $ticket->verification_tickets_id,
                'player_name' => (string) ($ticket->in_game_name ?? ''),
            ], $ticket->global_departemen_id);
        }

        return back()->with('success', "Ticket status updated to {$validated['status']}.");
    }

    public function archive(Request $request, string $ticketId, TranscriptService $transcriptService)
    {
        $ticket = VerificationTicket::findOrFail($ticketId);
        $deleteChannel = $request->boolean('delete_channel', false);
        $result = $transcriptService->archiveTicket($ticket, $deleteChannel);

        $msg = $deleteChannel
            ? "Ticket archived ({$result['messageCount']} msgs) and Discord channel deleted."
            : "Ticket archived ({$result['messageCount']} msgs) and Discord channel locked.";

        return back()->with('success', $msg);
    }

    public function destroy(string $ticketId)
    {
        $ticket = VerificationTicket::findOrFail($ticketId);
        $ticket->delete();

        return back()->with('success', 'Ticket deleted permanently.');
    }

    public function showTranscript(string $ticketId, TranscriptService $transcriptService)
    {
        $data = $transcriptService->getTicketTranscript($ticketId);

        return Inertia::render('Transcript/Show', [
            'transcript' => $data,
        ]);
    }

    public function downloadTranscriptRaw(string $ticketId, TranscriptService $transcriptService)
    {
        $data = $transcriptService->getTicketTranscript($ticketId);
        $ticket = VerificationTicket::find($ticketId);
        $text = $transcriptService->generateTranscriptText($data['messages'] ?? [], $ticket);

        return response($text, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"transcript-{$ticketId}.txt\"",
        ]);
    }
}
