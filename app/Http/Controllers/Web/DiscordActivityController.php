<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DiscordGuild;
use App\Services\AuditLogger;
use App\Services\DepartemenContext;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\BotProcessManager;
use App\Services\Discord\DiscordAuditActionMap;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class DiscordActivityController extends Controller
{
    public function index(
        Request $request,
        DiscordRestService $discord,
        BotConfigService $botConfig
    ) {
        $servers = $botConfig->activeServersForSelector($discord);
        $requestedGuild = trim((string) $request->query('guild', ''));

        if ($requestedGuild === 'ALL') {
            $selectedGuild = 'ALL';
            $liveAuditGuildId = $botConfig->resolveSelectedGuildId(null, $discord);
        } elseif ($requestedGuild !== '') {
            $selectedGuild = $requestedGuild;
            $liveAuditGuildId = $requestedGuild;
        } else {
            $resolved = $botConfig->resolveSelectedGuildId(null, $discord);
            $selectedGuild = $resolved ?: 'ALL';
            $liveAuditGuildId = $resolved;
        }

        $requestedTab = (string) $request->query('tab', 'all');
        $initialTab = in_array($requestedTab, ['all', 'chat', 'voice_members', 'audit'], true)
            ? $requestedTab
            : 'all';
        $forceRefresh = $request->boolean('refresh', false);

        $activitiesRaw = collect();
        if (Schema::hasTable('system.system_audit_logs')) {
            $query = AuditLog::query()
                ->whereRaw("details->>'source' = ?", ['discord_server'])
                ->orderByDesc('created_at')
                ->limit(600);

            if ($selectedGuild !== 'ALL' && $selectedGuild !== '') {
                $query->whereRaw("details->>'guild_id' = ?", [$selectedGuild]);
            }

            $activitiesRaw = $query->get();
        }

        $activities = $activitiesRaw->map(function (AuditLog $l) {
            $details = is_array($l->details) ? $l->details : [];
            return [
                'id' => $l->system_audit_logs_id,
                'action' => $l->action,
                'action_category' => $l->action_category ?: 'DISCORD',
                'user_id' => $l->user_id ?: 'discord',
                'username' => $l->username ?: 'Discord Server',
                'target_id' => $l->target_id,
                'target_type' => $l->target_type,
                'target_name' => $l->target_name,
                'details' => $details,
                'old_value' => $l->old_value,
                'new_value' => $l->new_value,
                'status' => $l->status ?: 'success',
                'source' => 'discord_server',
                'guild_id' => isset($details['guild_id']) && $details['guild_id'] !== '' ? (string) $details['guild_id'] : null,
                'guild_name' => isset($details['guild_name']) && $details['guild_name'] !== '' ? (string) $details['guild_name'] : null,
                'channel_id' => isset($details['channel_id']) && $details['channel_id'] !== '' ? (string) $details['channel_id'] : null,
                'channel_name' => isset($details['channel_name']) && $details['channel_name'] !== '' ? (string) $details['channel_name'] : null,
                'ip_address' => null,
                'created_at' => $l->created_at?->toIso8601String(),
            ];
        })->values();

        $todayStr = now()->format('Y-m-d');
        $byCategory = [];
        $todayCount = 0;
        $chatCount = 0;
        $membersVoiceCount = 0;
        $modStructCount = 0;

        foreach ($activities as $row) {
            $cat = $row['action_category'] ?: 'DISCORD';
            $byCategory[$cat] = ($byCategory[$cat] ?? 0) + 1;
            if (!empty($row['created_at']) && str_starts_with($row['created_at'], $todayStr)) {
                $todayCount++;
            }
            if ($cat === 'CHAT') {
                $chatCount++;
            } elseif (in_array($cat, ['MEMBERS', 'VOICE'], true)) {
                $membersVoiceCount++;
            } else {
                $modStructCount++;
            }
        }

        // Bot daemon heartbeat check (exact same contract as DiscordHookController)
        $heartbeat = Cache::get('discord_bot_heartbeat');
        $daemonRunning = is_array($heartbeat) && (time() - (int) ($heartbeat['timestamp'] ?? 0)) < 60;
        $currentCodeVer = DiscordHookDispatcher::currentCodeVersion();
        $runningCodeVer = is_array($heartbeat) ? ($heartbeat['code_version'] ?? null) : null;
        $supportsHooks = is_array($heartbeat) && !empty($heartbeat['supports_hooks']);
        $needsRestart = $daemonRunning && (!$supportsHooks || $runningCodeVer !== $currentCodeVer);

        $auditCache = null;
        $auditError = null;
        $loadAudit = function () use (&$auditCache, &$auditError, $discord, $liveAuditGuildId, $forceRefresh) {
            if ($auditCache !== null) {
                return $auditCache;
            }
            if (!$discord->isConfigured() || !$liveAuditGuildId) {
                $auditCache = [];
                $auditError = !$discord->isConfigured()
                    ? 'Discord Bot Token belum dikonfigurasi. Atur token di halaman Bot Studio & Monitor.'
                    : 'Belum ada Server Discord aktif yang dipilih.';
                return $auditCache;
            }
            $auditCache = $discord->getGuildAuditLogs($liveAuditGuildId, 100, null, $forceRefresh);
            $auditError = $discord->getLastError();
            return $auditCache;
        };

        return Inertia::render('Discord/Logs', [
            'servers' => $servers,
            'selectedGuild' => $selectedGuild,
            'activeGuildId' => $liveAuditGuildId,
            'activities' => $activities,
            'stats' => [
                'total' => $activities->count(),
                'today' => $todayCount,
                'chat' => $chatCount,
                'members_voice' => $membersVoiceCount,
                'moderation_structure' => $modStructCount,
                'by_category' => $byCategory,
            ],
            'botDaemon' => [
                'running' => $daemonRunning,
                'needsRestart' => $needsRestart,
                'pid' => $daemonRunning ? ($heartbeat['pid'] ?? null) : null,
            ],
            'liveAuditLogs' => Inertia::defer(fn () => $loadAudit(), 'discord_live'),
            'liveAuditError' => Inertia::defer(function () use ($loadAudit, &$auditError) {
                $loadAudit();
                return $auditError;
            }, 'discord_live'),
            'channels' => Inertia::defer(function () use ($discord, $liveAuditGuildId) {
                if (!$discord->isConfigured() || !$liveAuditGuildId) {
                    return [];
                }
                return collect($discord->getChannels($liveAuditGuildId))
                    ->filter(fn ($c) => in_array((int) ($c['type'] ?? -1), [0, 2, 5, 13, 15], true))
                    ->map(fn ($c) => [
                        'id' => (string) $c['id'],
                        'name' => (string) ($c['name'] ?? $c['id']),
                        'type' => (int) ($c['type'] ?? 0),
                    ])
                    ->values()
                    ->toArray();
            }, 'discord_live'),
            'initialTab' => $initialTab,
            'canManageLogs' => (bool) $request->user()?->isSuperAdmin(),
        ]);
    }

    public function sync(
        Request $request,
        DiscordRestService $discord,
        BotConfigService $botConfig,
        DepartemenContext $depContext
    ) {
        $validated = $request->validate([
            'guild_id' => ['nullable', 'string'],
            'scope' => ['nullable', 'in:all,audit,messages,members'],
        ]);

        $scope = (string) ($validated['scope'] ?? 'all');
        $guildId = !empty($validated['guild_id']) && $validated['guild_id'] !== 'ALL'
            ? trim((string) $validated['guild_id'])
            : $botConfig->resolveSelectedGuildId(null, $discord);

        if (!$discord->isConfigured()) {
            return back()->with('error', 'Discord Bot Token belum dikonfigurasi. Atur token di Bot Studio & Monitor.');
        }

        if (!$guildId) {
            return back()->with('error', 'Server Discord belum dipilih atau belum di-assign ke bot.');
        }

        $depId = $depContext->currentId();
        $guildName = DiscordGuild::withoutGlobalScope('departemen')
            ->where('discord_guilds_id', $guildId)
            ->value('name');
        if (!$guildName) {
            $guildName = $discord->getGuild($guildId)['name'] ?? "Server {$guildId}";
        }

        $counts = [
            'audit' => 0,
            'messages' => 0,
            'members' => 0,
            'skipped' => 0,
        ];
        $warnings = [];

        // ─── A) Native Discord Audit Logs ────────────────────────────────────
        if (in_array($scope, ['all', 'audit'], true)) {
            $entries = $discord->getGuildAuditLogs($guildId, 100, null, true);
            $auditErr = $discord->getLastError();
            if (empty($entries) && $auditErr) {
                $warnings[] = $auditErr;
            } else {
                $entryIds = collect($entries)->pluck('id')->filter()->values()->all();
                $existingAuditIds = $this->fetchExistingDetailKeys('discord_audit_entry_id', $entryIds, $depId);

                foreach (array_reverse($entries) as $entry) {
                    $entryId = (string) ($entry['id'] ?? '');
                    if ($entryId === '' || isset($existingAuditIds[$entryId])) {
                        $counts['skipped']++;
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
                            'guild_name' => $entry['guild_name'] ?? $guildName,
                            'reason' => $entry['reason'] ?? null,
                            'changes' => $entry['changes'] ?? [],
                            'options' => $entry['options'] ?? [],
                            'executor_username' => $executor['username'] ?? null,
                            'executor_avatar' => $executor['avatar'] ?? null,
                            'executor_is_bot' => (bool) ($executor['isBot'] ?? false),
                            'synced_via' => 'discord_rest_audit_log',
                        ],
                    ]);
                    $existingAuditIds[$entryId] = true;
                    $counts['audit']++;
                }
            }
        }

        // ─── B) Recent Channel Messages (up to 8 text channels × 15 msgs) ───
        if (in_array($scope, ['all', 'messages'], true)) {
            $channels = collect($discord->getChannels($guildId))
                ->filter(fn ($c) => in_array((int) ($c['type'] ?? -1), [0, 5], true))
                ->take(8)
                ->values();

            $collectedMsgs = [];
            foreach ($channels as $ch) {
                $chId = (string) ($ch['id'] ?? '');
                $chName = (string) ($ch['name'] ?? $chId);
                if ($chId === '') {
                    continue;
                }
                $msgs = $discord->getChannelMessages($chId, 15, true);
                foreach ($msgs as $m) {
                    $author = is_array($m['author'] ?? null) ? $m['author'] : [];
                    if (!empty($author['isBot'])) {
                        continue;
                    }
                    $content = trim((string) ($m['content'] ?? ''));
                    $attachments = is_array($m['attachments'] ?? null) ? $m['attachments'] : [];
                    if ($content === '' && count($attachments) === 0) {
                        continue;
                    }
                    $msgId = (string) ($m['id'] ?? '');
                    if ($msgId === '') {
                        continue;
                    }
                    $collectedMsgs[] = [
                        'id' => $msgId,
                        'channel_id' => $chId,
                        'channel_name' => $chName,
                        'content' => $content,
                        'attachments' => array_map(fn ($a) => [
                            'filename' => (string) ($a['name'] ?? 'file'),
                            'url' => (string) ($a['url'] ?? ''),
                            'content_type' => (string) ($a['contentType'] ?? ''),
                        ], $attachments),
                        'author' => $author,
                        'timestamp' => $m['timestamp'] ?? now()->toIso8601String(),
                    ];
                }
            }

            $msgIds = collect($collectedMsgs)->pluck('id')->all();
            $existingMsgIds = $this->fetchExistingDetailKeys('discord_message_id', $msgIds, $depId);

            foreach ($collectedMsgs as $cm) {
                if (isset($existingMsgIds[$cm['id']])) {
                    $counts['skipped']++;
                    continue;
                }
                $attachmentNames = array_filter(array_column($cm['attachments'], 'filename'));
                $summaryText = $cm['content'] !== ''
                    ? $cm['content']
                    : '[Attachment: ' . implode(', ', $attachmentNames) . ']';

                AuditLogger::record([
                    'source' => 'discord_server',
                    'action' => 'SERVER_MESSAGE_SENT',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($cm['author']['id'] ?? 'unknown'),
                    'username' => (string) ($cm['author']['displayName'] ?? $cm['author']['username'] ?? 'Member'),
                    'target_id' => $cm['id'],
                    'target_type' => 'message',
                    'target_name' => '#' . $cm['channel_name'],
                    'new_value' => $summaryText,
                    'status' => 'success',
                    'created_at' => $cm['timestamp'],
                    'global_departemen_id' => $depId,
                    'details' => [
                        'guild_id' => $guildId,
                        'guild_name' => $guildName,
                        'channel_id' => $cm['channel_id'],
                        'channel_name' => $cm['channel_name'],
                        'message_id' => $cm['id'],
                        'discord_message_id' => $cm['id'],
                        'author_username' => (string) ($cm['author']['username'] ?? ''),
                        'author_avatar' => $cm['author']['avatar'] ?? null,
                        'attachments' => $cm['attachments'],
                        'jump_url' => "https://discord.com/channels/{$guildId}/{$cm['channel_id']}/{$cm['id']}",
                        'synced_via' => 'discord_rest_messages',
                    ],
                ]);
                $existingMsgIds[$cm['id']] = true;
                $counts['messages']++;
            }
        }

        // ─── C) Recent Member Joins (latest 50 non-bot members) ──────────────
        if (in_array($scope, ['all', 'members'], true)) {
            $recentMembers = collect($discord->getAllMembers($guildId, 3, false))
                ->filter(fn ($m) => empty($m['isBot']) && !empty($m['id']) && !empty($m['joinedAt']))
                ->sortByDesc('joinedAt')
                ->take(50)
                ->values();

            $joinKeys = $recentMembers->map(fn ($m) => "{$guildId}:{$m['id']}")->all();
            $existingJoinKeys = $this->fetchExistingDetailKeys('discord_member_join_id', $joinKeys, $depId);

            foreach ($recentMembers->reverse() as $m) {
                $uid = (string) $m['id'];
                $joinKey = "{$guildId}:{$uid}";
                if (isset($existingJoinKeys[$joinKey])) {
                    $counts['skipped']++;
                    continue;
                }
                AuditLogger::record([
                    'source' => 'discord_server',
                    'action' => 'SERVER_MEMBER_JOINED',
                    'action_category' => 'MEMBERS',
                    'user_id' => $uid,
                    'username' => (string) ($m['displayName'] ?? $m['username'] ?? $uid),
                    'target_id' => $uid,
                    'target_type' => 'member',
                    'target_name' => (string) ($m['username'] ?? $uid),
                    'status' => 'success',
                    'created_at' => (string) $m['joinedAt'],
                    'global_departemen_id' => $depId,
                    'details' => [
                        'discord_member_join_id' => $joinKey,
                        'guild_id' => $guildId,
                        'guild_name' => $guildName,
                        'author_username' => (string) ($m['username'] ?? ''),
                        'author_avatar' => $m['avatar'] ?? null,
                        'account_created_at' => DiscordAuditActionMap::snowflakeToIso8601($uid),
                        'synced_via' => 'discord_rest_members',
                    ],
                ]);
                $existingJoinKeys[$joinKey] = true;
                $counts['members']++;
            }
        }

        AuditLogger::record([
            'action' => 'DISCORD_SERVER_ACTIVITY_SYNCED',
            'action_category' => 'DISCORD',
            'target_id' => $guildId,
            'target_type' => 'server',
            'target_name' => $guildName,
            'details' => [
                'guild_id' => $guildId,
                'scope' => $scope,
                'audit_synced' => $counts['audit'],
                'messages_synced' => $counts['messages'],
                'members_synced' => $counts['members'],
                'skipped_duplicates' => $counts['skipped'],
                'warnings' => $warnings,
            ],
            'status' => count($warnings) > 0 && ($counts['audit'] + $counts['messages'] + $counts['members']) === 0
                ? 'warning'
                : 'success',
            'global_departemen_id' => $depId,
        ]);

        if ($scope === 'audit' && count($warnings) > 0 && $counts['audit'] === 0) {
            return back()->with('error', implode(' ', $warnings));
        }

        $msg = "Sync selesai: {$counts['audit']} audit log, {$counts['messages']} pesan terbaru, {$counts['members']} member join tersimpan ({$counts['skipped']} duplikat dilewati).";
        if (count($warnings) > 0) {
            $msg .= ' Catatan: ' . implode(' ', $warnings);
        }

        return back()->with('success', $msg);
    }

    public function restartBot(BotProcessManager $processManager)
    {
        $res = $processManager->restart();

        if (!empty($res['ok'])) {
            return back()->with('success', '🔄 Bot Discord sedang di-restart dengan DiscordServerLogger terbaru! Tunggu ~5 detik lalu pantau aktivitas live.');
        }

        return back()->with('error', $res['message'] ?? 'Gagal me-restart Bot Discord.');
    }

    public function clear(Request $request)
    {
        if (!$request->user()?->isSuperAdmin()) {
            abort(403, 'Hanya Super Admin yang dapat membersihkan riwayat aktivitas server Discord.');
        }

        $guildId = trim((string) $request->input('guild_id', ''));
        $category = strtoupper(trim((string) $request->input('category', '')));

        $query = AuditLog::query()->whereRaw("details->>'source' = ?", ['discord_server']);
        if ($guildId !== '' && $guildId !== 'ALL') {
            $query->whereRaw("details->>'guild_id' = ?", [$guildId]);
        }
        if ($category !== '' && $category !== 'ALL') {
            $query->where('action_category', $category);
        }

        $deletedCount = $query->delete();

        AuditLogger::record([
            'action' => 'DISCORD_SERVER_LOGS_CLEARED',
            'action_category' => 'DISCORD',
            'target_type' => 'audit_log',
            'target_name' => $guildId !== '' && $guildId !== 'ALL' ? $guildId : 'ALL_SERVERS',
            'details' => [
                'guild_filter' => $guildId !== '' ? $guildId : 'ALL',
                'category_filter' => $category !== '' ? $category : 'ALL',
                'deleted_count' => $deletedCount,
            ],
            'status' => 'warning',
        ]);

        return back()->with('success', "Berhasil menghapus {$deletedCount} entri aktivitas server Discord.");
    }

    /**
     * Fetch existing values of a JSONB detail key in one parameterized query.
     *
     * @param  array<int, string>  $keys
     * @return array<string, int>
     */
    private function fetchExistingDetailKeys(string $jsonKey, array $keys, ?string $depId): array
    {
        if (empty($keys)) {
            return [];
        }

        $query = AuditLog::withoutGlobalScope('departemen')
            ->whereNotNull(DB::raw("details->>'{$jsonKey}'"))
            ->whereIn(DB::raw("details->>'{$jsonKey}'"), $keys);

        if ($depId) {
            $query->where('global_departemen_id', $depId);
        }

        return $query
            ->get(['details'])
            ->map(fn ($row) => (string) ($row->details[$jsonKey] ?? ''))
            ->filter()
            ->flip()
            ->all();
    }
}
