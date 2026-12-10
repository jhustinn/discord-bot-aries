<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\BotSetting;
use App\Models\DiscordBotCommand;
use App\Models\DiscordBotServer;
use App\Models\DiscordGuild;
use App\Services\DepartemenContext;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\BotProcessManager;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class BotMonitorController extends Controller
{
    public function index(
        Request $request,
        DiscordRestService $discord,
        BotConfigService $botConfig,
        BotProcessManager $processManager,
        DepartemenContext $depContext
    ) {
        $depId = $depContext->currentId();
        if ($depId) {
            DiscordBotCommand::ensureDefaultsForDepartemen($depId);
        }

        // Ensure at least one BotSetting exists if .env has a configured token or for multi-bot UI
        $setting = $botConfig->current();
        $allBots = $botConfig->allBots();

        $botStatus = $discord->getBotStatus();
        $appInfo = $discord->getApplicationInfo();

        $commands = DiscordBotCommand::orderBy('is_builtin', 'desc')
            ->orderBy('name')
            ->get()
            ->map(fn (DiscordBotCommand $c) => [
                'id' => $c->discord_bot_commands_id,
                'name' => $c->name,
                'description' => $c->description,
                'handler_type' => $c->handler_type,
                'options_schema' => $c->options_schema ?? [],
                'response_template' => $c->response_template ?? '',
                'embed_config' => $c->embed_config ?? [
                    'title' => '',
                    'color' => '#5865F2',
                    'footer' => '',
                    'image_url' => '',
                    'thumbnail_url' => '',
                    'ephemeral' => false,
                ],
                'action_config' => $c->action_config ?? [
                    'discord_role_id' => '',
                ],
                'default_member_permissions' => $c->default_member_permissions ?? '',
                'is_builtin' => (bool) $c->is_builtin,
                'is_enabled' => (bool) $c->is_enabled,
            ])
            ->values();

        $botProfile = [
            'username' => $botStatus['bot']['username'] ?? ($setting?->bot_name ?: ''),
            'description' => $appInfo['description'] ?? ($setting?->bot_description ?: ''),
            'avatar_url' => $botStatus['bot']['avatar'] ?? ($setting?->bot_avatar_url ?: ''),
            'banner_url' => $setting?->bot_banner_url ?: '',
            'status' => $setting?->bot_status ?: 'online',
            'activity_type' => $setting?->bot_activity_type ?: 'watching',
            'activity_text' => $setting?->bot_activity_text ?: 'Clan Verification & Wars',
        ];

        // Multi-Bot list for active Departemen (Departemen -> Banyak Bot)
        $botsList = $allBots->map(function (BotSetting $b) {
            $activeSrv = $b->servers->firstWhere('is_default_server', true) ?? $b->servers->first();
            return [
                'id' => $b->discord_bot_settings_id,
                'label' => $b->label ?: ($b->bot_name ?: 'Discord Bot #' . $b->discord_bot_settings_id),
                'bot_name' => $b->bot_name ?: $b->label,
                'bot_avatar_url' => $b->bot_avatar_url ?: '',
                'discord_application_id' => $b->discord_application_id ?: '',
                'has_token' => !BotConfigService::isPlaceholderSecret($b->discord_token),
                'is_primary' => (bool) $b->is_primary,
                'is_active' => (bool) $b->is_active,
                'servers_count' => $b->servers->count(),
                'active_server_name' => $activeSrv?->server_name ?: ($b->guild_id ? "Server {$b->guild_id}" : null),
            ];
        })->values();

        // Multi-Server Assignments for active Bot (Bot -> Banyak Server)
        $assignedServerRows = $setting
            ? DiscordBotServer::with('guild')
                ->where('discord_bot_settings_id', $setting->discord_bot_settings_id)
                ->orderByDesc('is_default_server')
                ->orderBy('server_name')
                ->get()
            : collect();

        $assignedGuildIds = $assignedServerRows->pluck('discord_guilds_id')->all();
        $activeServerGuildId = $botConfig->get('guild_id');

        $assignedServers = $assignedServerRows->map(fn (DiscordBotServer $s) => [
            'id' => $s->discord_bot_servers_id,
            'bot_id' => $s->discord_bot_settings_id,
            'guild_id' => $s->discord_guilds_id,
            'server_name' => $s->server_name ?: ($s->guild?->name ?: 'Discord Server ' . $s->discord_guilds_id),
            'server_icon' => $s->server_icon ?: $s->guild?->icon,
            'member_count' => (int) ($s->guild?->member_count ?? 0),
            'welcome_channel_id' => $s->welcome_channel_id ?? '',
            'ticket_category_id' => $s->ticket_category_id ?? '',
            'closed_category_id' => $s->closed_category_id ?? '',
            'verified_role_id' => $s->verified_role_id ?? '',
            'is_active' => (bool) $s->is_active,
            'is_default_server' => (bool) $s->is_default_server || ((string) $activeServerGuildId === (string) $s->discord_guilds_id),
            'assigned_at' => $s->assigned_at?->toIso8601String(),
        ])->values();

        $appId = $botStatus['bot']['id'] ?? ($appInfo['id'] ?? ($setting?->discord_application_id ?: null));
        $botInviteUrl = ($appId && BotConfigService::isValidSnowflake($appId))
            ? "https://discord.com/oauth2/authorize?client_id={$appId}&permissions=8&scope=bot%20applications.commands"
            : null;
        $botOAuthCallbackUrl = route('bot-monitor.oauth-callback');
        $botOAuthInviteUrl = $botInviteUrl ? route('bot-monitor.oauth-invite') : null;

        return Inertia::render('BotMonitor/Index', [
            'botStatus' => $botStatus,
            'botConfig' => $botConfig->maskedForUi(),
            'botProfile' => $botProfile,
            'botCommands' => $commands,
            'handlerTypes' => DiscordBotCommand::HANDLER_TYPES,
            'discordRoles' => Inertia::defer(fn () => collect($discord->isConfigured() ? $discord->getRoles() : [])
                ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone' && empty($r['managed']))
                ->values()
                ->toArray(), 'discord_live'),
            'botLogs' => $processManager->getLogs(80),
            'phpCliBinary' => $processManager->resolvePhpCliBinary(),
            'bots' => $botsList,
            'activeBotId' => $setting?->discord_bot_settings_id,
            'assignedServers' => $assignedServers,
            'discoveredGuilds' => Inertia::defer(fn () => collect($discord->isConfigured() ? $discord->getBotGuilds() : [])
                ->map(fn (array $g) => [
                    'id' => $g['id'],
                    'name' => $g['name'],
                    'icon' => $g['icon'],
                    'is_assigned' => in_array((string) $g['id'], $assignedGuildIds, true),
                ])
                ->values()
                ->toArray(), 'discord_live'),
            'botInviteUrl' => $botInviteUrl,
            'botOAuthInviteUrl' => $botOAuthInviteUrl,
            'botOAuthCallbackUrl' => $botOAuthCallbackUrl,
            'inspectedBot' => fn () => $request->session()->get('inspected_bot'),
            'initialTab' => $request->query('tab'),
        ]);
    }

    public function connect(BotProcessManager $processManager)
    {
        $res = $processManager->start();
        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function disconnect(BotProcessManager $processManager)
    {
        $res = $processManager->stop();
        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function restart(BotProcessManager $processManager)
    {
        $res = $processManager->restart();
        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function test(DiscordRestService $discord)
    {
        $res = $discord->testConnection();
        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function syncCommands(DiscordRestService $discord)
    {
        $res = $discord->registerSlashCommands();
        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function saveConfig(
        Request $request,
        BotConfigService $botConfig,
        BotProcessManager $processManager
    ) {
        $validated = $request->validate([
            'discord_token' => ['nullable', 'string', 'max:255'],
            'guild_id' => ['nullable', 'string', 'max:64'],
            'welcome_channel_id' => ['nullable', 'string', 'max:64'],
            'ticket_category_id' => ['nullable', 'string', 'max:64'],
            'closed_category_id' => ['nullable', 'string', 'max:64'],
            'verified_role_id' => ['nullable', 'string', 'max:64'],
            'gemini_api_key' => ['nullable', 'string', 'max:255'],
            'ocr_api_key' => ['nullable', 'string', 'max:128'],
            'auto_reconnect' => ['nullable', 'boolean'],
            'connect_after_save' => ['nullable', 'boolean'],
        ]);

        $botConfig->save($validated);

        if ($request->boolean('connect_after_save')) {
            $res = $processManager->restart();
            return back()->with(
                $res['ok'] ? 'success' : 'error',
                $res['ok'] ? 'Konfigurasi tersimpan! ' . $res['message'] : 'Konfigurasi tersimpan, namun gagal konek: ' . $res['message']
            );
        }

        return back()->with('success', 'Konfigurasi Bot Discord berhasil disimpan (terenkripsi di database).');
    }

    /**
     * Update Bot Profile (Name, Description/Bio, Avatar/Logo, Banner, Presence Status & Activity)
     * and push live changes directly to Discord API v10.
     */
    public function updateProfile(
        Request $request,
        DiscordRestService $discord,
        BotConfigService $botConfig,
        MediaStorageService $storage
    ) {
        $validated = $request->validate([
            'username' => ['nullable', 'string', 'min:2', 'max:32'],
            'description' => ['nullable', 'string', 'max:400'],
            'status' => ['nullable', Rule::in(['online', 'idle', 'dnd', 'invisible'])],
            'activity_type' => ['nullable', Rule::in(['playing', 'watching', 'listening', 'competing'])],
            'activity_text' => ['nullable', 'string', 'max:128'],
            'avatar' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:4096'],
            'banner' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:6144'],
            'remove_avatar' => ['nullable', 'boolean'],
            'remove_banner' => ['nullable', 'boolean'],
        ]);

        $discordPayload = [];
        $dbSave = [
            'bot_name' => $validated['username'] ?? null,
            'bot_description' => $validated['description'] ?? null,
            'bot_status' => $validated['status'] ?? 'online',
            'bot_activity_type' => $validated['activity_type'] ?? 'watching',
            'bot_activity_text' => $validated['activity_text'] ?? null,
        ];

        if (!empty($validated['username'])) {
            $discordPayload['username'] = $validated['username'];
        }
        if (array_key_exists('description', $validated)) {
            $discordPayload['description'] = $validated['description'] ?? '';
        }

        if ($request->hasFile('avatar')) {
            try {
                $file = $request->file('avatar');
                if ($file && $file->isValid()) {
                    [$binary, $mime, $ext] = $this->prepareDiscordImage($file);
                    $discordPayload['avatar_data_uri'] = "data:{$mime};base64," . base64_encode($binary);
                    $storedUrl = $storage->store($binary, 'bot-profile/avatar-' . time() . ".{$ext}");
                    if ($storedUrl !== '') {
                        $dbSave['bot_avatar_url'] = $storedUrl;
                    }
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::error('Bot avatar upload processing failed', ['error' => $e->getMessage()]);
                return back()->with('error', 'Gagal memproses file logo/avatar: ' . $e->getMessage());
            }
        } elseif ($request->boolean('remove_avatar')) {
            $discordPayload['avatar_data_uri'] = null;
            $dbSave['bot_avatar_url'] = '';
        }

        if ($request->hasFile('banner')) {
            try {
                $file = $request->file('banner');
                if ($file && $file->isValid()) {
                    [$binary, $mime, $ext] = $this->prepareDiscordImage($file);
                    $discordPayload['banner_data_uri'] = "data:{$mime};base64," . base64_encode($binary);
                    $storedUrl = $storage->store($binary, 'bot-profile/banner-' . time() . ".{$ext}");
                    if ($storedUrl !== '') {
                        $dbSave['bot_banner_url'] = $storedUrl;
                    }
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::error('Bot banner upload processing failed', ['error' => $e->getMessage()]);
                return back()->with('error', 'Gagal memproses file banner: ' . $e->getMessage());
            }
        } elseif ($request->boolean('remove_banner')) {
            $discordPayload['banner_data_uri'] = null;
            $dbSave['bot_banner_url'] = '';
        }

        try {
            // Always persist locally in discord.discord_bot_settings
            $botConfig->save($dbSave);

            // Push live changes to Discord API if token configured
            if ($discord->isConfigured() && !empty($discordPayload)) {
                $res = $discord->updateBotProfile($discordPayload);
                return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Bot updateProfile failed', ['error' => $e->getMessage()]);
            return back()->with('error', 'Gagal menyimpan profil bot: ' . $e->getMessage());
        }

        return back()->with('success', 'Profil & status bot berhasil disimpan.');
    }

    /**
     * Read an uploaded image safely and convert WEBP to PNG when GD is available
     * because Discord PATCH /users/@me only accepts PNG, JPEG, and GIF data URIs.
     *
     * @return array{0: string, 1: string, 2: string}
     */
    private function prepareDiscordImage(\Illuminate\Http\UploadedFile $file): array
    {
        $binary = $file->get();
        if (!is_string($binary) || $binary === '') {
            throw new \RuntimeException('File gambar kosong atau tidak dapat dibaca.');
        }

        $mime = strtolower((string) ($file->getMimeType() ?: $file->getClientMimeType() ?: 'image/png'));
        $ext = strtolower((string) ($file->getClientOriginalExtension() ?: 'png'));

        if ($mime === 'image/webp' && function_exists('imagecreatefromstring') && function_exists('imagepng')) {
            $img = @imagecreatefromstring($binary);
            if ($img !== false) {
                ob_start();
                imagepng($img);
                $converted = ob_get_clean();
                imagedestroy($img);
                if (is_string($converted) && $converted !== '') {
                    return [$converted, 'image/png', 'png'];
                }
            }
        }

        if ($mime === 'image/jpg') {
            $mime = 'image/jpeg';
        }
        if (!in_array($mime, ['image/png', 'image/jpeg', 'image/gif'], true)) {
            $mime = 'image/png';
            $ext = 'png';
        }

        return [$binary, $mime, $ext];
    }

    // ─── BOT COMMANDS CRUD (/bot-monitor/commands) ───────────────────────────

    public function storeCommand(Request $request, DiscordRestService $discord)
    {
        $validated = $this->validateCommand($request);

        if (!str_starts_with($validated['handler_type'], 'builtin:')) {
            $quota = app(\App\Services\Subscription\SubscriptionGateService::class)
                ->checkQuota('custom_commands', null, $request->user());
            if (!$quota['allowed']) {
                return back()->with('error', $quota['message']);
            }
        }

        $name = $this->sanitizeCommandName($validated['name']);
        if ($name === '') {
            return back()->withErrors(['name' => 'Nama command harus terdiri dari huruf kecil, angka, - atau _.']);
        }

        if (DiscordBotCommand::where('name', $name)->exists()) {
            return back()->withErrors(['name' => "Command /{$name} sudah ada di departemen ini."]);
        }

        DiscordBotCommand::create([
            'name' => $name,
            'description' => $validated['description'],
            'handler_type' => $validated['handler_type'],
            'response_template' => $validated['response_template'] ?? null,
            'embed_config' => $validated['embed_config'] ?? null,
            'action_config' => $validated['action_config'] ?? null,
            'default_member_permissions' => !empty($validated['default_member_permissions']) ? $validated['default_member_permissions'] : null,
            'is_builtin' => str_starts_with($validated['handler_type'], 'builtin:'),
            'is_enabled' => array_key_exists('is_enabled', $validated) ? (bool) $validated['is_enabled'] : true,
        ]);

        if ($request->boolean('sync_now', true) && $discord->isConfigured()) {
            $sync = $discord->registerSlashCommands();
            return back()->with('success', "Command /{$name} dibuat. " . ($sync['ok'] ? $sync['message'] : ''));
        }

        return back()->with('success', "Command /{$name} berhasil dibuat. Klik Sync Slash Commands untuk mendaftarkan ke Discord.");
    }

    public function updateCommand(Request $request, string $id, DiscordRestService $discord)
    {
        $cmd = DiscordBotCommand::findOrFail($id);
        $validated = $this->validateCommand($request);

        $name = $this->sanitizeCommandName($validated['name']);
        if ($name === '') {
            return back()->withErrors(['name' => 'Nama command tidak valid.']);
        }

        if (DiscordBotCommand::where('name', $name)->where('discord_bot_commands_id', '!=', $cmd->discord_bot_commands_id)->exists()) {
            return back()->withErrors(['name' => "Command /{$name} sudah dipakai command lain."]);
        }

        $cmd->update([
            'name' => $name,
            'description' => $validated['description'],
            'handler_type' => $validated['handler_type'],
            'response_template' => $validated['response_template'] ?? null,
            'embed_config' => $validated['embed_config'] ?? null,
            'action_config' => $validated['action_config'] ?? null,
            'default_member_permissions' => !empty($validated['default_member_permissions']) ? $validated['default_member_permissions'] : null,
            'is_enabled' => array_key_exists('is_enabled', $validated) ? (bool) $validated['is_enabled'] : $cmd->is_enabled,
        ]);

        if ($request->boolean('sync_now', true) && $discord->isConfigured()) {
            $sync = $discord->registerSlashCommands();
            return back()->with('success', "Command /{$name} diperbarui. " . ($sync['ok'] ? $sync['message'] : ''));
        }

        return back()->with('success', "Command /{$name} berhasil diperbarui.");
    }

    public function destroyCommand(string $id, DiscordRestService $discord)
    {
        $cmd = DiscordBotCommand::findOrFail($id);
        $name = $cmd->name;
        $cmd->delete();

        if ($discord->isConfigured()) {
            $discord->registerSlashCommands();
        }

        return back()->with('success', "Command /{$name} berhasil dihapus dan disinkronkan ke Discord.");
    }

    public function clearLogs(BotProcessManager $processManager)
    {
        $processManager->clearLogs();
        return back()->with('success', 'Log konsol bot dibersihkan.');
    }

    // ─── MULTI-BOT MANAGEMENT (Departemen -> Banyak Bot) ─────────────────────

    public function inspectToken(Request $request, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'discord_token' => ['required', 'string', 'min:10', 'max:255'],
        ]);

        $result = $discord->inspectBotToken($validated['discord_token']);

        return back()->with('inspected_bot', $result);
    }

    public function storeBot(Request $request, BotConfigService $botConfig, DiscordRestService $discord)
    {
        $quota = app(\App\Services\Subscription\SubscriptionGateService::class)
            ->checkQuota('bots', null, $request->user());
        if (!$quota['allowed']) {
            return back()->with('error', $quota['message']);
        }

        $validated = $request->validate([
            'label' => ['nullable', 'string', 'min:2', 'max:120'],
            'discord_token' => ['nullable', 'string', 'max:255'],
            'guild_id' => ['nullable', 'string', 'max:255'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $token = trim((string) ($validated['discord_token'] ?? ''));
        $label = trim((string) ($validated['label'] ?? ''));
        $rawGuildInput = trim((string) ($validated['guild_id'] ?? ''));

        if ($label === '' && $token === '') {
            return back()->withErrors([
                'label' => 'Isi Nama / Label Bot atau paste Discord Bot Token untuk deteksi otomatis.',
            ]);
        }

        // Resolve guild_id from raw Snowflake, Discord Channel URL, or Discord Invite URL
        $resolvedGuildId = null;
        $resolvedGuildMeta = null;
        if ($rawGuildInput !== '') {
            $resolvedGuildId = BotConfigService::extractGuildIdFromInput($rawGuildInput);
            if (!$resolvedGuildId) {
                $inviteCode = BotConfigService::extractInviteCode($rawGuildInput);
                if ($inviteCode) {
                    $resolvedGuildMeta = $discord->resolveInviteCode($inviteCode);
                    $resolvedGuildId = $resolvedGuildMeta['id'] ?? null;
                }
            }
            if (!$resolvedGuildId) {
                return back()->withErrors([
                    'guild_id' => 'Format tidak dikenali. Masukkan Guild ID (15–22 digit), Link Channel Discord, atau Link Invite (discord.gg/...).',
                ]);
            }
        }

        // Auto-inspect token if provided to auto-fill bot name, application ID, avatar, and servers
        $inspected = null;
        if ($token !== '' && !BotConfigService::isPlaceholderSecret($token)) {
            $probe = $discord->inspectBotToken($token);
            if (!empty($probe['ok'])) {
                $inspected = $probe;
                if ($label === '' && !empty($probe['username'])) {
                    $label = $probe['username'];
                }
            }
        }

        if ($label === '') {
            $label = 'New Discord Bot';
        }

        $validated['label'] = $label;
        $validated['guild_id'] = $resolvedGuildId;

        $bot = $botConfig->createBot($validated);

        if ($inspected) {
            $bot->update([
                'discord_application_id' => $inspected['id'] ?: $bot->discord_application_id,
                'bot_name' => $inspected['username'] ?: $bot->bot_name,
                'bot_avatar_url' => $inspected['avatar'] ?: $bot->bot_avatar_url,
            ]);

            // Auto-assign any guilds the bot is already in when user didn't specify a manual guild
            if (!$resolvedGuildId && !empty($inspected['guilds'])) {
                foreach ($inspected['guilds'] as $idx => $g) {
                    if (!BotConfigService::isValidSnowflake($g['id'] ?? '')) {
                        continue;
                    }
                    DiscordGuild::updateOrCreate(
                        ['discord_guilds_id' => (string) $g['id']],
                        ['name' => $g['name'] ?? 'Discord Server', 'icon' => $g['icon'] ?? null, 'is_active' => true]
                    );
                    DiscordBotServer::updateOrCreate(
                        [
                            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                            'discord_guilds_id' => (string) $g['id'],
                        ],
                        [
                            'server_name' => $g['name'] ?? 'Discord Server',
                            'server_icon' => $g['icon'] ?? null,
                            'is_active' => true,
                            'is_default_server' => $idx === 0,
                            'assigned_at' => now(),
                        ]
                    );
                }
                $firstGuildId = $inspected['guilds'][0]['id'] ?? null;
                if ($firstGuildId && BotConfigService::isValidSnowflake($firstGuildId)) {
                    $botConfig->setActiveServer((int) $bot->discord_bot_settings_id, $firstGuildId, true);
                }
            }
        }

        if ($resolvedGuildId && $resolvedGuildMeta) {
            DiscordGuild::updateOrCreate(
                ['discord_guilds_id' => $resolvedGuildId],
                [
                    'name' => $resolvedGuildMeta['name'],
                    'icon' => $resolvedGuildMeta['icon'] ?? null,
                    'member_count' => (int) ($resolvedGuildMeta['memberCount'] ?? 0),
                    'is_active' => true,
                ]
            );
            DiscordBotServer::where('discord_bot_settings_id', $bot->discord_bot_settings_id)
                ->where('discord_guilds_id', $resolvedGuildId)
                ->update([
                    'server_name' => $resolvedGuildMeta['name'],
                    'server_icon' => $resolvedGuildMeta['icon'] ?? null,
                ]);
        }

        return redirect('/bot-monitor?tab=servers')
            ->with('success', "Bot '{$bot->label}' berhasil ditambahkan! Sekarang Anda bisa klik 'Invite Bot ke Server' untuk memilih server Discord secara otomatis.");
    }

    /**
     * Redirect admin to Discord's official OAuth2 Bot Authorization page with redirect_uri callback.
     * After the admin chooses a server and clicks Authorize, Discord redirects back with ?guild_id=...
     */
    public function oauthInvite(Request $request, BotConfigService $botConfig, DiscordRestService $discord)
    {
        $bot = $botConfig->current();
        if (!$bot || !$discord->isConfigured()) {
            return redirect('/bot-monitor?tab=config')
                ->with('error', 'Konfigurasi Discord Bot Token terlebih dahulu sebelum meng-invite bot ke server.');
        }

        $appId = $bot->discord_application_id;
        if (!BotConfigService::isValidSnowflake($appId)) {
            $botUser = $discord->getBotUser();
            $appId = $botUser['id'] ?? ($discord->getApplicationInfo()['id'] ?? null);
            if (BotConfigService::isValidSnowflake($appId)) {
                $bot->update(['discord_application_id' => (string) $appId]);
            }
        }

        if (!BotConfigService::isValidSnowflake($appId)) {
            return redirect('/bot-monitor?tab=servers')
                ->with('error', 'Gagal mendeteksi Application ID bot. Pastikan Discord Bot Token valid.');
        }

        $state = bin2hex(random_bytes(16));
        $request->session()->put('discord_oauth_invite_state', [
            'state' => $state,
            'bot_id' => (int) $bot->discord_bot_settings_id,
            'created_at' => time(),
        ]);

        $callbackUrl = route('bot-monitor.oauth-callback');
        $query = http_build_query([
            'client_id' => (string) $appId,
            'permissions' => '8',
            'scope' => 'bot applications.commands',
            'response_type' => 'code',
            'redirect_uri' => $callbackUrl,
            'state' => $state,
        ]);

        return redirect()->away("https://discord.com/oauth2/authorize?{$query}");
    }

    /**
     * Handle Discord OAuth2 Bot Invite redirect callback (?guild_id=...&state=...).
     * Automatically assigns the selected Discord server to the active bot & syncs slash commands!
     */
    public function oauthCallback(Request $request, BotConfigService $botConfig, DiscordRestService $discord)
    {
        if ($request->filled('error')) {
            $desc = (string) $request->query('error_description', $request->query('error'));
            return redirect('/bot-monitor?tab=servers')
                ->with('error', "Otorisasi Discord dibatalkan: {$desc}");
        }

        $saved = $request->session()->pull('discord_oauth_invite_state');
        $returnedState = (string) $request->query('state', '');
        if (is_array($saved) && !empty($saved['state']) && !hash_equals((string) $saved['state'], $returnedState)) {
            return redirect('/bot-monitor?tab=servers')
                ->with('error', 'Sesi otorisasi Discord tidak valid atau kedaluwarsa. Silakan ulangi Invite Bot.');
        }

        $guildId = trim((string) $request->query('guild_id', ''));
        if (!BotConfigService::isValidSnowflake($guildId)) {
            return redirect('/bot-monitor?tab=servers')
                ->with('error', 'Discord tidak mengembalikan Guild ID server. Pastikan Anda memilih server saat Authorize.');
        }

        $botId = is_array($saved) && !empty($saved['bot_id']) ? (int) $saved['bot_id'] : null;
        $bot = $botId ? $botConfig->setActiveBot($botId) : $botConfig->current();
        if (!$bot) {
            return redirect('/bot-monitor?tab=servers')
                ->with('error', 'Bot aktif tidak ditemukan untuk menghubungkan server.');
        }

        $botConfig->clearDiscordCache((int) $bot->discord_bot_settings_id);
        $liveGuild = $discord->getGuild($guildId, true);
        $serverName = $liveGuild['name'] ?? "Discord Server {$guildId}";
        $serverIcon = $liveGuild['icon'] ?? null;

        DiscordGuild::updateOrCreate(
            ['discord_guilds_id' => $guildId],
            [
                'name' => $serverName,
                'icon' => $serverIcon,
                'member_count' => (int) ($liveGuild['memberCount'] ?? 0),
                'is_active' => true,
            ]
        );

        $hasAnyAssigned = DiscordBotServer::where('discord_bot_settings_id', $bot->discord_bot_settings_id)->exists();

        DiscordBotServer::updateOrCreate(
            [
                'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                'discord_guilds_id' => $guildId,
            ],
            [
                'server_name' => $serverName,
                'server_icon' => $serverIcon,
                'is_active' => true,
                'is_default_server' => !$hasAnyAssigned,
                'assigned_at' => now(),
            ]
        );

        if (!$hasAnyAssigned) {
            $botConfig->setActiveServer((int) $bot->discord_bot_settings_id, $guildId, true);
        } else {
            $botConfig->clearDiscordCache((int) $bot->discord_bot_settings_id);
        }

        // Automatically push slash commands to the newly connected server
        $syncNote = '';
        if ($discord->isConfigured()) {
            $sync = $discord->registerSlashCommands($guildId);
            if (!empty($sync['ok'])) {
                $syncNote = ' Slash commands juga otomatis disinkronkan.';
            }
        }

        return redirect('/bot-monitor?tab=servers')
            ->with('success', "Server '{$serverName}' ({$guildId}) berhasil dihubungkan otomatis ke bot '{$bot->label}'!{$syncNote}");
    }

    public function selectBot(int $id, BotConfigService $botConfig)
    {
        $bot = $botConfig->setActiveBot($id);
        if (!$bot) {
            return back()->with('error', 'Bot tidak ditemukan pada departemen ini.');
        }

        return back()->with('success', "Beralih ke bot: {$bot->label}.");
    }

    public function destroyBot(int $id, BotConfigService $botConfig)
    {
        $bot = BotSetting::where('discord_bot_settings_id', $id)->firstOrFail();
        $label = $bot->label ?: 'Bot';
        $wasPrimary = (bool) $bot->is_primary;

        $bot->delete();
        $botConfig->clearDiscordCache($id);

        if ($wasPrimary) {
            $next = BotSetting::orderBy('discord_bot_settings_id')->first();
            if ($next) {
                $next->update(['is_primary' => true]);
                $botConfig->setActiveBot((int) $next->discord_bot_settings_id);
            }
        }

        return back()->with('success', "Bot '{$label}' beserta semua server assignment-nya berhasil dihapus.");
    }

    // ─── MULTI-SERVER ASSIGNMENT (Bot -> Banyak Server Discord) ──────────────

    public function discoverServers(DiscordRestService $discord, BotConfigService $botConfig)
    {
        if (!$discord->isConfigured()) {
            return back()->with('error', 'Discord Bot Token belum dikonfigurasi untuk bot ini.');
        }

        $guilds = $discord->getBotGuilds(true);
        if (empty($guilds)) {
            return back()->with('error', $discord->getLastError() ?: 'Bot belum tergabung di server Discord mana pun.');
        }

        $bot = $botConfig->current();
        $synced = 0;

        foreach ($guilds as $g) {
            if (!BotConfigService::isValidSnowflake($g['id'] ?? '')) {
                continue;
            }
            DiscordGuild::updateOrCreate(
                ['discord_guilds_id' => (string) $g['id']],
                [
                    'name' => $g['name'] ?? 'Discord Server',
                    'icon' => $g['icon'] ?? null,
                    'is_active' => true,
                ]
            );

            // Also update cached name/icon on existing assignment if already assigned
            if ($bot) {
                DiscordBotServer::where('discord_bot_settings_id', $bot->discord_bot_settings_id)
                    ->where('discord_guilds_id', (string) $g['id'])
                    ->update([
                        'server_name' => $g['name'] ?? null,
                        'server_icon' => $g['icon'] ?? null,
                    ]);
            }
            $synced++;
        }

        return back()->with('success', "Berhasil mendeteksi {$synced} server Discord tempat bot ini tergabung.");
    }

    public function assignServer(Request $request, BotConfigService $botConfig, DiscordRestService $discord)
    {
        $quota = app(\App\Services\Subscription\SubscriptionGateService::class)
            ->checkQuota('servers', null, $request->user());
        if (!$quota['allowed']) {
            return back()->with('error', $quota['message']);
        }

        $validated = $request->validate([
            'guild_id' => ['required', 'string', 'max:255'],
            'server_name' => ['nullable', 'string', 'max:255'],
            'server_icon' => ['nullable', 'string', 'max:500'],
            'welcome_channel_id' => ['nullable', 'string', 'max:64'],
            'ticket_category_id' => ['nullable', 'string', 'max:64'],
            'closed_category_id' => ['nullable', 'string', 'max:64'],
            'verified_role_id' => ['nullable', 'string', 'max:64'],
            'is_default_server' => ['nullable', 'boolean'],
        ]);

        $rawInput = trim($validated['guild_id']);
        $guildId = BotConfigService::extractGuildIdFromInput($rawInput);
        $inviteMeta = null;
        if (!$guildId) {
            $inviteCode = BotConfigService::extractInviteCode($rawInput);
            if ($inviteCode) {
                $inviteMeta = $discord->resolveInviteCode($inviteCode);
                $guildId = $inviteMeta['id'] ?? null;
            }
        }

        if (!$guildId || !BotConfigService::isValidSnowflake($guildId)) {
            return back()->withErrors([
                'guild_id' => 'Masukkan Guild ID (15–22 digit), Link Channel Discord (discord.com/channels/...), atau Link Invite Server (discord.gg/...).',
            ]);
        }

        // Ensure an active BotSetting exists for this departemen
        $bot = $botConfig->current() ?? $botConfig->save(['label' => 'Primary Bot']);

        $serverName = trim((string) ($validated['server_name'] ?? ''));
        $serverIcon = $validated['server_icon'] ?? ($inviteMeta['icon'] ?? null);
        if ($serverName === '' && !empty($inviteMeta['name'])) {
            $serverName = $inviteMeta['name'];
        }

        // Try fetching live server metadata from Discord if name not provided
        if ($serverName === '' && $discord->isConfigured()) {
            $liveGuild = $discord->getGuild($guildId);
            if ($liveGuild) {
                $serverName = $liveGuild['name'] ?? '';
                $serverIcon = $serverIcon ?: ($liveGuild['icon'] ?? null);
                DiscordGuild::updateOrCreate(
                    ['discord_guilds_id' => $guildId],
                    [
                        'name' => $serverName ?: "Discord Server {$guildId}",
                        'icon' => $serverIcon,
                        'member_count' => (int) ($liveGuild['memberCount'] ?? 0),
                        'is_active' => true,
                    ]
                );
            }
        }

        if ($serverName === '') {
            $serverName = "Discord Server {$guildId}";
        }

        DiscordGuild::firstOrCreate(
            ['discord_guilds_id' => $guildId],
            ['name' => $serverName, 'icon' => $serverIcon, 'is_active' => true]
        );

        $hasAnyAssigned = DiscordBotServer::where('discord_bot_settings_id', $bot->discord_bot_settings_id)->exists();
        $makeDefault = !$hasAnyAssigned || !empty($validated['is_default_server']);

        if ($makeDefault) {
            DiscordBotServer::where('discord_bot_settings_id', $bot->discord_bot_settings_id)
                ->update(['is_default_server' => false]);
        }

        $assignment = DiscordBotServer::updateOrCreate(
            [
                'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                'discord_guilds_id' => $guildId,
            ],
            [
                'server_name' => $serverName,
                'server_icon' => $serverIcon,
                'welcome_channel_id' => BotConfigService::isValidSnowflake($validated['welcome_channel_id'] ?? '') ? trim($validated['welcome_channel_id']) : null,
                'ticket_category_id' => BotConfigService::isValidSnowflake($validated['ticket_category_id'] ?? '') ? trim($validated['ticket_category_id']) : null,
                'closed_category_id' => BotConfigService::isValidSnowflake($validated['closed_category_id'] ?? '') ? trim($validated['closed_category_id']) : null,
                'verified_role_id' => BotConfigService::isValidSnowflake($validated['verified_role_id'] ?? '') ? trim($validated['verified_role_id']) : null,
                'is_active' => true,
                'is_default_server' => $makeDefault,
                'assigned_at' => now(),
            ]
        );

        if ($makeDefault) {
            $botConfig->setActiveServer((int) $bot->discord_bot_settings_id, $guildId, true);
        } else {
            $botConfig->clearDiscordCache((int) $bot->discord_bot_settings_id);
        }

        return back()->with('success', "Server '{$assignment->server_name}' berhasil di-assign ke bot '{$bot->label}'!");
    }

    public function updateServerAssignment(Request $request, string $id, BotConfigService $botConfig)
    {
        $assignment = DiscordBotServer::findOrFail($id);
        $validated = $request->validate([
            'server_name' => ['nullable', 'string', 'max:255'],
            'welcome_channel_id' => ['nullable', 'string', 'max:64'],
            'ticket_category_id' => ['nullable', 'string', 'max:64'],
            'closed_category_id' => ['nullable', 'string', 'max:64'],
            'verified_role_id' => ['nullable', 'string', 'max:64'],
            'is_active' => ['nullable', 'boolean'],
            'is_default_server' => ['nullable', 'boolean'],
        ]);

        $assignment->update([
            'server_name' => !empty($validated['server_name']) ? trim($validated['server_name']) : $assignment->server_name,
            'welcome_channel_id' => BotConfigService::isValidSnowflake($validated['welcome_channel_id'] ?? '') ? trim($validated['welcome_channel_id']) : null,
            'ticket_category_id' => BotConfigService::isValidSnowflake($validated['ticket_category_id'] ?? '') ? trim($validated['ticket_category_id']) : null,
            'closed_category_id' => BotConfigService::isValidSnowflake($validated['closed_category_id'] ?? '') ? trim($validated['closed_category_id']) : null,
            'verified_role_id' => BotConfigService::isValidSnowflake($validated['verified_role_id'] ?? '') ? trim($validated['verified_role_id']) : null,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $assignment->is_active,
        ]);

        if (!empty($validated['is_default_server'])) {
            $botConfig->setActiveServer((int) $assignment->discord_bot_settings_id, (string) $assignment->discord_guilds_id, true);
        } else {
            $botConfig->clearDiscordCache((int) $assignment->discord_bot_settings_id);
        }

        return back()->with('success', "Pengaturan server '{$assignment->server_name}' berhasil diperbarui.");
    }

    public function selectServer(string $id, BotConfigService $botConfig)
    {
        $assignment = DiscordBotServer::findOrFail($id);
        $botConfig->setActiveServer((int) $assignment->discord_bot_settings_id, (string) $assignment->discord_guilds_id, true);

        return back()->with('success', "Server aktif beralih ke '{$assignment->server_name}' ({$assignment->discord_guilds_id}).");
    }

    public function unassignServer(string $id, BotConfigService $botConfig)
    {
        $assignment = DiscordBotServer::findOrFail($id);
        $botId = (int) $assignment->discord_bot_settings_id;
        $name = $assignment->server_name ?: $assignment->discord_guilds_id;
        $wasDefault = (bool) $assignment->is_default_server;

        $assignment->delete();

        if ($wasDefault) {
            $next = DiscordBotServer::where('discord_bot_settings_id', $botId)
                ->where('is_active', true)
                ->first();
            if ($next) {
                $botConfig->setActiveServer($botId, (string) $next->discord_guilds_id, true);
            } else {
                BotSetting::where('discord_bot_settings_id', $botId)->update(['guild_id' => null]);
                $botConfig->clearDiscordCache($botId);
            }
        } else {
            $botConfig->clearDiscordCache($botId);
        }

        return back()->with('success', "Server '{$name}' berhasil di-unassign dari bot.");
    }

    private function validateCommand(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:32'],
            'description' => ['required', 'string', 'min:2', 'max:100'],
            'handler_type' => ['required', Rule::in(array_keys(DiscordBotCommand::HANDLER_TYPES))],
            'response_template' => ['nullable', 'string', 'max:2000'],
            'embed_config' => ['nullable', 'array'],
            'embed_config.title' => ['nullable', 'string', 'max:256'],
            'embed_config.color' => ['nullable', 'string', 'max:16'],
            'embed_config.footer' => ['nullable', 'string', 'max:200'],
            'embed_config.image_url' => ['nullable', 'string', 'max:500'],
            'embed_config.thumbnail_url' => ['nullable', 'string', 'max:500'],
            'embed_config.ephemeral' => ['nullable', 'boolean'],
            'action_config' => ['nullable', 'array'],
            'action_config.discord_role_id' => ['nullable', 'string', 'max:64'],
            'default_member_permissions' => ['nullable', 'string', 'max:32'],
            'is_enabled' => ['nullable', 'boolean'],
            'sync_now' => ['nullable', 'boolean'],
        ]);
    }

    private function sanitizeCommandName(string $raw): string
    {
        $clean = strtolower(trim($raw));
        $clean = ltrim($clean, '/');
        $clean = preg_replace('/\s+/', '-', $clean);
        $clean = preg_replace('/[^a-z0-9_-]/', '', $clean);
        return mb_substr((string) $clean, 0, 32);
    }
}
