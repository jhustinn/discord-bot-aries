<?php

namespace App\Services\Discord;

use App\Models\DiscordEventHook;
use App\Models\DiscordEventHookLog;
use App\Models\GlobalDepartemen;
use App\Services\DepartemenContext;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class DiscordHookDispatcher
{
    public function __construct(
        private readonly DiscordRestService $discordRest
    ) {}

    /**
     * Dispatch all matching enabled hooks for an event inside a departemen/guild.
     *
     * @param  array<string, mixed>  $context
     * @return array<int, array<string, mixed>>
     */
    public function dispatch(string $eventType, array $context = [], ?string $departemenId = null, ?string $guildId = null): array
    {
        if (!$this->tablesReady()) {
            return [];
        }

        $depId = $departemenId ?: app(DepartemenContext::class)->currentId();
        if (!$depId) {
            return [];
        }

        $query = DiscordEventHook::withoutGlobalScope('departemen')
            ->where('global_departemen_id', $depId)
            ->where('event_type', $eventType)
            ->where('is_enabled', true);

        if ($guildId) {
            $query->where(function ($q) use ($guildId) {
                $q->whereNull('discord_guilds_id')
                    ->orWhere('discord_guilds_id', '')
                    ->orWhere('discord_guilds_id', $guildId);
            });
        }

        try {
            $hooks = $query->orderBy('created_at')->get();
        } catch (\Illuminate\Database\QueryException) {
            \Illuminate\Support\Facades\DB::reconnect();
            $hooks = $query->orderBy('created_at')->get();
        }
        if ($hooks->isEmpty()) {
            return [];
        }

        $dep = GlobalDepartemen::find($depId);
        $enriched = array_merge([
            'clan' => $dep?->clan_tag ?: ($dep?->code ?? 'ARIES'),
            'client_name' => $dep?->name ?? 'ARIES',
            'client_code' => $dep?->code ?? 'ARIES',
            'guild_id' => $guildId ?: ($context['guild_id'] ?? null),
            'timestamp' => now()->format('Y-m-d H:i:s'),
        ], $context);

        $results = [];
        foreach ($hooks as $hook) {
            if (!$this->matchesFilters($hook, $enriched)) {
                continue;
            }
            $results[] = $this->executeHook($hook, $enriched, false);
        }

        return $results;
    }

    /**
     * Run a single hook on-demand with realistic sample data from the Admin Panel.
     *
     * @param  array<string, mixed>  $sampleOverrides
     * @return array{ok:bool,status:string,http_status:?int,summary:string,duration_ms:int}
     */
    public function testHook(DiscordEventHook $hook, array $sampleOverrides = []): array
    {
        $dep = GlobalDepartemen::find($hook->global_departemen_id);
        $guildId = $hook->discord_guilds_id ?: $this->discordRest->getGuildId();

        $sample = array_merge([
            'user_id' => $sampleOverrides['user_id'] ?? '',
            'username' => $sampleOverrides['username'] ?? 'CommanderDemo',
            'display_name' => $sampleOverrides['display_name'] ?? 'Commander Demo',
            'avatar_url' => $sampleOverrides['avatar_url'] ?? 'https://cdn.discordapp.com/embed/avatars/0.png',
            'guild_id' => $guildId,
            'server_name' => $sampleOverrides['server_name'] ?? ($dep?->name ?? 'ARIES Discord Server'),
            'server_icon' => $sampleOverrides['server_icon'] ?? null,
            'member_count' => $sampleOverrides['member_count'] ?? 128,
            'channel_id' => $hook->channel_id,
            'channel_name' => $sampleOverrides['channel_name'] ?? 'welcome',
            'message' => $sampleOverrides['message'] ?? 'Halo semua, ini adalah pesan simulasi event hook!',
            'ticket_id' => 'TCK-DEMO-001',
            'player_name' => 'ADM_DEMO',
            'clan' => $dep?->clan_tag ?: ($dep?->code ?? 'ARIES'),
            'client_name' => $dep?->name ?? 'ARIES',
            'client_code' => $dep?->code ?? 'ARIES',
            'timestamp' => now()->format('Y-m-d H:i:s'),
            'is_test' => true,
        ], $sampleOverrides);

        return $this->executeHook($hook, $sample, true);
    }

    public static function currentCodeVersion(): string
    {
        $files = [
            app_path('Console/Commands/RunDiscordBot.php'),
            app_path('Services/Discord/DiscordHookDispatcher.php'),
            app_path('Services/Discord/DiscordServerLogger.php'),
            app_path('Services/Discord/ScheduledEventRunner.php'),
        ];
        $parts = [];
        foreach ($files as $f) {
            $parts[] = is_file($f) ? (string) filemtime($f) . ':' . (string) filesize($f) : '0';
        }
        return substr(md5(implode('|', $parts)), 0, 12);
    }

    /**
     * Execute one hook and persist its execution audit log.
     *
     * @param  array<string, mixed>  $ctx
     * @return array{ok:bool,status:string,http_status:?int,summary:string,duration_ms:int}
     */
    public function executeHook(DiscordEventHook $hook, array $ctx, bool $isTest = false): array
    {
        $started = microtime(true);
        $ok = false;
        $httpStatus = null;
        $target = null;
        $summary = '';
        $loggedPayload = [];

        try {
            $renderedText = $this->renderTemplate((string) ($hook->message_template ?? ''), $ctx);
            $guildId = $hook->discord_guilds_id ?: ($ctx['guild_id'] ?? null);

            $botConfig = app(BotConfigService::class);
            $prevOverrideBotId = $botConfig->getOverrideBotId();
            if ($guildId && BotConfigService::isValidSnowflake($guildId)) {
                $resolvedBotId = $botConfig->resolveBotIdForGuild((string) $guildId, $hook->global_departemen_id);
                if ($resolvedBotId !== null) {
                    $botConfig->setOverrideBotId($resolvedBotId);
                }
            }

            try {
                switch ($hook->action_type) {
                case 'send_embed':
                    $channelId = $hook->channel_id ?: ($ctx['channel_id'] ?? null);
                    $target = $channelId ? "#{$channelId}" : 'missing-channel';
                    if (!$channelId) {
                        throw new \RuntimeException('Target Channel ID belum dipilih pada hook ini.');
                    }

                    $embedCfg = $hook->embed_config ?? [];
                    $embed = [
                        'title' => $this->renderTemplate((string) ($embedCfg['title'] ?? $hook->name), $ctx),
                        'description' => $renderedText ?: 'Event triggered.',
                        'color' => $embedCfg['color'] ?? '#435ebe',
                    ];

                    if (!empty($embedCfg['footer'])) {
                        $embed['footer'] = $this->renderTemplate((string) $embedCfg['footer'], $ctx);
                    }
                    if (!empty($embedCfg['image_url'])) {
                        $embed['image'] = (string) $embedCfg['image_url'];
                    }

                    $thumbMode = $embedCfg['thumbnail_mode'] ?? 'user_avatar';
                    if ($thumbMode === 'user_avatar' && !empty($ctx['avatar_url'])) {
                        $embed['thumbnail'] = (string) $ctx['avatar_url'];
                    } elseif ($thumbMode === 'server_icon' && !empty($ctx['server_icon'])) {
                        $embed['thumbnail'] = (string) $ctx['server_icon'];
                    } elseif ($thumbMode === 'custom' && !empty($embedCfg['thumbnail_url'])) {
                        $embed['thumbnail'] = (string) $embedCfg['thumbnail_url'];
                    }

                    $payload = ['embed' => $embed];
                    if (!empty($embedCfg['mention_user'])) {
                        $uid = trim((string) ($ctx['user_id'] ?? ''));
                        if ($uid !== '' && preg_match('/^\d{15,22}$/', $uid)) {
                            $payload['content'] = "<@{$uid}>";
                        } elseif ($isTest) {
                            $payload['content'] = '**@' . ($ctx['display_name'] ?? 'CommanderDemo') . '** *(Test Preview)*';
                        }
                    }
                    $loggedPayload = $payload;

                    $sent = $this->discordRest->sendChannelMessage($channelId, $payload);
                    if (!$sent) {
                        throw new \RuntimeException($this->discordRest->getLastError() ?: 'Gagal mengirim embed ke channel Discord.');
                    }
                    $ok = true;
                    $summary = ($isTest ? '[TEST] ' : '') . "Embed terkirim ke channel {$target}.";
                    break;

                case 'send_message':
                    $channelId = $hook->channel_id ?: ($ctx['channel_id'] ?? null);
                    $target = $channelId ? "#{$channelId}" : 'missing-channel';
                    if (!$channelId) {
                        throw new \RuntimeException('Target Channel ID belum dipilih pada hook ini.');
                    }
                    $payload = ['content' => $renderedText ?: $hook->name];
                    $loggedPayload = $payload;

                    $sent = $this->discordRest->sendChannelMessage($channelId, $payload);
                    if (!$sent) {
                        throw new \RuntimeException($this->discordRest->getLastError() ?: 'Gagal mengirim pesan teks ke channel Discord.');
                    }
                    $ok = true;
                    $summary = ($isTest ? '[TEST] ' : '') . "Pesan teks terkirim ke channel {$target}.";
                    break;

                case 'send_dm':
                    $userId = (string) ($ctx['user_id'] ?? '');
                    $target = $userId ? "DM:{$userId}" : 'missing-user';
                    if (!$userId || $userId === '000000000000000001') {
                        if ($isTest) {
                            $ok = true;
                            $summary = '[TEST] Preview DM siap kirim (masukkan Discord User ID asli untuk test DM langsung): ' . mb_substr($renderedText, 0, 120);
                            $loggedPayload = ['content' => $renderedText];
                            break;
                        }
                        throw new \RuntimeException('Discord User ID tidak tersedia untuk mengirim DM.');
                    }
                    $payload = ['content' => $renderedText ?: $hook->name];
                    $loggedPayload = $payload;
                    $sent = $this->discordRest->sendDirectMessage($userId, $payload);
                    if (!$sent) {
                        throw new \RuntimeException($this->discordRest->getLastError() ?: 'Gagal mengirim DM ke user Discord (kemungkinan DM user tertutup).');
                    }
                    $ok = true;
                    $summary = ($isTest ? '[TEST] ' : '') . "DM terkirim ke {$target}.";
                    break;

                case 'assign_role':
                    $userId = (string) ($ctx['user_id'] ?? '');
                    $roleId = (string) ($hook->role_id ?? '');
                    $target = $roleId ? "@role:{$roleId}" : 'missing-role';
                    if (!$roleId) {
                        throw new \RuntimeException('Target Role Discord belum dipilih pada hook Auto-Role ini.');
                    }
                    if (!$userId || $userId === '000000000000000001') {
                        if ($isTest) {
                            $ok = true;
                            $summary = "[TEST] Auto-Role terkonfigurasi valid ({$target}). Akan otomatis diberikan saat member asli bergabung.";
                            $loggedPayload = ['role_id' => $roleId, 'guild_id' => $guildId];
                            break;
                        }
                        throw new \RuntimeException('Discord User ID tidak tersedia untuk assign role.');
                    }
                    $assigned = $this->discordRest->assignMemberRole($userId, $roleId, $guildId);
                    if (!$assigned) {
                        throw new \RuntimeException($this->discordRest->getLastError() ?: 'Gagal memberikan role Discord ke member.');
                    }
                    $ok = true;
                    $summary = ($isTest ? '[TEST] ' : '') . "Role {$target} berhasil diberikan ke user {$userId}.";
                    $loggedPayload = ['user_id' => $userId, 'role_id' => $roleId, 'guild_id' => $guildId];
                    break;

                case 'http_webhook':
                    $url = trim((string) ($hook->webhook_url ?? ''));
                    $target = $url ?: 'missing-url';
                    if (!$url || !filter_var($url, FILTER_VALIDATE_URL)) {
                        throw new \RuntimeException('Webhook URL tidak valid atau belum diisi.');
                    }

                    // Support both Discord native webhooks (content/embeds) and generic JSON webhooks (n8n/Zapier/custom)
                    $isDiscordWebhook = str_contains($url, 'discord.com/api/webhooks/') || str_contains($url, 'discordapp.com/api/webhooks/');
                    if ($isDiscordWebhook) {
                        $body = [
                            'content' => $renderedText ?: "[{$hook->event_type}] {$hook->name}",
                            'username' => $ctx['client_name'] ?? 'ARIES Bot',
                        ];
                    } else {
                        $body = [
                            'event' => $hook->event_type,
                            'hook_id' => $hook->discord_event_hooks_id,
                            'hook_name' => $hook->name,
                            'is_test' => $isTest,
                            'timestamp' => now()->toIso8601String(),
                            'client' => [
                                'id' => $hook->global_departemen_id,
                                'code' => $ctx['client_code'] ?? null,
                                'name' => $ctx['client_name'] ?? null,
                            ],
                            'message' => $renderedText,
                            'data' => [
                                'guild_id' => $guildId,
                                'server_name' => $ctx['server_name'] ?? null,
                                'member_count' => $ctx['member_count'] ?? null,
                                'user_id' => $ctx['user_id'] ?? null,
                                'username' => $ctx['username'] ?? null,
                                'display_name' => $ctx['display_name'] ?? null,
                                'avatar_url' => $ctx['avatar_url'] ?? null,
                                'channel_id' => $ctx['channel_id'] ?? null,
                                'channel_name' => $ctx['channel_name'] ?? null,
                                'message_content' => $ctx['message'] ?? null,
                                'ticket_id' => $ctx['ticket_id'] ?? null,
                                'player_name' => $ctx['player_name'] ?? null,
                            ],
                        ];
                    }

                    $loggedPayload = $body;
                    $jsonBody = json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';

                    $headers = [
                        'Content-Type' => 'application/json',
                        'X-ARIES-Event' => $hook->event_type,
                        'X-ARIES-Hook-Id' => $hook->discord_event_hooks_id,
                        'X-ARIES-Timestamp' => (string) time(),
                    ];

                    $secret = $hook->getWebhookSecret();
                    if ($secret) {
                        $headers['X-ARIES-Signature'] = 'sha256=' . hash_hmac('sha256', $jsonBody, $secret);
                    }

                    $response = Http::withHeaders($headers)
                        ->timeout(10)
                        ->withBody($jsonBody, 'application/json')
                        ->post($url);

                    $httpStatus = $response->status();
                    if (!$response->successful()) {
                        throw new \RuntimeException("Webhook endpoint returned HTTP {$httpStatus}: " . mb_substr($response->body(), 0, 200));
                    }

                    $ok = true;
                    $summary = ($isTest ? '[TEST] ' : '') . "HTTP {$httpStatus} OK terkirim ke {$url}";
                    break;

                default:
                    throw new \RuntimeException("Action type '{$hook->action_type}' tidak dikenal.");
            }
            } finally {
                $botConfig->setOverrideBotId($prevOverrideBotId);
            }
        } catch (\Throwable $e) {
            $ok = false;
            $summary = $e->getMessage();
            Log::warning('DiscordEventHook execution failed', [
                'hook_id' => $hook->discord_event_hooks_id,
                'event' => $hook->event_type,
                'error' => $e->getMessage(),
            ]);
        }

        $durationMs = (int) round((microtime(true) - $started) * 1000);

        $updateData = [
            'trigger_count' => $hook->trigger_count + 1,
            'last_triggered_at' => now(),
            'last_error' => $ok ? null : mb_substr($summary, 0, 500),
        ];
        DiscordEventHook::withoutGlobalScope('departemen')
            ->where('discord_event_hooks_id', $hook->discord_event_hooks_id)
            ->update($updateData);
        $hook->fill($updateData);

        DiscordEventHookLog::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $hook->global_departemen_id,
            'discord_event_hooks_id' => $hook->discord_event_hooks_id,
            'event_type' => $hook->event_type,
            'action_type' => $hook->action_type,
            'status' => $ok ? 'success' : 'failed',
            'http_status' => $httpStatus,
            'target' => $target ? mb_substr($target, 0, 250) : null,
            'summary' => mb_substr($summary, 0, 1000),
            'payload' => $loggedPayload,
            'duration_ms' => $durationMs,
            'created_at' => now(),
        ]);

        return [
            'ok' => $ok,
            'status' => $ok ? 'success' : 'failed',
            'http_status' => $httpStatus,
            'summary' => $summary,
            'duration_ms' => $durationMs,
        ];
    }

    /**
     * Evaluate optional keyword / channel filters (especially for `message_keyword`).
     *
     * @param  array<string, mixed>  $ctx
     */
    public function matchesFilters(DiscordEventHook $hook, array $ctx): bool
    {
        $filter = $hook->filter_config ?? [];

        if (!empty($filter['source_channel_id'])) {
            $incomingChannel = (string) ($ctx['channel_id'] ?? '');
            if ($incomingChannel !== '' && $incomingChannel !== (string) $filter['source_channel_id']) {
                return false;
            }
        }

        if (!empty($filter['channel_ids']) && is_array($filter['channel_ids'])) {
            $incomingChannel = (string) ($ctx['channel_id'] ?? '');
            if ($incomingChannel !== '' && !in_array($incomingChannel, $filter['channel_ids'], true)) {
                return false;
            }
        }

        if ($hook->event_type === 'message_reaction_add') {
            if (!empty($filter['message_id']) && (string) ($ctx['message_id'] ?? '') !== trim((string) $filter['message_id'])) {
                return false;
            }
            if (!empty($filter['emoji'])) {
                $targetEmoji = trim((string) $filter['emoji']);
                $incomingEmoji = trim((string) ($ctx['emoji'] ?? ''));
                $incomingEmojiId = trim((string) ($ctx['emoji_id'] ?? ''));
                if ($incomingEmoji !== $targetEmoji && $incomingEmojiId !== $targetEmoji && mb_strtolower($incomingEmoji) !== mb_strtolower($targetEmoji)) {
                    return false;
                }
            }
        }

        if (in_array($hook->event_type, ['voice_join', 'voice_leave'], true)) {
            if (!empty($filter['voice_channel_id'])) {
                $incomingVoice = (string) ($ctx['voice_channel_id'] ?? $ctx['channel_id'] ?? '');
                if ($incomingVoice !== (string) $filter['voice_channel_id']) {
                    return false;
                }
            }
        }

        if (in_array($hook->event_type, ['member_role_add', 'member_role_remove'], true)) {
            if (!empty($filter['trigger_role_id'])) {
                $incomingRole = (string) ($ctx['role_id'] ?? '');
                if ($incomingRole !== (string) $filter['trigger_role_id']) {
                    return false;
                }
            }
        }

        if ($hook->event_type === 'message_attachment') {
            $attType = (string) ($filter['attachment_type'] ?? 'any');
            if ($attType === 'image' && empty($ctx['has_image'])) {
                return false;
            }
        }

        if ($hook->event_type === 'message_keyword') {
            $rawKeywords = $filter['keywords'] ?? [];
            if (is_string($rawKeywords)) {
                $rawKeywords = array_filter(array_map('trim', explode(',', $rawKeywords)));
            }
            if (empty($rawKeywords)) {
                return false;
            }

            $content = mb_strtolower(trim((string) ($ctx['message'] ?? '')));
            if ($content === '') {
                return false;
            }

            $mode = $filter['match_mode'] ?? 'contains';
            foreach ($rawKeywords as $kw) {
                $needle = mb_strtolower(trim((string) $kw));
                if ($needle === '') {
                    continue;
                }
                if ($mode === 'exact' && $content === $needle) {
                    return true;
                }
                if ($mode === 'starts_with' && str_starts_with($content, $needle)) {
                    return true;
                }
                if ($mode === 'contains' && str_contains($content, $needle)) {
                    return true;
                }
            }

            return false;
        }

        return true;
    }

    /**
     * Interpolate template variables cleanly.
     *
     * @param  array<string, mixed>  $ctx
     */
    public function renderTemplate(string $template, array $ctx): string
    {
        if ($template === '') {
            return '';
        }

        $userId = (string) ($ctx['user_id'] ?? '');
        $username = (string) ($ctx['username'] ?? 'Member');
        $displayName = (string) ($ctx['display_name'] ?? $username);

        $replacements = [
            '{user}' => ($userId !== '' && preg_match('/^\d{15,22}$/', $userId)) ? "<@{$userId}>" : "**@{$displayName}**",
            '{username}' => $username,
            '{display_name}' => $displayName,
            '{user_id}' => $userId ?: 'TEST-USER',
            '{server}' => (string) ($ctx['server_name'] ?? 'Discord Server'),
            '{member_count}' => (string) ($ctx['member_count'] ?? '0'),
            '{clan}' => (string) ($ctx['clan'] ?? 'ARIES'),
            '{channel}' => !empty($ctx['channel_id']) ? "<#{$ctx['channel_id']}>" : ('#' . ($ctx['channel_name'] ?? 'general')),
            '{message}' => (string) ($ctx['message'] ?? ''),
            '{ticket_id}' => (string) ($ctx['ticket_id'] ?? ''),
            '{player_name}' => (string) ($ctx['player_name'] ?? ''),
            '{emoji}' => (string) ($ctx['emoji'] ?? ''),
            '{role_name}' => (string) ($ctx['role_name'] ?? ''),
            '{voice_channel}' => (string) ($ctx['voice_channel_name'] ?? $ctx['channel_name'] ?? ''),
            '{attachment_url}' => (string) ($ctx['attachment_url'] ?? ''),
            '{event_name}' => (string) ($ctx['event_name'] ?? ''),
            '{timestamp}' => (string) ($ctx['timestamp'] ?? now()->format('Y-m-d H:i:s')),
        ];

        // Allow arbitrary custom event payload keys like {tournament}, {amount}, {streamer}
        foreach ($ctx as $k => $v) {
            if (is_scalar($v) && !isset($replacements['{' . $k . '}'])) {
                $replacements['{' . $k . '}'] = (string) $v;
            }
        }

        return strtr($template, $replacements);
    }

    private function tablesReady(): bool
    {
        static $ready = false;
        if ($ready) {
            return true;
        }
        if (Schema::hasTable('discord.discord_event_hooks')) {
            $ready = true;
            return true;
        }
        return false;
    }
}
