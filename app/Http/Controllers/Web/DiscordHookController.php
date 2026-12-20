<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordBotServer;
use App\Models\DiscordCustomEvent;
use App\Models\DiscordEventHook;
use App\Models\DiscordEventHookLog;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\BotProcessManager;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use App\Services\Discord\ScheduledEventRunner;
use App\Services\Subscription\SubscriptionGateService;
use Carbon\Carbon;
use Cron\CronExpression;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Inertia\Inertia;

class DiscordHookController extends Controller
{
    public function index(
        Request $request,
        BotConfigService $botConfig,
        DiscordRestService $discord,
        SubscriptionGateService $gate
    ) {
        $servers = collect($botConfig->activeServersForSelector($discord))
            ->map(fn ($s) => [
                'id' => (string) ($s['id'] ?? ''),
                'name' => (string) ($s['name'] ?? ('Server ' . ($s['id'] ?? ''))),
                'icon' => $s['icon'] ?? null,
                'is_default' => (bool) ($s['is_default'] ?? false),
            ])
            ->filter(fn ($s) => $s['id'] !== '')
            ->values();

        $validServerIds = $servers->pluck('id')->all();
        $requestedGuild = trim((string) ($request->query('guild_id') ?: $request->query('guild', '')));
        if ($requestedGuild !== '' && (empty($validServerIds) || in_array($requestedGuild, $validServerIds, true))) {
            $activeGuildId = $requestedGuild;
        } else {
            $activeGuildId = $botConfig->resolveSelectedGuildId(null, $discord) ?: ($servers->first()['id'] ?? null);
        }
        $forceRefresh = $request->boolean('refresh', false);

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
        $supportsScheduler = is_array($heartbeat) && !empty($heartbeat['supports_scheduler']);
        $needsRestart = $daemonRunning && (!$supportsHooks || !$supportsScheduler || $runningCodeVer !== $currentCodeVer);

        $scheduler = app(ScheduledEventRunner::class);
        $schedCache = Cache::get('discord_scheduler_status');
        $schedTickTs = is_array($schedCache) ? (int) ($schedCache['last_tick_ts'] ?? 0) : 0;
        $schedulerActive = $schedTickTs > 0 && (time() - $schedTickTs) < 60;

        $customEventsRaw = Schema::hasTable('discord.discord_custom_events')
            ? DiscordCustomEvent::orderByDesc('created_at')->get()
            : collect();

        $customEvents = $customEventsRaw->map(fn (DiscordCustomEvent $ce) => [
            'id' => $ce->discord_custom_events_id,
            'event_key' => $ce->event_key,
            'full_event_type' => $ce->fullEventType(),
            'name' => $ce->name,
            'description' => $ce->description ?? '',
            'icon' => $ce->icon ?: '⚡',
            'trigger_mode' => $ce->trigger_mode,
            'trigger_url' => $ce->triggerUrl(),
            'schedule_cron' => $ce->schedule_cron ?? '',
            'schedule_timezone' => $ce->schedule_timezone ?: 'Asia/Jakarta',
            'default_payload' => $ce->default_payload ?? [],
            'is_enabled' => (bool) $ce->is_enabled,
            'trigger_count' => (int) $ce->trigger_count,
            'last_triggered_at' => $ce->last_triggered_at?->toIso8601String(),
            'next_run_local' => $ce->trigger_mode === 'schedule' ? ($scheduler->nextRunInfo($ce)['next_run_local'] ?? null) : null,
        ])->values();

        $mergedEventCatalog = DiscordEventHook::EVENT_CATALOG;
        foreach ($customEventsRaw as $ce) {
            $mergedEventCatalog[$ce->fullEventType()] = $ce->toCatalogEntry();
        }

        $targetGuildIds = collect($servers)->pluck('id')
            ->merge([$activeGuildId])
            ->merge($hooks->pluck('discord_guilds_id'))
            ->filter(fn ($id) => is_string($id) && BotConfigService::isValidSnowflake($id))
            ->unique()
            ->take(10)
            ->values()
            ->all();

        $guildResourcesCache = null;
        $loadAllGuildResources = function () use (&$guildResourcesCache, $discord, $targetGuildIds, $forceRefresh): array {
            if ($guildResourcesCache !== null) {
                return $guildResourcesCache;
            }
            $guildResourcesCache = [];
            if (!$discord->isConfigured()) {
                return $guildResourcesCache;
            }
            foreach ($targetGuildIds as $gid) {
                $rawChannels = $discord->getChannels($gid, $forceRefresh);
                $channelErr = empty($rawChannels) ? $discord->getLastError() : null;
                $rawRoles = $discord->getRoles($gid, $forceRefresh);
                $roleErr = empty($rawRoles) ? $discord->getLastError() : null;
                $rawMembers = $discord->getAllMembers($gid, 1, $forceRefresh);
                $rawEmojis = $discord->getGuildEmojis($gid, $forceRefresh);

                $guildResourcesCache[$gid] = [
                    'channels' => collect($rawChannels)
                        ->filter(fn ($c) => in_array((int) ($c['type'] ?? 0), [0, 5], true))
                        ->map(fn ($c) => [
                            'id' => (string) $c['id'],
                            'name' => (string) $c['name'],
                            'type' => (int) ($c['type'] ?? 0),
                        ])
                        ->values()
                        ->all(),
                    'voiceChannels' => collect($rawChannels)
                        ->filter(fn ($c) => in_array((int) ($c['type'] ?? 0), [2, 13], true))
                        ->map(fn ($c) => [
                            'id' => (string) $c['id'],
                            'name' => (string) $c['name'],
                            'type' => (int) ($c['type'] ?? 0),
                        ])
                        ->values()
                        ->all(),
                    'roles' => collect($rawRoles)
                        ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone')
                        ->map(fn ($r) => [
                            'id' => (string) $r['id'],
                            'name' => (string) $r['name'],
                            'color' => $r['color'] ?? '#5865F2',
                            'managed' => !empty($r['managed']),
                        ])
                        ->values()
                        ->all(),
                    'members' => collect($rawMembers)
                        ->filter(fn ($m) => !empty($m['id']))
                        ->sortBy(fn ($m) => !empty($m['isBot']) ? 1 : 0)
                        ->take(250)
                        ->map(fn ($m) => [
                            'id' => (string) $m['id'],
                            'username' => (string) ($m['username'] ?? $m['id']),
                            'displayName' => (string) ($m['displayName'] ?? $m['username'] ?? $m['id']),
                            'avatar' => (string) ($m['avatar'] ?? 'https://cdn.discordapp.com/embed/avatars/0.png'),
                            'isBot' => !empty($m['isBot']),
                        ])
                        ->values()
                        ->all(),
                    'emojis' => collect($rawEmojis)
                        ->filter(fn ($e) => !empty($e['id']) && !empty($e['name']))
                        ->map(fn ($e) => [
                            'id' => (string) $e['id'],
                            'name' => (string) $e['name'],
                            'animated' => !empty($e['animated']),
                            'url' => (string) ($e['url'] ?? ''),
                        ])
                        ->values()
                        ->all(),
                    'error' => $channelErr ?: $roleErr,
                ];
            }
            return $guildResourcesCache;
        };

        return Inertia::render('Discord/Hooks', [
            'hooks' => $hooks,
            'logs' => $logs,
            'customEvents' => $customEvents,
            'servers' => $servers,
            'activeGuildId' => $activeGuildId,
            'eventCatalog' => $mergedEventCatalog,
            'actionCatalog' => DiscordEventHook::ACTION_CATALOG,
            'hasFeature' => $hasFeature,
            'discordConfigured' => $discord->isConfigured(),
            'botDaemonState' => [
                'running' => $daemonRunning,
                'needs_restart' => $needsRestart,
                'supports_hooks' => $supportsHooks,
                'pid' => $daemonRunning ? ($heartbeat['pid'] ?? null) : null,
            ],
            'schedulerStatus' => [
                'active' => $schedulerActive,
                'last_tick_at' => is_array($schedCache) ? ($schedCache['last_tick_at'] ?? null) : null,
                'last_tick_ago_sec' => $schedTickTs > 0 ? max(0, time() - $schedTickTs) : null,
                'source' => is_array($schedCache) ? ($schedCache['source'] ?? null) : null,
                'server_time_wib' => Carbon::now('Asia/Jakarta')->format('H:i:s'),
                'server_date_wib' => Carbon::now('Asia/Jakarta')->format('d M Y'),
                'server_time_utc' => Carbon::now('UTC')->format('H:i:s'),
                'checked_events' => is_array($schedCache)
                    ? (int) ($schedCache['checked_events'] ?? 0)
                    : $customEventsRaw->where('trigger_mode', 'schedule')->where('is_enabled', true)->count(),
                'last_error' => is_array($schedCache) ? ($schedCache['last_error'] ?? null) : null,
            ],
            'guildResources' => Inertia::defer(fn () => $loadAllGuildResources(), 'discord_resources'),
            'channels' => Inertia::defer(fn () => $activeGuildId ? ($loadAllGuildResources()[$activeGuildId]['channels'] ?? []) : [], 'discord_resources'),
            'voiceChannels' => Inertia::defer(fn () => $activeGuildId ? ($loadAllGuildResources()[$activeGuildId]['voiceChannels'] ?? []) : [], 'discord_resources'),
            'roles' => Inertia::defer(fn () => $activeGuildId
                ? collect($loadAllGuildResources()[$activeGuildId]['roles'] ?? [])
                    ->filter(fn ($r) => empty($r['managed']))
                    ->values()
                    ->all()
                : [], 'discord_resources'),
            'discordError' => Inertia::defer(fn () => $activeGuildId ? ($loadAllGuildResources()[$activeGuildId]['error'] ?? null) : null, 'discord_resources'),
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

    public function storeCustomEvent(Request $request, SubscriptionGateService $gate)
    {
        if (!$gate->hasFeature('welcome_hooks', null, $request->user())) {
            return back()->with('error', 'Fitur Custom Events tersedia mulai paket Pro.');
        }

        $data = $this->validateCustomEvent($request);

        if (DiscordCustomEvent::where('event_key', $data['event_key'])->exists()) {
            return back()->withErrors(['event_key' => "Event key '{$data['event_key']}' sudah digunakan."]);
        }

        $ce = DiscordCustomEvent::create($data);

        return back()->with('success', "✨ Custom Event '{$ce->name}' ({$ce->fullEventType()}) berhasil dibuat!");
    }

    public function updateCustomEvent(Request $request, string $id, SubscriptionGateService $gate)
    {
        if (!$gate->hasFeature('welcome_hooks', null, $request->user())) {
            return back()->with('error', 'Fitur Custom Events tersedia mulai paket Pro.');
        }

        $ce = DiscordCustomEvent::findOrFail($id);
        $data = $this->validateCustomEvent($request, $ce);

        if ($data['event_key'] !== $ce->event_key && DiscordCustomEvent::where('event_key', $data['event_key'])->exists()) {
            return back()->withErrors(['event_key' => "Event key '{$data['event_key']}' sudah digunakan."]);
        }

        $oldType = $ce->fullEventType();
        $ce->update($data);
        $newType = $ce->fullEventType();

        // Keep linked hooks in sync if event_key changed
        if ($oldType !== $newType) {
            DiscordEventHook::where('event_type', $oldType)->update(['event_type' => $newType]);
        }

        return back()->with('success', "Custom Event '{$ce->name}' berhasil diperbarui.");
    }

    public function triggerCustomEvent(Request $request, string $id, DiscordHookDispatcher $dispatcher)
    {
        $ce = DiscordCustomEvent::findOrFail($id);
        $defaults = is_array($ce->default_payload) ? $ce->default_payload : [];

        $context = array_merge([
            'event_name' => $ce->name,
            'event_key' => $ce->event_key,
            'trigger_source' => 'manual_dashboard',
            'username' => $request->user()?->username ?? 'Admin',
            'display_name' => $request->user()?->name ?? 'Admin Dashboard',
            'message' => (string) ($request->input('message') ?: ($defaults['message'] ?? "Custom event '{$ce->name}' dijalankan manual.")),
        ], $defaults);

        $results = $dispatcher->dispatch($ce->fullEventType(), $context, $ce->global_departemen_id);
        $ce->increment('trigger_count');
        $ce->forceFill(['last_triggered_at' => now()])->save();

        if (count($results) === 0) {
            return back()->with('warning', "Custom Event '{$ce->name}' berhasil dipicu, tetapi belum ada Event Hook aktif yang mendengarkan event ini.");
        }

        $okCount = collect($results)->where('ok', true)->count();
        return back()->with('success', "🚀 Custom Event '{$ce->name}' berhasil memicu {$okCount}/" . count($results) . ' hook aktif!');
    }

    public function destroyCustomEvent(string $id)
    {
        $ce = DiscordCustomEvent::findOrFail($id);
        $name = $ce->name;
        $ce->delete();

        return back()->with('success', "Custom Event '{$name}' berhasil dihapus.");
    }

    public function runScheduledNow(ScheduledEventRunner $scheduler)
    {
        $res = $scheduler->runDueEventsDetailed('web_manual_check');

        if ($res['dispatched'] > 0) {
            return back()->with(
                'success',
                "⏰ {$res['dispatched']} jadwal jatuh tempo berhasil dijalankan ({$res['hooks_succeeded']}/{$res['hooks_triggered']} hook OK) pada {$res['server_time_wib']} WIB."
            );
        }

        $soonest = null;
        $soonestIso = null;
        if (Schema::hasTable('discord.discord_custom_events')) {
            $scheduledEvents = DiscordCustomEvent::where('trigger_mode', 'schedule')
                ->where('is_enabled', true)
                ->get();

            foreach ($scheduledEvents as $ce) {
                $info = $scheduler->nextRunInfo($ce);
                if (!empty($info['next_run_iso']) && ($soonestIso === null || $info['next_run_iso'] < $soonestIso)) {
                    $soonestIso = $info['next_run_iso'];
                    $soonest = "{$ce->name} ({$info['next_run_local']})";
                }
            }
        }

        $nextText = $soonest ? " Jadwal berikutnya: {$soonest}." : '';
        return back()->with(
            'success',
            "🕒 Cek selesai pada {$res['server_time_wib']} WIB — {$res['checked']} jadwal aktif diperiksa, belum ada yang jatuh tempo menit ini.{$nextText}"
        );
    }

    private function validateCustomEvent(Request $request, ?DiscordCustomEvent $existing = null): array
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'event_key' => ['nullable', 'string', 'max:70'],
            'description' => ['nullable', 'string', 'max:500'],
            'icon' => ['nullable', 'string', 'max:16'],
            'trigger_mode' => ['required', 'in:webhook,schedule,manual'],
            'schedule_cron' => ['nullable', 'string', 'max:64'],
            'schedule_timezone' => ['nullable', 'string', 'max:64'],
            'default_message' => ['nullable', 'string', 'max:1000'],
            'is_enabled' => ['nullable', 'boolean'],
        ]);

        $rawKey = trim((string) ($validated['event_key'] ?? ''));
        $slug = Str::slug($rawKey !== '' ? $rawKey : $validated['name'], '_');
        if ($slug === '') {
            $slug = 'custom_event_' . Str::lower(Str::random(5));
        }

        $cron = trim((string) ($validated['schedule_cron'] ?? ''));
        if ($validated['trigger_mode'] === 'schedule') {
            if ($cron === '' || !CronExpression::isValidExpression($cron)) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'schedule_cron' => 'Format jadwal cron tidak valid (contoh: 0 20 * * * untuk setiap hari jam 20:00).',
                ]);
            }
        }

        $payload = is_array($existing?->default_payload) ? $existing->default_payload : [];
        if (array_key_exists('default_message', $validated)) {
            $payload['message'] = (string) ($validated['default_message'] ?? '');
        }

        return [
            'name' => trim($validated['name']),
            'event_key' => substr($slug, 0, 70),
            'description' => trim((string) ($validated['description'] ?? '')) ?: null,
            'icon' => trim((string) ($validated['icon'] ?? '')) ?: '⚡',
            'trigger_mode' => $validated['trigger_mode'],
            'schedule_cron' => $validated['trigger_mode'] === 'schedule' ? $cron : null,
            'schedule_timezone' => trim((string) ($validated['schedule_timezone'] ?? '')) ?: 'Asia/Jakarta',
            'default_payload' => $payload,
            'is_enabled' => array_key_exists('is_enabled', $validated) ? (bool) $validated['is_enabled'] : true,
        ];
    }

    /**
     * @return array{attributes:array<string,mixed>,webhook_secret:?string}
     */
    private function validateHook(Request $request): array
    {
        $validEvents = array_keys(DiscordEventHook::EVENT_CATALOG);
        if (Schema::hasTable('discord.discord_custom_events')) {
            foreach (DiscordCustomEvent::pluck('event_key') as $key) {
                $validEvents[] = 'custom:' . $key;
            }
        }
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
