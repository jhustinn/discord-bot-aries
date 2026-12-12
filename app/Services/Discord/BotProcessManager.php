<?php

namespace App\Services\Discord;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;

class BotProcessManager
{
    public function __construct(private BotConfigService $config)
    {
    }

    public function pidFile(): string
    {
        return storage_path('app/discord-bot.pid');
    }

    public function logFile(): string
    {
        return storage_path('logs/discord-bot.log');
    }

    /**
     * Resolve a valid CLI PHP binary (safe under PHP-FPM on Linux & Windows).
     */
    public function resolvePhpCliBinary(): string
    {
        $explicit = env('PHP_CLI_BINARY');
        if ($explicit && is_executable($explicit)) {
            return $explicit;
        }

        if (PHP_OS_FAMILY === 'Windows') {
            $binary = PHP_BINARY;
            if ($binary && is_file($binary) && !str_contains(strtolower($binary), 'php-cgi')) {
                return $binary;
            }
            return 'php';
        }

        // Linux / macOS: avoid php-fpm / php-cgi binaries
        $binary = PHP_BINARY;
        if ($binary && is_executable($binary) && !preg_match('/(fpm|cgi)/i', basename($binary))) {
            return $binary;
        }

        foreach (['/usr/bin/php8.4', '/usr/bin/php8.3', '/usr/local/bin/php', '/usr/bin/php'] as $candidate) {
            if (is_executable($candidate)) {
                return $candidate;
            }
        }

        $which = trim((string) @shell_exec('which php 2>/dev/null'));
        return $which !== '' ? $which : 'php';
    }

    public function getPid(): ?int
    {
        $file = $this->pidFile();
        if (!is_file($file)) {
            return null;
        }
        $pid = (int) trim((string) @file_get_contents($file));
        return $pid > 0 ? $pid : null;
    }

    public function isPidAlive(?int $pid): bool
    {
        if (!$pid || $pid <= 0) {
            return false;
        }

        if (PHP_OS_FAMILY === 'Windows') {
            $out = (string) @shell_exec("tasklist /FI \"PID eq {$pid}\" /NH 2>NUL");
            return str_contains($out, (string) $pid);
        }

        if (function_exists('posix_kill')) {
            return @posix_kill($pid, 0);
        }

        $out = trim((string) @shell_exec("ps -p {$pid} -o pid= 2>/dev/null"));
        return $out !== '';
    }

    public function isRunning(): bool
    {
        $heartbeat = Cache::get('discord_bot_heartbeat');
        if (is_array($heartbeat) && isset($heartbeat['timestamp']) && (time() - (int) $heartbeat['timestamp']) < 60) {
            return true;
        }

        return $this->isPidAlive($this->getPid());
    }

    public function start(): array
    {
        $token = (string) ($this->config->get('discord_token') ?? '');
        if ($token === '') {
            return [
                'ok' => false,
                'message' => 'Discord Bot Token belum diisi. Masukkan token di panel konfigurasi terlebih dahulu.',
            ];
        }

        if ($this->isRunning()) {
            return [
                'ok' => true,
                'pid' => $this->getPid(),
                'message' => 'Bot Discord sudah berjalan dan terhubung.',
            ];
        }

        Cache::forget('discord_bot_stop_requested');

        $logFile = $this->logFile();
        File::ensureDirectoryExists(dirname($logFile));
        File::ensureDirectoryExists(dirname($this->pidFile()));

        $banner = "\n[" . now()->toDateTimeString() . "] [ADMIN] Starting Native Laravel Discord Bot...\n";
        @file_put_contents($logFile, $banner, FILE_APPEND);

        $php = $this->resolvePhpCliBinary();
        $artisan = base_path('artisan');
        $pid = null;

        if (PHP_OS_FAMILY === 'Windows') {
            $errLog = storage_path('logs/discord-bot-err.log');
            $psCmd = sprintf(
                '$p = Start-Process -FilePath %s -ArgumentList @(%s, "discord:run") -WorkingDirectory %s -RedirectStandardOutput %s -RedirectStandardError %s -WindowStyle Hidden -PassThru; Write-Output $p.Id',
                escapeshellarg($php),
                escapeshellarg($artisan),
                escapeshellarg(base_path()),
                escapeshellarg($logFile),
                escapeshellarg($errLog)
            );
            $out = trim((string) @shell_exec('powershell -NoProfile -Command ' . escapeshellarg($psCmd)));
            if (is_numeric($out) && (int) $out > 0) {
                $pid = (int) $out;
            }
        } else {
            // Fully detach from PHP-FPM session & stdin so worker recycle / SIGHUP never kills the bot
            $setsid = trim((string) @shell_exec('which setsid 2>/dev/null'));
            $prefix = $setsid !== '' ? escapeshellarg($setsid) . ' ' : 'nohup ';
            $cmd = sprintf(
                '%s%s %s discord:run < /dev/null >> %s 2>&1 & echo $!',
                $prefix,
                escapeshellarg($php),
                escapeshellarg($artisan),
                escapeshellarg($logFile)
            );
            $out = trim((string) @shell_exec($cmd));
            if (is_numeric($out) && (int) $out > 0) {
                $pid = (int) $out;
            }
        }

        if ($pid) {
            @file_put_contents($this->pidFile(), (string) $pid);
            Cache::put('discord_bot_connecting', [
                'pid' => $pid,
                'started_at' => time(),
            ], 30);

            return [
                'ok' => true,
                'pid' => $pid,
                'message' => "Bot Discord sedang menghubungkan ke Gateway (PID: {$pid}). Status akan otomatis berubah ke Online dalam beberapa detik.",
            ];
        }

        return [
            'ok' => false,
            'message' => 'Gagal menjalankan background process `php artisan discord:run`. Pastikan fungsi exec/shell_exec tidak diblokir di PHP server.',
        ];
    }

