<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\BotProcessManager;
use App\Services\Discord\DiscordRestService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class BotMonitorController extends Controller
{
    public function index(
        DiscordRestService $discord,
        BotConfigService $botConfig,
        BotProcessManager $processManager
    ) {
        return Inertia::render('BotMonitor/Index', [
            'botStatus' => $discord->getBotStatus(),
            'botConfig' => $botConfig->maskedForUi(),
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

    public function clearLogs(BotProcessManager $processManager)
    {
        $processManager->clearLogs();
        return back()->with('success', 'Log konsol bot dibersihkan.');
    }
}
