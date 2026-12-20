<?php

namespace App\Services\Discord;

use App\Models\BotSetting;
use App\Models\DiscordBotServer;
use App\Services\DepartemenContext;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Session;

class BotConfigService
{
    private const SNOWFLAKE_FIELDS = [
        'guild_id',
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
    ];

    private const SERVER_OVERRIDE_FIELDS = [
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
    ];

    /** @var array<string, ?BotSetting> In-request memoization for current() */
    private array $memoBots = [];

    /** @var array<string, ?DiscordBotServer> In-request memoization for activeServer() */
    private array $memoServers = [];

    private ?int $overrideBotId = null;

    public static function flushMemo(): void
    {
        if (app()->bound(self::class)) {
            app(self::class)->resetMemo();
        }
    }

    public function resetMemo(): void
    {
        $this->memoBots = [];
        $this->memoServers = [];
    }

    public function setOverrideBotId(?int $botId): void
    {
        $this->overrideBotId = $botId;
        $this->resetMemo();
    }

    public function getOverrideBotId(): ?int
    {
        return $this->overrideBotId;
    }

    public function resolveBotIdForGuild(?string $guildId, ?string $departemenId = null): ?int
    {
        if (!$guildId || !self::isValidSnowflake($guildId)) {
            return null;
        }

        try {
            $query = DiscordBotServer::withoutGlobalScope('departemen')
                ->where('discord_guilds_id', trim($guildId))
                ->where('is_active', true);

            if ($departemenId) {
                $query->where('global_departemen_id', $departemenId);
            }

            $botId = $query->orderByDesc('is_default_server')->value('discord_bot_settings_id');
            return $botId ? (int) $botId : null;
        } catch (\Throwable) {
            return null;
        }
    }

    public static function isValidSnowflake(mixed $value): bool
    {
        if (!is_scalar($value)) {
            return false;
        }
        $clean = trim((string) $value);
        return $clean !== '' && preg_match('/^\d{15,22}$/', $clean) === 1;
    }

    /**
     * Extract a Discord Guild ID (Snowflake) from either:
     * - Raw numeric Snowflake (e.g. "1543771156362952854")
     * - Discord channel/message URL (e.g. "https://discord.com/channels/1543771156362952854/1543771156362952858")
     * - OAuth2 callback URL containing ?guild_id=1543771156362952854
     */
    public static function extractGuildIdFromInput(?string $input): ?string
    {
        if (!$input) {
            return null;
        }
        $clean = trim($input);
        if ($clean === '') {
            return null;
        }

        if (self::isValidSnowflake($clean)) {
            return $clean;
        }

        // https://discord.com/channels/{guild_id}/... or ptb./canary.discord.com
        if (preg_match('#discord(?:app)?\.com/channels/(\d{15,22})#i', $clean, $m)) {
            return $m[1];
        }

        // Query param ?guild_id={snowflake}
        if (preg_match('/[?&]guild_id=(\d{15,22})/i', $clean, $m)) {
            return $m[1];
        }

        return null;
    }

    /**
     * Extract Discord invite code from links like https://discord.gg/abc123 or https://discord.com/invite/abc123
     */
    public static function extractInviteCode(?string $input): ?string
    {
        if (!$input) {
            return null;
        }
        $clean = trim($input);
        if (preg_match('#(?:discord\.gg|discord(?:app)?\.com/invite)/([a-zA-Z0-9-]+)#i', $clean, $m)) {
            return $m[1];
        }
        return null;
    }

    public static function isPlaceholderSecret(mixed $value): bool
    {
        if (!is_scalar($value)) {
            return true;
        }
        $clean = strtolower(trim((string) $value));
        if ($clean === '') {
            return true;
        }
        foreach (['your_', '_here', 'changeme', 'replace_me', 'placeholder'] as $needle) {
            if (str_contains($clean, $needle)) {
                return true;
            }
        }
        return false;
    }

    private function botSessionKey(): string
    {
        $depId = app(DepartemenContext::class)->currentId() ?? 'default';
        return "active_bot_id_{$depId}";
    }

    private function serverSessionKey(int $botId): string
    {
        return "active_guild_id_bot_{$botId}";
    }

