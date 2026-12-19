<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DiscordEventHookLog;
use App\Models\DiscordUser;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;
use App\Services\AuditLogger;
use App\Services\DepartemenContext;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use App\Services\TranscriptService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class TicketController extends Controller
{
    public function index(Request $request, DiscordRestService $discord, BotConfigService $botConfig)
    {
        $auditLogsRaw = Schema::hasTable('system.system_audit_logs')
            ? AuditLog::orderByDesc('created_at')->limit(500)->get()
            : collect();

        $ticketLogCounts = [];
        foreach ($auditLogsRaw as $log) {
            $tid = null;
            if ($log->target_type === 'ticket' && !empty($log->target_id)) {
                $tid = (string) $log->target_id;
            } elseif (is_array($log->details)) {
                $tid = $log->details['ticket_id'] ?? $log->details['ticketId'] ?? null;
                $tid = $tid !== null ? (string) $tid : null;
            }
            if ($tid) {
                $ticketLogCounts[$tid] = ($ticketLogCounts[$tid] ?? 0) + 1;
            }
        }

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
                'logs_count' => $ticketLogCounts[$t->verification_tickets_id] ?? 0,
                'created_at' => $t->created_at?->toIso8601String(),
                'updated_at' => $t->updated_at?->toIso8601String(),
            ]);

        $auditLogs = $auditLogsRaw->map(function (AuditLog $l) {
            $details = is_array($l->details) ? $l->details : [];
            $source = (string) ($details['source'] ?? ($l->user_id === 'system' ? 'system' : 'web_panel'));
            return [
                'id' => $l->system_audit_logs_id,
                'action' => $l->action,
                'action_category' => $l->action_category ?: 'SYSTEM',
                'user_id' => $l->user_id ?: 'system',
                'username' => $l->username ?: 'System',
                'target_id' => $l->target_id,
                'target_type' => $l->target_type,
                'target_name' => $l->target_name,
                'details' => $details,
                'old_value' => $l->old_value,
                'new_value' => $l->new_value,
                'status' => $l->status ?: 'success',
                'source' => $source,
                'guild_id' => isset($details['guild_id']) && $details['guild_id'] !== '' ? (string) $details['guild_id'] : null,
                'guild_name' => isset($details['guild_name']) && $details['guild_name'] !== '' ? (string) $details['guild_name'] : null,
                'ip_address' => $details['ip_address'] ?? null,
                'created_at' => $l->created_at?->toIso8601String(),
            ];
        })->values();

        $hookLogs = Schema::hasTable('discord.discord_event_hook_logs')
            ? DiscordEventHookLog::with('hook:discord_event_hooks_id,name')
                ->orderByDesc('created_at')
                ->limit(150)
                ->get()
                ->map(fn (DiscordEventHookLog $hl) => [
                    'id' => $hl->discord_event_hook_logs_id,
                    'hook_id' => $hl->discord_event_hooks_id,
                    'hook_name' => $hl->hook?->name ?? 'Deleted Hook',
                    'event_type' => $hl->event_type,
                    'action_type' => $hl->action_type,
                    'status' => $hl->status,
                    'http_status' => $hl->http_status,
                    'target' => $hl->target,
                    'summary' => $hl->summary,
                    'payload' => $hl->payload ?? [],
                    'duration_ms' => $hl->duration_ms,
                    'created_at' => $hl->created_at?->toIso8601String(),
                ])
                ->values()
            : collect();

        $todayStr = now()->format('Y-m-d');
        $categories = [];
        $todayCount = 0;
        $successCount = 0;
        $failedCount = 0;
        $warningCount = 0;
        $discordServerCount = 0;

        foreach ($auditLogs as $log) {
            $cat = $log['action_category'] ?: 'SYSTEM';
            $categories[$cat] = ($categories[$cat] ?? 0) + 1;
            if (!empty($log['created_at']) && str_starts_with($log['created_at'], $todayStr)) {
                $todayCount++;
            }
            if ($log['source'] === 'discord_server') {
                $discordServerCount++;
            }
            match ($log['status']) {
                'failed' => $failedCount++,
                'warning' => $warningCount++,
                default => $successCount++,
            };
        }

        $requestedTab = (string) $request->query('tab', 'tickets');
        $initialTab = in_array($requestedTab, ['tickets', 'logs', 'discord_server', 'hooks'], true) ? $requestedTab : 'tickets';

        $servers = $botConfig->activeServersForSelector($discord);
        $requestedGuild = (string) $request->query('guild', '');
        $activeGuildId = $botConfig->resolveSelectedGuildId($requestedGuild !== '' ? $requestedGuild : null, $discord);
        $forceRefreshDiscord = $request->boolean('refresh_discord', false);

        $discordLogsCache = null;
        $discordLogsError = null;
        $loadDiscordLogs = function () use (&$discordLogsCache, &$discordLogsError, $discord, $activeGuildId, $forceRefreshDiscord) {
            if ($discordLogsCache !== null) {
                return $discordLogsCache;
            }
            if (!$discord->isConfigured() || !$activeGuildId) {
                $discordLogsCache = [];
                $discordLogsError = !$discord->isConfigured()
                    ? 'Discord Bot Token belum dikonfigurasi. Atur token di halaman Bot Monitor.'
                    : 'Belum ada Server Discord aktif yang dipilih.';
                return $discordLogsCache;
            }
            $discordLogsCache = $discord->getGuildAuditLogs($activeGuildId, 100, null, $forceRefreshDiscord);
            $discordLogsError = $discord->getLastError();
            return $discordLogsCache;
        };

        return Inertia::render('Tickets/Index', [
            'tickets' => $tickets,
            'auditLogs' => $auditLogs,
            'hookLogs' => $hookLogs,
            'logStats' => [
                'total_logs' => $auditLogs->count(),
                'today_logs' => $todayCount,
                'success_logs' => $successCount,
                'failed_logs' => $failedCount,
                'warning_logs' => $warningCount,
                'discord_server_logs' => $discordServerCount,
                'categories' => $categories,
            ],
            'servers' => $servers,
            'activeGuildId' => $activeGuildId,
            'discordServerLogs' => Inertia::defer(fn () => $loadDiscordLogs(), 'discord_server_logs'),
            'discordLogError' => Inertia::defer(function () use ($loadDiscordLogs, &$discordLogsError) {
                $loadDiscordLogs();
                return $discordLogsError;
            }, 'discord_server_logs'),
            'initialTab' => $initialTab,
            'canManageLogs' => (bool) $request->user()?->isSuperAdmin(),
        ]);
    }

    public function syncDiscordLogs(
        Request $request,
        DiscordRestService $discord,
        BotConfigService $botConfig,
        DepartemenContext $depContext
    ) {
        $validated = $request->validate([
            'guild_id' => ['nullable', 'string'],
            'limit' => ['nullable', 'integer', 'min:10', 'max:100'],
        ]);

        $guildId = !empty($validated['guild_id'])
            ? trim((string) $validated['guild_id'])
            : $botConfig->resolveSelectedGuildId(null, $discord);

        if (!$guildId) {
            return back()->with('error', 'Server Discord belum dipilih atau belum dikonfigurasi.');
        }

        $limit = (int) ($validated['limit'] ?? 100);
        $entries = $discord->getGuildAuditLogs($guildId, $limit, null, true);

        if (empty($entries) && $discord->getLastError()) {
            return back()->with('error', $discord->getLastError());
        }

        $depId = $depContext->currentId();
        $entryIds = collect($entries)->pluck('id')->filter()->values()->all();
        $existingIds = [];

        if (!empty($entryIds)) {
            $existingQuery = AuditLog::withoutGlobalScope('departemen')
                ->whereNotNull(DB::raw("details->>'discord_audit_entry_id'"))
                ->whereIn(DB::raw("details->>'discord_audit_entry_id'"), $entryIds);
            if ($depId) {
                $existingQuery->where('global_departemen_id', $depId);
            }
            $existingIds = $existingQuery
                ->get(['details'])
                ->map(fn ($row) => (string) ($row->details['discord_audit_entry_id'] ?? ''))
                ->filter()
                ->flip()
                ->all();
        }

        $syncedCount = 0;
        $skippedCount = 0;

        foreach (array_reverse($entries) as $entry) {
            $entryId = (string) ($entry['id'] ?? '');
            if ($entryId === '' || isset($existingIds[$entryId])) {
                $skippedCount++;
                continue;
            }

            $executor = is_array($entry['executor'] ?? null) ? $entry['executor'] : [];

            AuditLogger::record([
                'source' => 'discord_server',
                'action' => $entry['action'] ?? 'DISCORD_AUDIT',
                'action_category' => $entry['action_category'] ?? 'DISCORD',
                'user_id' => (string) ($executor['id'] ?? 'discord'),
                'username' => (string) ($executor['displayName'] ?? $executor['username'] ?? 'Discord System'),
                'target_id' => $entry['target_id'] ?? null,
                'target_type' => $entry['target_type'] ?? 'discord',
                'target_name' => $entry['target_name'] ?? null,
                'old_value' => $entry['old_value'] ?? null,
                'new_value' => $entry['new_value'] ?? null,
                'status' => $entry['status'] ?? 'success',
                'created_at' => $entry['created_at'] ?? null,
                'global_departemen_id' => $depId,
                'details' => [
                    'discord_audit_entry_id' => $entryId,
                    'action_type' => $entry['action_type'] ?? null,
                    'label_id' => $entry['label_id'] ?? null,
                    'label_en' => $entry['label_en'] ?? null,
                    'guild_id' => $entry['guild_id'] ?? $guildId,
                    'guild_name' => $entry['guild_name'] ?? null,
                    'reason' => $entry['reason'] ?? null,
                    'changes' => $entry['changes'] ?? [],
                    'options' => $entry['options'] ?? [],
                    'executor_username' => $executor['username'] ?? null,
                    'executor_avatar' => $executor['avatar'] ?? null,
                    'executor_is_bot' => (bool) ($executor['isBot'] ?? false),
                    'synced_via' => 'discord_rest_audit_log',
                ],
            ]);

            $existingIds[$entryId] = true;
            $syncedCount++;
        }

        AuditLogger::record([
            'action' => 'DISCORD_SERVER_LOGS_SYNCED',
            'action_category' => 'DISCORD',
            'target_id' => $guildId,
            'target_type' => 'server',
            'target_name' => $entries[0]['guild_name'] ?? $guildId,
            'details' => [
                'guild_id' => $guildId,
                'fetched_count' => count($entries),
                'synced_count' => $syncedCount,
                'skipped_count' => $skippedCount,
            ],
            'status' => 'success',
            'global_departemen_id' => $depId,
        ]);

        return back()->with('success', "Berhasil sinkronisasi {$syncedCount} entri Audit Log Discord ke database ({$skippedCount} sudah ada).");
    }

    public function updateStatus(Request $request, string $ticketId, DiscordRestService $discord, BotConfigService $botConfig)
    {
        $validated = $request->validate([
            'status' => ['required', 'in:PENDING,APPROVED,REJECTED,CLOSED'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $ticket = VerificationTicket::findOrFail($ticketId);
        $oldStatus = $ticket->ticket_status;
        $ticket->ticket_status = $validated['status'];
        $ticket->save();

        $verifiedRoleAssigned = false;

        if ($validated['status'] === 'APPROVED') {
            DiscordUser::updateOrCreate(
                ['discord_users_id' => $ticket->discord_users_id],
                [
                    'username' => $ticket->in_game_name ?: $ticket->player_name ?: $ticket->discord_users_id,
                    'is_verified' => true,
                ]
            );

            $defaultTag = app(DepartemenContext::class)->current()?->clan_tag ?: 'ARIES';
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
                $verifiedRoleAssigned = $discord->assignMemberRole($ticket->discord_users_id, $verifiedRoleId);
            }
        }

        if (in_array($validated['status'], ['APPROVED', 'REJECTED'], true)) {
            $event = $validated['status'] === 'APPROVED' ? 'ticket_approved' : 'ticket_rejected';
            app(DiscordHookDispatcher::class)->dispatch($event, [
                'user_id' => (string) ($ticket->discord_users_id ?? ''),
                'username' => (string) ($ticket->in_game_name ?: $ticket->discord_users_id),
                'display_name' => (string) ($ticket->in_game_name ?: $ticket->discord_users_id),
                'ticket_id' => (string) $ticket->verification_tickets_id,
                'player_name' => (string) ($ticket->in_game_name ?? ''),
            ], $ticket->global_departemen_id);
        }

        $action = match ($validated['status']) {
            'APPROVED' => 'TICKET_APPROVED',
            'REJECTED' => 'TICKET_REJECTED',
            'CLOSED' => 'TICKET_CLOSED',
            default => 'TICKET_STATUS_UPDATED',
        };

        AuditLogger::record([
            'action' => $action,
            'action_category' => 'TICKETS',
            'target_id' => (string) $ticket->verification_tickets_id,
            'target_type' => 'ticket',
            'target_name' => $ticket->player_name ?: $ticket->in_game_name ?: $ticket->verification_tickets_id,
            'old_value' => $oldStatus,
            'new_value' => $validated['status'],
            'details' => [
                'ticket_id' => (string) $ticket->verification_tickets_id,
                'discord_users_id' => $ticket->discord_users_id,
                'in_game_name' => $ticket->in_game_name,
                'player_id' => $ticket->player_id,
                'player_name' => $ticket->player_name,
                'player_level' => $ticket->player_level,
                'verified_role_assigned' => $verifiedRoleAssigned,
                'note' => !empty($validated['note']) ? trim($validated['note']) : null,
            ],
            'status' => 'success',
            'global_departemen_id' => $ticket->global_departemen_id,
        ]);

        return back()->with('success', "Ticket status updated to {$validated['status']}.");
    }

    public function archive(Request $request, string $ticketId, TranscriptService $transcriptService)
    {
        $ticket = VerificationTicket::findOrFail($ticketId);
        $deleteChannel = $request->boolean('delete_channel', false);
        $result = $transcriptService->archiveTicket($ticket, $deleteChannel, $request->user()?->name ?? 'Admin');

        $msg = $deleteChannel
            ? "Ticket archived ({$result['messageCount']} msgs) and Discord channel deleted."
            : "Ticket archived ({$result['messageCount']} msgs) and Discord channel locked.";

        return back()->with('success', $msg);
    }

    public function destroy(string $ticketId)
    {
        $ticket = VerificationTicket::findOrFail($ticketId);
        $snapshot = [
            'verification_tickets_id' => $ticket->verification_tickets_id,
            'discord_users_id' => $ticket->discord_users_id,
            'in_game_name' => $ticket->in_game_name,
            'player_id' => $ticket->player_id,
            'player_name' => $ticket->player_name,
            'player_level' => $ticket->player_level,
            'ticket_status' => $ticket->ticket_status,
            'permanent_image_url' => $ticket->permanent_image_url,
            'created_at' => $ticket->created_at?->toIso8601String(),
        ];
        $targetName = $ticket->player_name ?: $ticket->in_game_name ?: $ticketId;
        $depId = $ticket->global_departemen_id;

        $ticket->delete();

        AuditLogger::record([
            'action' => 'TICKET_DELETED',
            'action_category' => 'TICKETS',
            'target_id' => $ticketId,
            'target_type' => 'ticket',
            'target_name' => $targetName,
            'old_value' => $snapshot,
            'new_value' => null,
            'details' => [
                'ticket_id' => $ticketId,
                'discord_users_id' => $snapshot['discord_users_id'],
                'previous_status' => $snapshot['ticket_status'],
            ],
            'status' => 'warning',
            'global_departemen_id' => $depId,
        ]);

        return back()->with('success', 'Ticket deleted permanently.');
    }

    public function clearLogs(Request $request)
    {
        if (!$request->user()?->isSuperAdmin()) {
            abort(403, 'Hanya Super Admin yang dapat membersihkan riwayat audit log.');
        }

        $category = strtoupper(trim((string) $request->input('category', '')));
        $query = AuditLog::query();
        if ($category !== '' && $category !== 'ALL') {
            $query->where('action_category', $category);
        }

        $deletedCount = $query->delete();

        AuditLogger::record([
            'action' => 'AUDIT_LOGS_CLEARED',
            'action_category' => 'SYSTEM',
            'target_type' => 'audit_log',
            'target_name' => $category !== '' && $category !== 'ALL' ? $category : 'ALL',
            'details' => [
                'category_filter' => $category !== '' ? $category : 'ALL',
                'deleted_count' => $deletedCount,
            ],
            'status' => 'warning',
        ]);

        return back()->with('success', "Berhasil menghapus {$deletedCount} entri audit log.");
    }

    public function destroyLog(Request $request, string $logId)
    {
        if (!$request->user()?->isSuperAdmin()) {
            abort(403, 'Hanya Super Admin yang dapat menghapus entri audit log.');
        }

        $log = AuditLog::findOrFail($logId);
        $log->delete();

        $request->attributes->set('_audit_logged', true);

        return back()->with('success', 'Entri audit log berhasil dihapus.');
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
