<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordBotServer;
use App\Models\DiscordEventHook;
use App\Models\DiscordEventHookLog;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\BotProcessManager;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class DiscordHookController extends Controller
{
    public function index(
        Request $request,
        BotConfigService $botConfig,
        DiscordRestService $discord,
        SubscriptionGateService $gate
    ) {
        $servers = DiscordBotServer::where('is_active', true)
            ->orderByDesc('is_default_server')
            ->orderBy('server_name')
            ->get()
            ->map(fn ($s) => [
                'id' => (string) $s->discord_guilds_id,
                'name' => $s->server_name ?: ('Server ' . $s->discord_guilds_id),
                'icon' => $s->server_icon,
                'is_default' => (bool) $s->is_default_server,
            ])
            ->values();

        $requestedGuild = trim((string) $request->query('guild_id', ''));
        $activeGuildId = $requestedGuild !== ''
            ? $requestedGuild
            : ($discord->getGuildId() ?: ($servers->first()['id'] ?? null));

        $hooks = DiscordEventHook::orderByDesc('is_enabled')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (DiscordEventHook $h) => [
                'id' => $h->discord_event_hooks_id,
                'name' => $h->name,
                'discord_guilds_id' => $h->discord_guilds_id,
                'event_type' => $h->event_type,
                'action_type' => $h->action_type,
                'channel_id' => $h->channel_id,
                'role_id' => $h->role_id,
                'webhook_url' => $h->webhook_url,
                'has_webhook_secret' => !empty($h->webhook_secret_encrypted),
                'webhook_secret_preview' => $h->maskedWebhookSecret(),
                'filter_config' => $h->filter_config ?? [],
                'message_template' => $h->message_template ?? '',
                'embed_config' => $h->embed_config ?? [],
                'is_enabled' => (bool) $h->is_enabled,
                'trigger_count' => (int) $h->trigger_count,
                'last_triggered_at' => $h->last_triggered_at?->toIso8601String(),
                'last_error' => $h->last_error,
                'created_at' => $h->created_at?->toIso8601String(),
            ]);

        $logs = DiscordEventHookLog::with('hook:discord_event_hooks_id,name')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get()
            ->map(fn (DiscordEventHookLog $l) => [
                'id' => $l->discord_event_hook_logs_id,
                'hook_id' => $l->discord_event_hooks_id,
                'hook_name' => $l->hook?->name ?? 'Deleted Hook',
                'event_type' => $l->event_type,
                'action_type' => $l->action_type,
                'status' => $l->status,
                'http_status' => $l->http_status,
                'target' => $l->target,
                'summary' => $l->summary,
                'duration_ms' => $l->duration_ms,
                'created_at' => $l->created_at?->toIso8601String(),
            ]);

        $hasFeature = $gate->hasFeature('welcome_hooks', null, $request->user());

        $heartbeat = Cache::get('discord_bot_heartbeat');
        $daemonRunning = is_array($heartbeat) && (time() - (int) ($heartbeat['timestamp'] ?? 0)) < 60;
        $currentCodeVer = DiscordHookDispatcher::currentCodeVersion();
        $runningCodeVer = is_array($heartbeat) ? ($heartbeat['code_version'] ?? null) : null;
        $supportsHooks = is_array($heartbeat) && !empty($heartbeat['supports_hooks']);
        $needsRestart = $daemonRunning && (!$supportsHooks || $runningCodeVer !== $currentCodeVer);

        return Inertia::render('Discord/Hooks', [
            'hooks' => $hooks,
            'logs' => $logs,
            'servers' => $servers,
            'activeGuildId' => $activeGuildId,
            'eventCatalog' => DiscordEventHook::EVENT_CATALOG,
            'actionCatalog' => DiscordEventHook::ACTION_CATALOG,
            'hasFeature' => $hasFeature,
            'discordConfigured' => $discord->isConfigured(),
            'botDaemonState' => [
                'running' => $daemonRunning,
                'needs_restart' => $needsRestart,
                'supports_hooks' => $supportsHooks,
                'pid' => $daemonRunning ? ($heartbeat['pid'] ?? null) : null,
            ],
            'channels' => Inertia::defer(function () use ($discord, $activeGuildId) {
                if (!$discord->isConfigured() || !$activeGuildId) {
                    return [];
                }
                return collect($discord->getChannels($activeGuildId))
                    ->filter(fn ($c) => in_array((int) ($c['type'] ?? 0), [0, 5], true))
                    ->map(fn ($c) => [
                        'id' => (string) $c['id'],
                        'name' => (string) $c['name'],
                        'type' => (int) ($c['type'] ?? 0),
                    ])
                    ->values()
                    ->all();
            }),
            'roles' => Inertia::defer(function () use ($discord, $activeGuildId) {
                if (!$discord->isConfigured() || !$activeGuildId) {
                    return [];
                }
                return collect($discord->getRoles($activeGuildId))
                    ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone' && empty($r['managed']))
                    ->map(fn ($r) => [
                        'id' => (string) $r['id'],
                        'name' => (string) $r['name'],
                        'color' => $r['color'] ?? '#5865F2',
                    ])
                    ->values()
                    ->all();
            }),
        ]);
    }

    public function store(Request $request, SubscriptionGateService $gate)
    {
        if (!$gate->hasFeature('welcome_hooks', null, $request->user())) {
            return back()->with('error', 'Fitur Event Hooks & Welcome Bot tersedia mulai paket Pro. Silakan upgrade di Billing.');
        }

        $data = $this->validateHook($request);

        $hook = new DiscordEventHook($data['attributes']);
        if (!empty($data['webhook_secret'])) {
            $hook->setWebhookSecret($data['webhook_secret']);
        }
        $hook->save();

        return back()->with('success', "Event Hook '{$hook->name}' berhasil dibuat dan aktif!");
    }

    public function update(Request $request, string $id, SubscriptionGateService $gate)
    {
        if (!$gate->hasFeature('welcome_hooks', null, $request->user())) {
            return back()->with('error', 'Fitur Event Hooks & Welcome Bot tersedia mulai paket Pro.');
        }

        $hook = DiscordEventHook::findOrFail($id);
        $data = $this->validateHook($request);

        $hook->fill($data['attributes']);
        if ($request->boolean('clear_webhook_secret')) {
            $hook->setWebhookSecret(null);
        } elseif (!empty($data['webhook_secret'])) {
            $hook->setWebhookSecret($data['webhook_secret']);
        }
        $hook->save();

        return back()->with('success', "Event Hook '{$hook->name}' berhasil diperbarui.");
    }

    public function toggle(string $id)
    {
        $hook = DiscordEventHook::findOrFail($id);
        $hook->update(['is_enabled' => !$hook->is_enabled]);

        $state = $hook->is_enabled ? 'diaktifkan' : 'dinonaktifkan';
        return back()->with('success', "Event Hook '{$hook->name}' berhasil {$state}.");
    }

    public function test(Request $request, string $id, DiscordHookDispatcher $dispatcher)
    {
        $hook = DiscordEventHook::findOrFail($id);

        $overrides = [];
        if ($request->filled('test_user_id')) {
            $overrides['user_id'] = trim((string) $request->input('test_user_id'));
        }
        if ($request->filled('test_message')) {
            $overrides['message'] = (string) $request->input('test_message');
        }

        $result = $dispatcher->testHook($hook, $overrides);

        if ($result['ok']) {
            return back()->with('success', "✅ {$result['summary']} ({$result['duration_ms']}ms)");
        }

        return back()->with('error', "❌ Test gagal ({$result['duration_ms']}ms): {$result['summary']}");
    }

    public function destroy(string $id)
    {
        $hook = DiscordEventHook::findOrFail($id);
        $name = $hook->name;
        $hook->delete();

        return back()->with('success', "Event Hook '{$name}' berhasil dihapus.");
    }

    public function clearLogs()
    {
        DiscordEventHookLog::query()->delete();

        return back()->with('success', 'Seluruh riwayat log eksekusi Event Hook berhasil dibersihkan.');
    }

    public function restartBot(BotProcessManager $processManager)
    {
        $res = $processManager->restart();

        if (!empty($res['ok'])) {
            return back()->with('success', '🔄 Bot Discord sedang di-restart dengan kode Event Hooks terbaru! Tunggu ~5 detik lalu tes kirim pesan di Discord.');
        }

        return back()->with('error', $res['message'] ?? 'Gagal me-restart bot daemon.');
    }

    /**
     * @return array{attributes:array<string,mixed>,webhook_secret:?string}
     */
    private function validateHook(Request $request): array
    {
        $validEvents = array_keys(DiscordEventHook::EVENT_CATALOG);
        $validActions = array_keys(DiscordEventHook::ACTION_CATALOG);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'discord_guilds_id' => ['nullable', 'string', 'max:64'],
            'event_type' => ['required', 'in:' . implode(',', $validEvents)],
            'action_type' => ['required', 'in:' . implode(',', $validActions)],
            'channel_id' => ['nullable', 'string', 'max:64'],
            'role_id' => ['nullable', 'string', 'max:64'],
            'webhook_url' => ['nullable', 'url', 'max:1000'],
            'webhook_secret' => ['nullable', 'string', 'max:255'],
            'message_template' => ['nullable', 'string', 'max:4000'],
            'filter_config' => ['nullable', 'array'],
            'embed_config' => ['nullable', 'array'],
            'is_enabled' => ['nullable', 'boolean'],
        ]);

        // Normalize keywords list cleanly
        $filterCfg = $validated['filter_config'] ?? [];
        if (isset($filterCfg['keywords']) && is_string($filterCfg['keywords'])) {
            $filterCfg['keywords'] = array_values(array_filter(array_map('trim', explode(',', $filterCfg['keywords']))));
        }

        return [
            'attributes' => [
                'name' => $validated['name'],
                'discord_guilds_id' => ($validated['discord_guilds_id'] ?? '') !== '' ? $validated['discord_guilds_id'] : null,
                'event_type' => $validated['event_type'],
                'action_type' => $validated['action_type'],
                'channel_id' => ($validated['channel_id'] ?? '') !== '' ? $validated['channel_id'] : null,
                'role_id' => ($validated['role_id'] ?? '') !== '' ? $validated['role_id'] : null,
                'webhook_url' => ($validated['webhook_url'] ?? '') !== '' ? $validated['webhook_url'] : null,
                'filter_config' => $filterCfg,
                'message_template' => $validated['message_template'] ?? '',
                'embed_config' => $validated['embed_config'] ?? [],
                'is_enabled' => array_key_exists('is_enabled', $validated) ? (bool) $validated['is_enabled'] : true,
            ],
            'webhook_secret' => !empty($validated['webhook_secret']) ? trim((string) $validated['webhook_secret']) : null,
        ];
    }
}