    /**
     * All bots belonging to the active Departemen.
     */
    public function allBots(): Collection
    {
        try {
            return BotSetting::with('servers')
                ->orderByDesc('is_primary')
                ->orderBy('discord_bot_settings_id')
                ->get();
        } catch (\Throwable) {
            return collect();
        }
    }

    /**
     * Select active bot for the current session (within current Departemen).
     */
    public function setActiveBot(int $botId): ?BotSetting
    {
        $bot = BotSetting::where('discord_bot_settings_id', $botId)->first();
        if (!$bot) {
            return null;
        }
        if (app()->bound('session') && Session::isStarted()) {
            Session::put($this->botSessionKey(), $bot->discord_bot_settings_id);
        }
        $this->resetMemo();
        return $bot;
    }

    /**
     * Select active server for a specific bot.
     */
    public function setActiveServer(int $botId, string $guildId, bool $persistDefault = true): void
    {
        if (!self::isValidSnowflake($guildId)) {
            return;
        }

        if (app()->bound('session') && Session::isStarted()) {
            Session::put($this->serverSessionKey($botId), $guildId);
        }

        if ($persistDefault) {
            DiscordBotServer::where('discord_bot_settings_id', $botId)
                ->update(['is_default_server' => false]);

            DiscordBotServer::where('discord_bot_settings_id', $botId)
                ->where('discord_guilds_id', $guildId)
                ->update(['is_default_server' => true, 'is_active' => true]);

            BotSetting::where('discord_bot_settings_id', $botId)
                ->update(['guild_id' => $guildId]);
        }

        $this->clearDiscordCache($botId);
    }

