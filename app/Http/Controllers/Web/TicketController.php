<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordUser;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;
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
                'ticket_id' => $t->ticket_id,
                'user_id' => $t->user_id,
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

    public function updateStatus(Request $request, string $ticketId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'status' => ['required', 'in:PENDING,APPROVED,REJECTED,CLOSED'],
        ]);

        $ticket = VerificationTicket::findOrFail($ticketId);
        $ticket->ticket_status = $validated['status'];
        $ticket->save();

        if ($validated['status'] === 'APPROVED') {
            DiscordUser::updateOrCreate(
                ['user_id' => $ticket->user_id],
                ['username' => $ticket->in_game_name ?: $ticket->player_name ?: $ticket->user_id]
            );

            $playerId = $ticket->player_id ?: ('discord_' . $ticket->user_id);
            VerifiedPlayer::updateOrCreate(
                ['player_id' => $playerId],
                [
                    'discord_user_id' => $ticket->user_id,
                    'player_name' => $ticket->player_name ?: $ticket->in_game_name ?: 'Unknown',
                    'player_level' => $ticket->player_level ?: 1,
                    'clan_tag' => 'ARIES',
                    'status' => 'ACTIVE',
                    'verified_at' => now(),
                    'verified_by' => $request->user()?->name ?? 'Admin',
                    'ticket_id' => $ticket->ticket_id,
                ]
            );

            if ($verifiedRoleId = config('services.discord.verified_role_id')) {
                $discord->assignMemberRole($ticket->user_id, $verifiedRoleId);
            }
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
