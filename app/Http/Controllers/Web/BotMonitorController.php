<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordBotCommand;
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
        DiscordRestService $discord,
        BotConfigService $botConfig,
        BotProcessManager $processManager,
        DepartemenContext $depContext
    ) {
        $depId = $depContext->currentId();
        if ($depId) {
            DiscordBotCommand::ensureDefaultsForDepartemen($depId);
        }

        $botStatus = $discord->getBotStatus();
        $appInfo = $discord->getApplicationInfo();
        $setting = $botConfig->current();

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

        $discordRoles = collect($discord->isConfigured() ? $discord->getRoles() : [])
            ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone' && empty($r['managed']))
            ->values()
            ->toArray();

        $botProfile = [
            'username' => $botStatus['bot']['username'] ?? ($setting?->bot_name ?: ''),
            'description' => $appInfo['description'] ?? ($setting?->bot_description ?: ''),
            'avatar_url' => $botStatus['bot']['avatar'] ?? ($setting?->bot_avatar_url ?: ''),
            'banner_url' => $setting?->bot_banner_url ?: '',
            'status' => $setting?->bot_status ?: 'online',
            'activity_type' => $setting?->bot_activity_type ?: 'watching',
            'activity_text' => $setting?->bot_activity_text ?: 'Clan Verification & Wars',
        ];

        return Inertia::render('BotMonitor/Index', [
            'botStatus' => $botStatus,
            'botConfig' => $botConfig->maskedForUi(),
            'botProfile' => $botProfile,
            'botCommands' => $commands,
            'handlerTypes' => DiscordBotCommand::HANDLER_TYPES,
            'discordRoles' => $discordRoles,
            'botLogs' => $processManager->getLogs(80),
            'phpCliBinary' => $processManager->resolvePhpCliBinary(),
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