    /**
     * Resolve the currently active BotSetting for the active Departemen.
     */
    public function current(?int $botId = null): ?BotSetting
    {
        try {
            $depId = app(DepartemenContext::class)->currentId() ?? 'default';
            $sessionBotId = ($botId === null && app()->bound('session') && Session::isStarted())
                ? (string) Session::get($this->botSessionKey(), '')
                : '';
            $overrideKey = $this->overrideBotId ?? 'none';
            $memoKey = "{$depId}:{$sessionBotId}:{$overrideKey}:" . ($botId ?? 'auto');

            if (array_key_exists($memoKey, $this->memoBots)) {
                return $this->memoBots[$memoKey];
            }

            if ($botId !== null) {
                return $this->memoBots[$memoKey] = BotSetting::where('discord_bot_settings_id', $botId)->first();
            }

            if ($this->overrideBotId !== null) {
                $found = BotSetting::withoutGlobalScope('departemen')
                    ->where('discord_bot_settings_id', $this->overrideBotId)
                    ->first();
                if ($found) {
                    return $this->memoBots[$memoKey] = $found;
                }
            }

            if ($sessionBotId !== '') {
                $found = BotSetting::where('discord_bot_settings_id', (int) $sessionBotId)->first();
                if ($found) {
                    return $this->memoBots[$memoKey] = $found;
                }
            }

            return $this->memoBots[$memoKey] = BotSetting::orderByDesc('is_primary')
                ->orderBy('discord_bot_settings_id')
                ->first();
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Resolve the active DiscordBotServer assignment for the active (or specified) bot.
     */
    public function activeServer(?BotSetting $bot = null): ?DiscordBotServer
    {
        $bot = $bot ?? $this->current();
        if (!$bot) {
            return null;
        }

        try {
            $botKeyId = (int) $bot->discord_bot_settings_id;
            $sessionGuildId = (app()->bound('session') && Session::isStarted())
                ? (string) Session::get($this->serverSessionKey($botKeyId), '')
                : '';
            $memoKey = "{$botKeyId}:{$sessionGuildId}";

            if (array_key_exists($memoKey, $this->memoServers)) {
                return $this->memoServers[$memoKey];
            }

            if ($sessionGuildId !== '') {
                $found = DiscordBotServer::where('discord_bot_settings_id', $botKeyId)
                    ->where('discord_guilds_id', $sessionGuildId)
                    ->where('is_active', true)
                    ->first();
                if ($found) {
                    return $this->memoServers[$memoKey] = $found;
                }
            }

            return $this->memoServers[$memoKey] = DiscordBotServer::where('discord_bot_settings_id', $botKeyId)
                ->where('is_active', true)
                ->orderByDesc('is_default_server')
                ->orderBy('assigned_at')
                ->first();
        } catch (\Throwable) {
            return null;
        }
    }

    public function activeBotCacheSuffix(): string
    {
        $bot = $this->current();
        if ($bot) {
            return 'bot_' . $bot->discord_bot_settings_id;
        }
        $depId = app(DepartemenContext::class)->currentId() ?? 'default';
        return 'dep_' . $depId;
    }

    /**
     * Return ALL simultaneously active assigned servers for the active bot
     * (falling back to live guilds from Discord if no explicit assignments exist yet).
     *
     * @return array<int, array{id: string, name: string, icon: ?string, is_default: bool}>
     */
    public function activeServersForSelector(?DiscordRestService $discord = null): array
    {
        $bot = $this->current();
        $list = [];

        if ($bot) {
            $assigned = DiscordBotServer::with('guild')
                ->where('discord_bot_settings_id', $bot->discord_bot_settings_id)
                ->where('is_active', true)
                ->orderByDesc('is_default_server')
                ->orderBy('server_name')
                ->get();

            foreach ($assigned as $s) {
                if (!self::isValidSnowflake($s->discord_guilds_id)) {
                    continue;
                }
                $list[(string) $s->discord_guilds_id] = [
                    'id' => (string) $s->discord_guilds_id,
                    'name' => $s->server_name ?: ($s->guild?->name ?: 'Discord Server ' . $s->discord_guilds_id),
                    'icon' => $s->server_icon ?: $s->guild?->icon,
                    'is_default' => (bool) $s->is_default_server,
                ];
            }
        }

        if (empty($list) && $discord && $discord->isConfigured()) {
            foreach ($discord->getBotGuilds() as $i => $g) {
                if (!self::isValidSnowflake($g['id'] ?? '')) {
                    continue;
                }
                $list[(string) $g['id']] = [
                    'id' => (string) $g['id'],
                    'name' => $g['name'] ?? 'Discord Server',
                    'icon' => $g['icon'] ?? null,
                    'is_default' => $i === 0,
                ];
            }
        }

        return array_values($list);
    }

    /**
     * Resolve requested guild ID safely against active assigned servers (or default).
     */
    public function resolveSelectedGuildId(?string $requestedGuildId, ?DiscordRestService $discord = null): ?string
    {
        $servers = $this->activeServersForSelector($discord);
        $validIds = array_column($servers, 'id');

        if ($requestedGuildId && self::isValidSnowflake($requestedGuildId)) {
            if (empty($validIds) || in_array(trim($requestedGuildId), $validIds, true)) {
                return trim($requestedGuildId);
            }
        }

        if (!empty($servers)) {
            return $servers[0]['id'];
        }

        return $discord ? $discord->getGuildId() : $this->get('guild_id');
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $record = $this->current();
        $server = $this->activeServer($record);
        $dep = app(DepartemenContext::class)->current();
        // Only fall back to .env when default departemen has no non-primary secondary bot selected
        $allowEnvFallback = (!$dep || (bool) $dep->is_default) && (!$record || (bool) $record->is_primary);

        if ($key === 'guild_id') {
            if ($server && self::isValidSnowflake($server->discord_guilds_id)) {
                return trim((string) $server->discord_guilds_id);
            }
            if (self::isValidSnowflake($record?->guild_id)) {
                return trim((string) $record->guild_id);
            }
            if ($allowEnvFallback) {
                $envVal = config('services.discord.guild_id');
                if (self::isValidSnowflake($envVal)) {
                    return trim((string) $envVal);
                }
            }
            return $default;
        }

        if (in_array($key, self::SERVER_OVERRIDE_FIELDS, true)) {
            if ($server && self::isValidSnowflake($server->{$key})) {
                return trim((string) $server->{$key});
            }
            if (self::isValidSnowflake($record?->{$key})) {
                return trim((string) $record->{$key});
            }
            if ($allowEnvFallback) {
                $envVal = config("services.discord.{$key}");
                if (self::isValidSnowflake($envVal)) {
                    return trim((string) $envVal);
                }
            }
            return $default;
        }

        if ($key === 'discord_token') {
            if (!self::isPlaceholderSecret($record?->discord_token)) {
                return trim((string) $record->discord_token);
            }
            $envToken = $allowEnvFallback ? config('services.discord.token') : null;
            return !self::isPlaceholderSecret($envToken) ? trim((string) $envToken) : $default;
        }

        if ($key === 'gemini_api_key') {
            if (!self::isPlaceholderSecret($record?->gemini_api_key)) {
                return trim((string) $record->gemini_api_key);
            }
            $envGemini = $allowEnvFallback ? config('services.ocr.gemini_api_key') : null;
            return !self::isPlaceholderSecret($envGemini) ? trim((string) $envGemini) : $default;
        }

        $val = match ($key) {
            'ocr_api_key' => $record?->ocr_api_key ?: config('services.ocr.ocr_space_key', 'helloworld'),
            'auto_reconnect' => $record ? (bool) $record->auto_reconnect : true,
            default => $default,
        };

        return ($val !== null && $val !== '') ? $val : $default;
    }

    public function save(array $data, ?int $botId = null): BotSetting
    {
        $record = $this->current($botId) ?? new BotSetting();
        $isNew = !$record->exists;

        if ($isNew) {
            $hasAny = BotSetting::count() > 0;
            $record->is_primary = !$hasAny;
            $record->is_active = true;
            $record->label = trim((string) ($data['label'] ?? ($hasAny ? 'Discord Bot' : 'Primary Bot')));
        }

        if (!empty($data['discord_token']) && !self::isPlaceholderSecret($data['discord_token'])) {
            $record->discord_token = trim((string) $data['discord_token']);
        }
        if (!empty($data['gemini_api_key']) && !self::isPlaceholderSecret($data['gemini_api_key'])) {
            $record->gemini_api_key = trim((string) $data['gemini_api_key']);
        }

        foreach (self::SNOWFLAKE_FIELDS as $field) {
            if (array_key_exists($field, $data)) {
                $val = trim((string) ($data[$field] ?? ''));
                $record->{$field} = self::isValidSnowflake($val) ? $val : null;
            }
        }

        foreach ([
            'label',
            'discord_application_id',
            'ocr_api_key',
            'bot_name',
            'bot_description',
            'bot_avatar_url',
            'bot_banner_url',
            'bot_status',
            'bot_activity_type',
            'bot_activity_text',
        ] as $field) {
            if (array_key_exists($field, $data)) {
                $val = trim((string) ($data[$field] ?? ''));
                $record->{$field} = $val !== '' ? $val : null;
            }
        }

        if (array_key_exists('auto_reconnect', $data)) {
            $record->auto_reconnect = (bool) $data['auto_reconnect'];
        }
        if (array_key_exists('is_active', $data)) {
            $record->is_active = (bool) $data['is_active'];
        }

        $record->save();

        // Keep active server assignment in sync if valid guild_id was provided
        if (self::isValidSnowflake($record->guild_id)) {
            $existingServer = DiscordBotServer::where('discord_bot_settings_id', $record->discord_bot_settings_id)
                ->where('discord_guilds_id', $record->guild_id)
                ->first();
            if (!$existingServer) {
                $hasDefault = DiscordBotServer::where('discord_bot_settings_id', $record->discord_bot_settings_id)
                    ->where('is_default_server', true)
                    ->exists();
                DiscordBotServer::create([
                    'discord_bot_settings_id' => $record->discord_bot_settings_id,
                    'discord_guilds_id' => $record->guild_id,
                    'server_name' => 'Discord Server ' . $record->guild_id,
                    'welcome_channel_id' => $record->welcome_channel_id,
                    'ticket_category_id' => $record->ticket_category_id,
                    'closed_category_id' => $record->closed_category_id,
                    'verified_role_id' => $record->verified_role_id,
                    'is_active' => true,
                    'is_default_server' => !$hasDefault,
                    'assigned_at' => now(),
                ]);
            }
        }

        $this->clearDiscordCache((int) $record->discord_bot_settings_id);

        return $record;
    }

    /**
     * Create an additional Discord Bot under the current Departemen.
     */
    public function createBot(array $data): BotSetting
    {
        $hasExisting = BotSetting::count() > 0;
        $isPrimary = !$hasExisting || !empty($data['is_primary']);

        if ($isPrimary && $hasExisting) {
            BotSetting::query()->update(['is_primary' => false]);
        }

        $bot = BotSetting::create([
            'label' => trim((string) ($data['label'] ?? 'New Discord Bot')),
            'discord_token' => !self::isPlaceholderSecret($data['discord_token'] ?? '') ? trim((string) $data['discord_token']) : null,
            'guild_id' => self::isValidSnowflake($data['guild_id'] ?? '') ? trim((string) $data['guild_id']) : null,
            'gemini_api_key' => !self::isPlaceholderSecret($data['gemini_api_key'] ?? '') ? trim((string) $data['gemini_api_key']) : null,
            'ocr_api_key' => !empty($data['ocr_api_key']) ? trim((string) $data['ocr_api_key']) : 'helloworld',
            'auto_reconnect' => array_key_exists('auto_reconnect', $data) ? (bool) $data['auto_reconnect'] : true,
            'is_active' => true,
            'is_primary' => $isPrimary,
            'bot_name' => trim((string) ($data['label'] ?? 'Discord Bot')),
            'bot_status' => 'online',
            'bot_activity_type' => 'watching',
        ]);

        if (self::isValidSnowflake($bot->guild_id)) {
            DiscordBotServer::create([
                'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                'discord_guilds_id' => $bot->guild_id,
                'server_name' => 'Discord Server ' . $bot->guild_id,
                'is_active' => true,
                'is_default_server' => true,
                'assigned_at' => now(),
            ]);
        }

        $this->setActiveBot((int) $bot->discord_bot_settings_id);
        $this->clearDiscordCache((int) $bot->discord_bot_settings_id);

        return $bot;
    }

    public function clearDiscordCache(?int $botId = null): void
    {
        $this->resetMemo();

        $suffixes = ['default', $this->activeBotCacheSuffix()];
        if ($botId !== null) {
            $suffixes[] = "bot_{$botId}";
        }

        foreach (array_unique($suffixes) as $s) {
            Cache::forget("discord_bot_user_{$s}");
            Cache::forget("discord_default_guild_id_{$s}");
            Cache::forget("discord_bot_guilds_{$s}");
            Cache::forget("discord_application_info_{$s}");
        }

        // Also clear legacy keys
        Cache::forget('discord_bot_user');
        Cache::forget('discord_default_guild_id');
        Cache::forget('discord_bot_guilds');
        Cache::forget('discord_application_info');
    }

    public function maskedForUi(): array
    {
        $record = $this->current();
        $token = (string) ($this->get('discord_token') ?? '');
        $gemini = (string) ($this->get('gemini_api_key') ?? '');

        return [
            'bot_id' => $record?->discord_bot_settings_id,
            'label' => $record?->label ?: ($record?->bot_name ?: 'Primary Bot'),
            'discord_application_id' => $record?->discord_application_id ?: '',
            'has_discord_token' => $token !== '',
            'discord_token_preview' => $this->maskSecret($token),
            'guild_id' => (string) ($this->get('guild_id') ?? ''),
            'welcome_channel_id' => (string) ($this->get('welcome_channel_id') ?? ''),
            'ticket_category_id' => (string) ($this->get('ticket_category_id') ?? ''),
            'closed_category_id' => (string) ($this->get('closed_category_id') ?? ''),
            'verified_role_id' => (string) ($this->get('verified_role_id') ?? ''),
            'has_gemini_api_key' => $gemini !== '',
            'gemini_api_key_preview' => $this->maskSecret($gemini),
            'ocr_api_key' => (string) ($this->get('ocr_api_key') ?? 'helloworld'),
            'auto_reconnect' => (bool) $this->get('auto_reconnect', true),
        ];
    }

    private function maskSecret(string $secret): string
    {
        if ($secret === '') {
            return '';
        }
        $len = strlen($secret);
        if ($len <= 10) {
            return str_repeat('•', $len);
        }
        return substr($secret, 0, 6) . '••••••••••' . substr($secret, -4);
    }
}