    public function stop(): array
    {
        // 1. Signal graceful shutdown ONLY to instances started before this timestamp
        Cache::put('discord_bot_stop_before', time(), 120);

        $pidsToKill = [];
        if ($filePid = $this->getPid()) {
            $pidsToKill[] = $filePid;
        }
        $heartbeat = Cache::get('discord_bot_heartbeat');
        if (is_array($heartbeat) && !empty($heartbeat['pid'])) {
            $pidsToKill[] = (int) $heartbeat['pid'];
        }
        $pidsToKill = array_values(array_unique(array_filter($pidsToKill, fn ($p) => $p > 0)));

        foreach ($pidsToKill as $pid) {
            if ($this->isPidAlive($pid)) {
                if (PHP_OS_FAMILY === 'Windows') {
                    @shell_exec("taskkill /F /PID {$pid} 2>NUL");
                } else {
                    if (function_exists('posix_kill')) {
                        @posix_kill($pid, 15); // SIGTERM
                        usleep(300000);
                        if ($this->isPidAlive($pid)) {
                            @posix_kill($pid, 9); // SIGKILL fallback
                        }
                    } else {
                        @shell_exec("kill -15 {$pid} 2>/dev/null; sleep 0.3; kill -9 {$pid} 2>/dev/null");
                    }
                }
            }
        }

        // Extra Linux safety: terminate any stray `artisan discord:run` process started outside PID file
        if (PHP_OS_FAMILY !== 'Windows') {
            @shell_exec('pkill -f "artisan discord:run" 2>/dev/null');
        }

        if (is_file($this->pidFile())) {
            @unlink($this->pidFile());
        }

        Cache::forget('discord_bot_heartbeat');
        Cache::forget('discord_bot_connecting');

        @file_put_contents(
            $this->logFile(),
            "[" . now()->toDateTimeString() . "] [ADMIN] Bot disconnected from Admin Panel.\n",
            FILE_APPEND
        );

        return [
            'ok' => true,
            'message' => 'Bot Discord berhasil diputus (Disconnected).',
        ];
    }

    public function restart(): array
    {
        $this->stop();
        usleep(1200000); // 1.2s to let old socket close cleanly
        return $this->start();
    }

    public function getLogs(int $maxLines = 80): array
    {
        $file = $this->logFile();
        if (!is_file($file)) {
            return [];
        }

        $content = (string) @file_get_contents($file);
        if ($content === '') {
            return [];
        }

        // Strip ANSI escape codes
        $clean = preg_replace('/\x1B\[[0-9;]*[A-Za-z]/', '', $content);
        $lines = preg_split('/\r?\n/', trim((string) $clean));
        return array_slice($lines, -$maxLines);
    }

    public function clearLogs(): void
    {
        if (is_file($this->logFile())) {
            @file_put_contents($this->logFile(), '');
        }
    }
}
