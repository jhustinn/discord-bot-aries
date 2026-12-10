<?php

namespace App\Services\Discord;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;

class DiscordRestService
{
    private const API_BASE = 'https://discord.com/api/v10';
    private ?string $lastError = null;

    public function __construct(private BotConfigService $botConfig)
    {
    }

    public function getLastError(): ?string
    {
        return $this->lastError;
    }

    private function setError(?string $error): void
    {
        $this->lastError = $error;
    }

    private function token(): string
    {
        return (string) ($this->botConfig->get('discord_token') ?? '');
    }

    private function client(array $extraHeaders = [])
    {
        return Http::baseUrl(self::API_BASE)
            ->withHeaders(array_merge([
                'Authorization' => 'Bot ' . $this->token(),
                'User-Agent' => 'AriesMWBot (Laravel 13, 2.0)',
            ], $extraHeaders))
            ->timeout(15);
    }

    public function isConfigured(): bool
    {
        return !empty($this->token());
    }

    private function cacheKey(string $base): string
    {
        return $base . '_' . $this->botConfig->activeBotCacheSuffix();
    }

    /**
     * Fetch all guilds the bot currently belongs to (never caches empty/error responses).
     */
    public function getBotGuilds(bool $forceRefresh = false): array
    {
        if (!$this->isConfigured()) {
            $this->setError('Discord Bot Token belum dikonfigurasi. Atur token di halaman Bot Monitor.');
            return [];
        }

        $key = $this->cacheKey('discord_bot_guilds');
        if (!$forceRefresh) {
            $cached = Cache::get($key);
            if (is_array($cached) && count($cached) > 0) {
                return $cached;
            }
        }

        try {
            $res = $this->client()->get('/users/@me/guilds');
            if (!$res->successful()) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $this->setError("Discord API gagal mengambil daftar server (/users/@me/guilds): {$msg}");
                Log::warning('Discord getBotGuilds failed', ['status' => $res->status(), 'body' => $res->body()]);
                return [];
            }

            $guilds = collect($res->json())->map(fn ($g) => [
                'id' => (string) ($g['id'] ?? ''),
                'name' => (string) ($g['name'] ?? 'Unknown Server'),
                'icon' => !empty($g['icon'])
                    ? "https://cdn.discordapp.com/icons/{$g['id']}/{$g['icon']}.png?size=128"
                    : null,
                'owner' => (bool) ($g['owner'] ?? false),
            ])->filter(fn ($g) => $g['id'] !== '')->values()->toArray();

            if (count($guilds) > 0) {
                Cache::put($key, $guilds, 120);
            } else {
                $this->setError('Bot berhasil login, tetapi belum berada di server Discord mana pun. Invite bot ke server Anda terlebih dahulu.');
            }

            return $guilds;
        } catch (\Throwable $e) {
            $this->setError('Gagal menghubungi Discord API: ' . $e->getMessage());
            Log::warning('Discord getBotGuilds exception', ['error' => $e->getMessage()]);
            return [];
        }
    }

    public function getGuildId(): ?string
    {
        $configured = $this->botConfig->get('guild_id');
        if (BotConfigService::isValidSnowflake($configured)) {
            return trim((string) $configured);
        }

        $key = $this->cacheKey('discord_default_guild_id');
        $cached = Cache::get($key);
        if (BotConfigService::isValidSnowflake($cached)) {
            return trim((string) $cached);
        }

        $guilds = $this->getBotGuilds();
        if (!empty($guilds[0]['id']) && BotConfigService::isValidSnowflake($guilds[0]['id'])) {
            $id = trim((string) $guilds[0]['id']);
            Cache::put($key, $id, 300);
            return $id;
        }

        return null;
    }

    public function getBotUser(): ?array
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $key = $this->cacheKey('discord_bot_user');
        $cached = Cache::get($key);
        if (is_array($cached) && !empty($cached['id'])) {
            return $cached;
        }

        try {
            $res = $this->client()->get('/users/@me');
            if ($res->successful()) {
                $data = $res->json();
                if (is_array($data) && !empty($data['id'])) {
                    Cache::put($key, $data, 120);
                    // Persist application/bot ID on active BotSetting if empty
                    $botSetting = $this->botConfig->current();
                    if ($botSetting && empty($botSetting->discord_application_id)) {
                        $botSetting->update(['discord_application_id' => (string) $data['id']]);
                    }
                    return $data;
                }
            } else {
                $this->setError("Discord Token ditolak (HTTP {$res->status()}): " . ($res->json('message') ?? 'Unauthorized'));
            }
        } catch (\Throwable $e) {
            $this->setError('Gagal menghubungi Discord API: ' . $e->getMessage());
        }

        return null;
    }

    public function getGuild(?string $guildId = null): ?array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return null;
        }

        $res = $this->client()->get("/guilds/{$guildId}", ['with_counts' => 'true']);
        if (!$res->successful()) {
            return null;
        }

        $g = $res->json();
        return [
            'id' => $g['id'] ?? $guildId,
            'name' => $g['name'] ?? 'Unknown Server',
            'icon' => !empty($g['icon'])
                ? "https://cdn.discordapp.com/icons/{$g['id']}/{$g['icon']}.png?size=256"
                : null,
            'memberCount' => $g['approximate_member_count'] ?? 0,
            'onlineCount' => $g['approximate_presence_count'] ?? 0,
            'ownerId' => $g['owner_id'] ?? null,
        ];
    }

    public static function intToHexColor(?int $color): string
    {
        if (!$color) {
            return '#99AAB5';
        }
        return sprintf('#%06X', $color);
    }

    public static function hexToIntColor(?string $hex): int
    {
        if (!$hex) {
            return 0;
        }
        $clean = ltrim(trim($hex), '#');
        return ctype_xdigit($clean) ? hexdec($clean) : 0;
    }

    public static function avatarUrl(array $user, ?string $guildId = null, ?string $memberAvatar = null): string
    {
        $id = $user['id'] ?? '0';
        if ($guildId && $memberAvatar) {
            return "https://cdn.discordapp.com/guilds/{$guildId}/users/{$id}/avatars/{$memberAvatar}.png?size=128";
        }
        if (!empty($user['avatar'])) {
            return "https://cdn.discordapp.com/avatars/{$id}/{$user['avatar']}.png?size=128";
        }
        $index = is_numeric($id) ? ((int) substr($id, -2) % 5) : 0;
        return "https://cdn.discordapp.com/embed/avatars/{$index}.png";
    }

    // â”€â”€â”€ ROLES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    public function getRoles(?string $guildId = null): array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            $this->setError('Discord Bot Token atau Server (Guild) ID belum dikonfigurasi.');
            return [];
        }

        try {
            $res = $this->client()->get("/guilds/{$guildId}/roles");
            if (!$res->successful()) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $this->setError("Gagal mengambil role dari Discord (/guilds/{$guildId}/roles): {$msg}");
                Log::warning('Discord getRoles failed', ['status' => $res->status(), 'body' => $res->body()]);
                return [];
            }

            $roles = collect($res->json())
                ->sortByDesc('position')
                ->values()
                ->map(fn ($r) => [
                    'id' => (string) $r['id'],
                    'name' => $r['name'],
                    'color' => self::intToHexColor($r['color'] ?? 0),
                    'position' => (int) ($r['position'] ?? 0),
                    'hoist' => (bool) ($r['hoist'] ?? false),
                    'mentionable' => (bool) ($r['mentionable'] ?? false),
                    'managed' => (bool) ($r['managed'] ?? false),
                    'permissions' => (string) ($r['permissions'] ?? '0'),
                ])
                ->toArray();

            return $roles;
        } catch (\Throwable $e) {
            $this->setError('Gagal menghubungi Discord API saat mengambil roles: ' . $e->getMessage());
            Log::error('Discord getRoles exception', ['error' => $e->getMessage()]);
            return [];
        }
    }

    public function createRole(array $data, ?string $guildId = null): ?array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            $this->setError('Discord Bot Token atau Guild ID belum dikonfigurasi.');
            return null;
        }

        $payload = [
            'name' => $data['name'],
            'color' => self::hexToIntColor($data['color'] ?? '#99AAB5'),
            'hoist' => (bool) ($data['hoist'] ?? false),
            'mentionable' => (bool) ($data['mentionable'] ?? false),
        ];

        try {
            $res = $this->client()->post("/guilds/{$guildId}/roles", $payload);
            if (!$res->successful()) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $hint = $res->status() === 403 ? ' (Pastikan role Bot di Discord memiliki izin Manage Roles / Administrator)' : '';
                $this->setError("Gagal membuat role '{$data['name']}' di Discord: {$msg}{$hint}");
                Log::warning('Discord createRole failed', ['status' => $res->status(), 'body' => $res->body()]);
                return null;
            }

            $r = $res->json();
            return [
                'id' => (string) $r['id'],
                'name' => $r['name'],
                'color' => self::intToHexColor($r['color'] ?? 0),
                'position' => (int) ($r['position'] ?? 0),
            ];
        } catch (\Throwable $e) {
            $this->setError("Error koneksi saat membuat role '{$data['name']}': " . $e->getMessage());
            Log::error('Discord createRole exception', ['error' => $e->getMessage()]);
            return null;
        }
    }

    public function updateRole(string $roleId, array $data, ?string $guildId = null): ?array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return null;
        }

        $payload = [];
        if (isset($data['name'])) {
            $payload['name'] = $data['name'];
        }
        if (isset($data['color'])) {
            $payload['color'] = self::hexToIntColor($data['color']);
        }
        if (isset($data['hoist'])) {
            $payload['hoist'] = (bool) $data['hoist'];
        }
        if (isset($data['mentionable'])) {
            $payload['mentionable'] = (bool) $data['mentionable'];
        }

        try {
            $res = $this->client()->patch("/guilds/{$guildId}/roles/{$roleId}", $payload);
            if (!$res->successful()) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $this->setError("Gagal memperbarui role di Discord: {$msg}");
                Log::warning('Discord updateRole failed', ['status' => $res->status(), 'body' => $res->body()]);
                return null;
            }

            return $res->json();
        } catch (\Throwable $e) {
            $this->setError('Error koneksi saat update role di Discord: ' . $e->getMessage());
            Log::error('Discord updateRole exception', ['error' => $e->getMessage()]);
            return null;
        }
    }

    public function deleteRole(string $roleId, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }

        try {
            $res = $this->client()->delete("/guilds/{$guildId}/roles/{$roleId}");
            if (!$res->successful() && $res->status() !== 404) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $this->setError("Gagal menghapus role di Discord: {$msg}");
                return false;
            }
            return true;
        } catch (\Throwable $e) {
            $this->setError('Error koneksi saat hapus role di Discord: ' . $e->getMessage());
            return false;
        }
    }

    // â”€â”€â”€ MEMBERS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    public function getMembers(int $limit = 1000, ?string $guildId = null, ?string $after = null): array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return [];
        }

        $rolesById = collect($this->getRoles($guildId))->keyBy('id');

        $params = ['limit' => min(max($limit, 1), 1000)];
        if ($after !== null && $after !== '') {
            $params['after'] = $after;
        }

        $res = $this->client()->get("/guilds/{$guildId}/members", $params);
        if (!$res->successful()) {
            $msg = $res->json('message') ?? "HTTP {$res->status()}";
            $hint = $res->status() === 403 ? ' (Pastikan Server Members Intent aktif di Discord Developer Portal → Bot)' : '';
            $this->setError("Discord API gagal mengambil member (/guilds/{$guildId}/members): {$msg}{$hint}");
            Log::warning('Discord getMembers failed', ['status' => $res->status(), 'body' => $res->body()]);
            return [];
        }

        return collect($res->json())->map(function ($m) use ($guildId, $rolesById) {
            $user = $m['user'] ?? [];
            $roleIds = $m['roles'] ?? [];
            $mappedRoles = collect($roleIds)
                ->map(fn ($rid) => $rolesById->get((string) $rid))
                ->filter()
                ->values()
                ->map(fn ($r) => [
                    'id' => $r['id'],
                    'name' => $r['name'],
                    'color' => $r['color'],
                ])
                ->toArray();

            return [
                'id' => (string) ($user['id'] ?? ''),
                'username' => $user['username'] ?? 'unknown',
                'displayName' => $m['nick'] ?? $user['global_name'] ?? $user['username'] ?? 'Unknown',
                'avatar' => self::avatarUrl($user, $guildId, $m['avatar'] ?? null),
                'joinedAt' => $m['joined_at'] ?? null,
                'roles' => $mappedRoles,
                'isBot' => (bool) ($user['bot'] ?? false),
                'timedOutUntil' => $m['communication_disabled_until'] ?? null,
            ];
        })->values()->toArray();
    }

    /**
     * Fetch ALL guild members using Discord cursor pagination (?limit=1000&after={lastId}).
     */
    public function getAllMembers(?string $guildId = null, int $maxPages = 20): array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return [];
        }

        $all = [];
        $after = null;

        for ($page = 0; $page < $maxPages; $page++) {
            $batch = $this->getMembers(1000, $guildId, $after);
            if (empty($batch)) {
                break;
            }

            foreach ($batch as $m) {
                if (!empty($m['id'])) {
                    $all[$m['id']] = $m;
                }
            }

            if (count($batch) < 1000) {
                break;
            }

            $last = end($batch);
            $after = $last['id'] ?? null;
            if (!$after) {
                break;
            }
        }

        return array_values($all);
    }

    public function assignMemberRole(string $userId, string $roleId, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $res = $this->client()->put("/guilds/{$guildId}/members/{$userId}/roles/{$roleId}");
        return $res->successful();
    }

    public function removeMemberRole(string $userId, string $roleId, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $res = $this->client()->delete("/guilds/{$guildId}/members/{$userId}/roles/{$roleId}");
        return $res->successful();
    }

    public function setMemberNickname(string $userId, ?string $nickname, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $res = $this->client()->patch("/guilds/{$guildId}/members/{$userId}", [
            'nick' => $nickname ?: null,
        ]);
        return $res->successful();
    }

    public function timeoutMember(string $userId, ?int $durationMinutes, ?string $reason = null, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $until = $durationMinutes && $durationMinutes > 0
            ? now()->addMinutes($durationMinutes)->toIso8601String()
            : null;

        $headers = $reason ? ['X-Audit-Log-Reason' => rawurlencode($reason)] : [];
        $res = $this->client($headers)->patch("/guilds/{$guildId}/members/{$userId}", [
            'communication_disabled_until' => $until,
        ]);
        return $res->successful();
    }

    public function kickMember(string $userId, ?string $reason = null, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $headers = $reason ? ['X-Audit-Log-Reason' => rawurlencode($reason)] : [];
        $res = $this->client($headers)->delete("/guilds/{$guildId}/members/{$userId}");
        return $res->successful();
    }

    public function banMember(string $userId, ?string $reason = null, ?string $guildId = null): bool
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return false;
        }
        $headers = $reason ? ['X-Audit-Log-Reason' => rawurlencode($reason)] : [];
        $res = $this->client($headers)->put("/guilds/{$guildId}/bans/{$userId}", [
            'delete_message_seconds' => 0,
        ]);
        return $res->successful();
    }

    // â”€â”€â”€ CHANNELS & MESSAGES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    public function getChannels(?string $guildId = null): array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$this->isConfigured()) {
            $this->setError('Discord Bot Token belum dikonfigurasi.');
            return [];
        }
        if (!$guildId) {
            if (!$this->lastError) {
                $this->setError('Server Discord (Guild ID) belum terdeteksi. Pastikan bot sudah di-invite ke server Discord Anda.');
            }
            return [];
        }

        try {
            $res = $this->client()->get("/guilds/{$guildId}/channels");
            if (!$res->successful()) {
                $msg = $res->json('message') ?? "HTTP {$res->status()}";
                $code = $res->json('code');
                $this->setError("Gagal memuat channel untuk Guild ID {$guildId} (HTTP {$res->status()}" . ($code ? " / Code {$code}" : '') . "): {$msg}");
                Log::warning('Discord getChannels failed', [
                    'guild_id' => $guildId,
                    'status' => $res->status(),
                    'body' => $res->body(),
                ]);
                return [];
            }

            $raw = collect($res->json());
            $parents = $raw->where('type', 4)->keyBy('id');

            return $raw->sortBy('position')->values()->map(function ($c) use ($parents) {
                $parentId = $c['parent_id'] ?? null;
                return [
                    'id' => (string) $c['id'],
                    'name' => $c['name'] ?? '',
                    'type' => (int) ($c['type'] ?? 0),
                    'parentId' => $parentId ? (string) $parentId : null,
                    'parent' => $parentId && $parents->has($parentId) ? $parents->get($parentId)['name'] : null,
                    'position' => (int) ($c['position'] ?? 0),
                    'topic' => $c['topic'] ?? '',
                    'rateLimitPerUser' => (int) ($c['rate_limit_per_user'] ?? 0),
                    'permissionOverwrites' => $c['permission_overwrites'] ?? [],
                ];
            })->toArray();
        } catch (\Throwable $e) {
            $this->setError('Koneksi ke Discord API gagal saat memuat channel: ' . $e->getMessage());
            Log::warning('Discord getChannels exception', ['guild_id' => $guildId, 'error' => $e->getMessage()]);
            return [];
        }
    }

    public function createChannel(array $data, ?string $guildId = null): ?array
    {
        $guildId = $guildId ?: $this->getGuildId();
        if (!$guildId || !$this->isConfigured()) {
            return null;
        }

        $payload = [
            'name' => $data['name'],
            'type' => (int) ($data['type'] ?? 0),
        ];
        if (!empty($data['parentId'])) {
            $payload['parent_id'] = $data['parentId'];
        }
        if (isset($data['topic']) && $data['topic'] !== '') {
            $payload['topic'] = $data['topic'];
        }
        if (!empty($data['permission_overwrites'])) {
            $payload['permission_overwrites'] = $data['permission_overwrites'];
        }

        $res = $this->client()->post("/guilds/{$guildId}/channels", $payload);
        return $res->successful() ? $res->json() : null;
    }

    public function updateChannel(string $channelId, array $data): ?array
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $payload = [];
        if (isset($data['name'])) $payload['name'] = $data['name'];
        if (array_key_exists('topic', $data)) $payload['topic'] = $data['topic'];
        if (isset($data['rateLimitPerUser'])) $payload['rate_limit_per_user'] = (int) $data['rateLimitPerUser'];
        if (array_key_exists('parentId', $data)) $payload['parent_id'] = $data['parentId'] ?: null;
        if (isset($data['permission_overwrites'])) $payload['permission_overwrites'] = $data['permission_overwrites'];

        $res = $this->client()->patch("/channels/{$channelId}", $payload);
        return $res->successful() ? $res->json() : null;
    }

    public function deleteChannel(string $channelId): bool
    {
        if (!$this->isConfigured()) {
            return false;
        }
        $res = $this->client()->delete("/channels/{$channelId}");
        return $res->successful() || $res->status() === 404;
    }

    public function getChannelMessages(string $channelId, int $limit = 50): array
    {
        if (!$this->isConfigured()) {
            return [];
        }

        $res = $this->client()->get("/channels/{$channelId}/messages", [
            'limit' => min(max($limit, 1), 100),
        ]);
        if (!$res->successful()) {
            return [];
        }

        return collect($res->json())
            ->reverse()
            ->values()
            ->map(function ($m) {
                $author = $m['author'] ?? [];
                return [
                    'id' => (string) $m['id'],
                    'content' => $m['content'] ?? '',
                    'author' => [
                        'id' => (string) ($author['id'] ?? ''),
                        'username' => $author['username'] ?? 'unknown',
                        'displayName' => $author['global_name'] ?? $author['username'] ?? 'Unknown',
                        'avatar' => self::avatarUrl($author),
                        'isBot' => (bool) ($author['bot'] ?? false),
                    ],
                    'timestamp' => $m['timestamp'] ?? now()->toIso8601String(),
                    'attachments' => collect($m['attachments'] ?? [])->map(fn ($a) => [
                        'id' => (string) ($a['id'] ?? ''),
                        'name' => $a['filename'] ?? 'file',
                        'url' => $a['url'] ?? '',
                        'contentType' => $a['content_type'] ?? '',
                        'size' => (int) ($a['size'] ?? 0),
                    ])->toArray(),
                    'embeds' => collect($m['embeds'] ?? [])->map(fn ($e) => [
                        'title' => $e['title'] ?? null,
                        'description' => $e['description'] ?? null,
                        'color' => isset($e['color']) ? self::intToHexColor((int) $e['color']) : null,
                        'fields' => $e['fields'] ?? [],
                        'footer' => $e['footer']['text'] ?? null,
                        'image' => $e['image']['url'] ?? null,
                    ])->toArray(),
                ];
            })->toArray();
    }

    public function sendChannelMessage(string $channelId, array $payload): ?array
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $body = [];
        if (!empty($payload['content'])) {
            $body['content'] = (string) $payload['content'];
        }
        if (!empty($payload['embed']) && is_array($payload['embed'])) {
            $e = $payload['embed'];
            $embedObj = [];
            if (!empty($e['title'])) $embedObj['title'] = $e['title'];
            if (!empty($e['description'])) $embedObj['description'] = $e['description'];
            if (!empty($e['color'])) $embedObj['color'] = is_int($e['color']) ? $e['color'] : self::hexToIntColor($e['color']);
            if (!empty($e['url'])) $embedObj['url'] = $e['url'];
            if (!empty($e['image'])) $embedObj['image'] = is_array($e['image']) ? $e['image'] : ['url' => $e['image']];
            if (!empty($e['thumbnail'])) $embedObj['thumbnail'] = is_array($e['thumbnail']) ? $e['thumbnail'] : ['url' => $e['thumbnail']];
            if (!empty($e['footer'])) $embedObj['footer'] = is_array($e['footer']) ? $e['footer'] : ['text' => $e['footer']];
            if (!empty($e['fields'])) $embedObj['fields'] = $e['fields'];
            $embedObj['timestamp'] = now()->toIso8601String();
            $body['embeds'] = [$embedObj];
        }
        if (!empty($payload['embeds'])) {
            $body['embeds'] = $payload['embeds'];
        }

        $res = $this->client()->post("/channels/{$channelId}/messages", $body);
        if (!$res->successful()) {
            Log::warning('Discord sendChannelMessage failed', ['status' => $res->status(), 'body' => $res->body()]);
            return null;
        }
        return $res->json();
    }

    public function deleteChannelMessage(string $channelId, string $messageId): bool
    {
        if (!$this->isConfigured()) {
            return false;
        }
        $res = $this->client()->delete("/channels/{$channelId}/messages/{$messageId}");
        return $res->successful() || $res->status() === 404;
    }

    public function purgeChannelMessages(string $channelId, int $count = 10): int
    {
        if (!$this->isConfigured()) {
            return 0;
        }

        $count = min(max($count, 1), 100);
        $messages = $this->client()->get("/channels/{$channelId}/messages", ['limit' => $count]);
        if (!$messages->successful()) {
            return 0;
        }

        $twoWeeksAgo = now()->subDays(14);
        $ids = collect($messages->json())
            ->filter(fn ($m) => isset($m['timestamp']) && \Carbon\Carbon::parse($m['timestamp'])->gt($twoWeeksAgo))
            ->pluck('id')
            ->values()
            ->toArray();

        if (count($ids) === 0) {
            return 0;
        }
        if (count($ids) === 1) {
            $this->deleteChannelMessage($channelId, $ids[0]);
            return 1;
        }

        $res = $this->client()->post("/channels/{$channelId}/messages/bulk-delete", [
            'messages' => $ids,
        ]);

        return $res->successful() ? count($ids) : 0;
    }

    // â”€â”€â”€ BOT STATUS / MONITOR â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    // ─── BOT STATUS / MONITOR & COMMAND SYNC ─────────────────────────────────

    public function testConnection(): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'message' => 'Discord Bot Token belum dikonfigurasi.'];
        }

        Cache::forget('discord_bot_user');
        Cache::forget('discord_default_guild_id');

        $res = $this->client()->get('/users/@me');
        if (!$res->successful()) {
            return [
                'ok' => false,
                'message' => "Token ditolak oleh Discord API (HTTP {$res->status()}). Periksa kembali Discord Bot Token Anda.",
            ];
        }

        $bot = $res->json();
        $guild = $this->getGuild();
        $tag = ($bot['username'] ?? 'Bot') . '#' . ($bot['discriminator'] ?? '0000');

        return [
            'ok' => true,
            'bot' => $tag,
            'guild' => $guild['name'] ?? 'Tidak ditemukan (pastikan bot sudah di-invite ke server)',
            'message' => "Koneksi Discord REST berhasil! Bot: {$tag}" . ($guild ? " • Server: {$guild['name']}" : ''),
        ];
    }

    public function getApplicationInfo(): ?array
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $key = $this->cacheKey('discord_application_info');
        $cached = Cache::get($key);
        if (is_array($cached) && !empty($cached['id'])) {
            return $cached;
        }

        try {
            $res = $this->client()->get('/applications/@me');
            if (!$res->successful()) {
                return null;
            }
            $data = $res->json();
            if (is_array($data) && !empty($data['id'])) {
                Cache::put($key, $data, 120);
                return $data;
            }
            return null;
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Update live Discord Bot Profile: username, avatar (logo), banner via PATCH /users/@me
     * and application description (bio) via PATCH /applications/@me.
     */
    public function updateBotProfile(array $payload): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'message' => 'Discord Bot Token belum dikonfigurasi.'];
        }

        $errors = [];
        $updatedParts = [];

        // 1. Update Bot User (username, avatar, banner) via PATCH /users/@me
        $userPatch = [];
        $currentBot = $this->getBotUser();

        if (isset($payload['username']) && trim((string) $payload['username']) !== '') {
            $newName = trim((string) $payload['username']);
            if (!$currentBot || ($currentBot['username'] ?? '') !== $newName) {
                $userPatch['username'] = $newName;
            }
        }
        if (array_key_exists('avatar_data_uri', $payload)) {
            $userPatch['avatar'] = $payload['avatar_data_uri']; // base64 data URI or null
        }
        if (array_key_exists('banner_data_uri', $payload)) {
            $userPatch['banner'] = $payload['banner_data_uri']; // base64 data URI or null
        }

        if (!empty($userPatch)) {
            try {
                $res = $this->client()->timeout(30)->patch('/users/@me', $userPatch);
                if ($res->successful()) {
                    $updatedParts[] = 'Profil Bot (Nama/Logo/Banner)';
                    $this->botConfig->clearDiscordCache();
                } else {
                    $msg = $res->json('message') ?? "HTTP {$res->status()}";
                    $detail = '';
                    $errObj = $res->json('errors');
                    if (is_array($errObj)) {
                        $detail = ' — ' . json_encode($errObj);
                    }
                    $errors[] = "Gagal update profil bot (/users/@me): {$msg}{$detail}";
                    Log::warning('Discord updateBotProfile /users/@me failed', ['status' => $res->status(), 'body' => $res->body()]);
                }
            } catch (\Throwable $e) {
                $errors[] = 'Gagal menghubungi Discord API (/users/@me): ' . $e->getMessage();
                Log::error('Discord updateBotProfile /users/@me exception', ['error' => $e->getMessage()]);
            }
        }

        // 2. Update Application Description / Bio via PATCH /applications/@me
        if (array_key_exists('description', $payload)) {
            try {
                $appPatch = ['description' => mb_substr((string) ($payload['description'] ?? ''), 0, 400)];
                $resApp = $this->client()->timeout(20)->patch('/applications/@me', $appPatch);
                if ($resApp->successful()) {
                    $updatedParts[] = 'Deskripsi / Bio Bot';
                    $this->botConfig->clearDiscordCache();
                } else {
                    $msg = $resApp->json('message') ?? "HTTP {$resApp->status()}";
                    $errors[] = "Gagal update deskripsi (/applications/@me): {$msg}";
                    Log::warning('Discord updateBotProfile /applications/@me failed', ['status' => $resApp->status(), 'body' => $resApp->body()]);
                }
            } catch (\Throwable $e) {
                $errors[] = 'Gagal menghubungi Discord API (/applications/@me): ' . $e->getMessage();
                Log::error('Discord updateBotProfile /applications/@me exception', ['error' => $e->getMessage()]);
            }
        }

        if (!empty($errors)) {
            return [
                'ok' => false,
                'message' => implode(' | ', $errors),
            ];
        }

        $msg = !empty($updatedParts)
            ? 'Berhasil memperbarui ' . implode(' & ', $updatedParts) . ' di Discord!'
            : 'Pengaturan profil & status bot berhasil disimpan.';

        return ['ok' => true, 'message' => $msg];
    }

    public function registerSlashCommands(?string $guildId = null): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'message' => 'Discord Bot Token belum dikonfigurasi.'];
        }

        $bot = $this->getBotUser();
        $appId = $bot['id'] ?? null;

        if (!$appId) {
            return ['ok' => false, 'message' => 'Gagal mendeteksi Application ID bot.'];
        }

        // Resolve target guild IDs: explicit single guild, OR all active assigned servers of this bot, OR fallback guildId
        $targetGuildIds = [];
        if ($guildId && BotConfigService::isValidSnowflake($guildId)) {
            $targetGuildIds = [$guildId];
        } else {
            $activeBot = $this->botConfig->current();
            if ($activeBot) {
                $assignedIds = \App\Models\DiscordBotServer::where('discord_bot_settings_id', $activeBot->discord_bot_settings_id)
                    ->where('is_active', true)
                    ->pluck('discord_guilds_id')
                    ->filter(fn ($id) => BotConfigService::isValidSnowflake($id))
                    ->values()
                    ->all();
                if (!empty($assignedIds)) {
                    $targetGuildIds = $assignedIds;
                }
            }
            if (empty($targetGuildIds)) {
                $fallback = $this->getGuildId();
                if ($fallback) {
                    $targetGuildIds = [$fallback];
                }
            }
        }

        if (empty($targetGuildIds)) {
            return ['ok' => false, 'message' => 'Belum ada Server (Guild) Discord yang di-assign ke bot ini.'];
        }

        $depId = app(\App\Services\DepartemenContext::class)->currentId();
        if ($depId) {
            \App\Models\DiscordBotCommand::ensureDefaultsForDepartemen($depId);
        }

        $dbCommands = \App\Models\DiscordBotCommand::where('is_enabled', true)
            ->orderBy('is_builtin', 'desc')
            ->orderBy('name')
            ->get();

        $commands = $dbCommands->map(fn ($cmd) => $cmd->toDiscordPayload())->values()->toArray();

        $okCount = 0;
        $errors = [];
        foreach ($targetGuildIds as $gid) {
            try {
                $res = $this->client()->put("/applications/{$appId}/guilds/{$gid}/commands", $commands);
                if ($res->successful()) {
                    $okCount++;
                } else {
                    $errMsg = $res->json('message') ?? "HTTP {$res->status()}";
                    $errors[] = "Server {$gid}: {$errMsg}";
                }
            } catch (\Throwable $e) {
                $errors[] = "Server {$gid}: {$e->getMessage()}";
            }
        }

        if ($okCount === 0) {
            return [
                'ok' => false,
                'message' => 'Gagal sinkronisasi slash commands: ' . implode(' | ', $errors),
            ];
        }

        $msg = 'Berhasil mendaftarkan ' . count($commands) . " slash command aktif ke {$okCount} server Discord.";
        if (!empty($errors)) {
            $msg .= ' Peringatan: ' . implode(' | ', $errors);
        }

        return [
            'ok' => empty($errors),
            'count' => count($commands),
            'servers_synced' => $okCount,
            'message' => $msg,
        ];
    }

    public function getBotStatus(): array
    {
        $heartbeat = Cache::get('discord_bot_heartbeat');
        $connecting = Cache::get('discord_bot_connecting');
        $isDaemonOnline = is_array($heartbeat)
            && isset($heartbeat['timestamp'])
            && (time() - (int) $heartbeat['timestamp']) < 90;
        $isConnecting = !$isDaemonOnline && is_array($connecting);

        $botUser = $this->getBotUser();
        $guild = $this->getGuild();
        $channels = $guild ? $this->getChannels($guild['id']) : [];
        $roles = $guild ? $this->getRoles($guild['id']) : [];

        $textCount = collect($channels)->where('type', 0)->count();
        $voiceCount = collect($channels)->where('type', 2)->count();
        $catCount = collect($channels)->where('type', 4)->count();

        $ocrEngine = $this->botConfig->get('gemini_api_key')
            ? 'Google Gemini 1.5 Flash Vision'
            : 'OCR.space Engine 2';

        $uptimeSeconds = $isDaemonOnline && isset($heartbeat['started_at'])
            ? max(0, time() - (int) $heartbeat['started_at'])
            : 0;

        $days = intdiv($uptimeSeconds, 86400);
        $hours = intdiv($uptimeSeconds % 86400, 3600);
        $minutes = intdiv($uptimeSeconds % 3600, 60);
        $secs = $uptimeSeconds % 60;

        $memoryRssMb = $isDaemonOnline && isset($heartbeat['memory_mb'])
            ? (float) $heartbeat['memory_mb']
            : round(memory_get_usage(true) / 1048576, 1);

        $status = $isDaemonOnline ? 'online' : ($isConnecting ? 'connecting' : ($botUser ? 'rest-only' : 'offline'));

        return [
            'status' => $status,
            'daemonRunning' => $isDaemonOnline,
            'isConnecting' => $isConnecting,
            'pid' => $isDaemonOnline ? ($heartbeat['pid'] ?? null) : ($connecting['pid'] ?? null),
            'bot' => $botUser ? [
                'id' => $botUser['id'] ?? '',
                'username' => $botUser['username'] ?? 'Bot',
                'tag' => ($botUser['username'] ?? 'Bot') . '#' . ($botUser['discriminator'] ?? '0000'),
                'avatar' => self::avatarUrl($botUser),
            ] : null,
            'uptime' => [
                'seconds' => $uptimeSeconds,
                'formatted' => $isDaemonOnline
                    ? "{$days}d {$hours}h {$minutes}m {$secs}s"
                    : 'Daemon Offline (Run php artisan discord:run)',
            ],
            'latency' => [
                'ws' => $isDaemonOnline ? ($heartbeat['latency_ms'] ?? 45) : -1,
            ],
            'system' => [
                'phpVersion' => PHP_VERSION,
                'laravelVersion' => app()->version(),
                'discordPhpVersion' => 'v10.78 (Native Laravel)',
                'platform' => PHP_OS_FAMILY,
                'memoryMb' => $memoryRssMb,
                'architecture' => 'Full Laravel 13 + Inertia React Monolith',
            ],
            'guild' => $guild ? [
                'id' => $guild['id'],
                'name' => $guild['name'],
                'icon' => $guild['icon'],
                'memberCount' => $guild['memberCount'],
                'channels' => [
                    'total' => count($channels),
                    'text' => $textCount,
                    'voice' => $voiceCount,
                    'categories' => $catCount,
                ],
                'rolesCount' => count($roles),
            ] : null,
            'stats' => [
                'activeTickets' => VerificationTicket::where('ticket_status', 'PENDING')->count(),
                'verifiedPlayers' => VerifiedPlayer::count(),
            ],
            'ocrEngine' => $ocrEngine,
            'commands' => [
                ['name' => '/verify-panel', 'description' => 'Post verification panel with Open Ticket button'],
                ['name' => '/verify-close', 'description' => 'Close, archive, and lock current ticket channel'],
                ['name' => '/verify-stats', 'description' => 'View verification statistics'],
                ['name' => '/rank-check', 'description' => 'Submit profile screenshot for seasonal rank check'],
                ['name' => '/rank-history', 'description' => 'View seasonal rank & points history'],
                ['name' => '/record-submit', 'description' => 'Submit end-of-battle scoreboard for clan damage records'],
                ['name' => '/record-board', 'description' => 'Display Clan Damage Leaderboard by ship class'],
                ['name' => '/rbac', 'description' => 'Manage Clan & Server RBAC roles and Discord sync'],
                ['name' => '!ping', 'description' => 'Quick health & Eloquent DB connectivity check'],
            ],
        ];
    }
}
