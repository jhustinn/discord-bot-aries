import React, { useEffect, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface BotStatus {
    status: 'online' | 'connecting' | 'rest-only' | 'offline';
    daemonRunning: boolean;
    isConnecting?: boolean;
    pid?: number | null;
    bot: { id: string; username: string; tag: string; avatar: string } | null;
    uptime: { seconds: number; formatted: string };
    latency: { ws: number };
    system: {
        phpVersion: string;
        laravelVersion: string;
        discordPhpVersion: string;
        platform: string;
        memoryMb: number;
        architecture: string;
    };
    guild: {
        id: string;
        name: string;
        icon: string | null;
        memberCount: number;
        channels: { total: number; text: number; voice: number; categories: number };
        rolesCount: number;
    } | null;
    stats: { activeTickets: number; verifiedPlayers: number };
    ocrEngine: string;
    commands: { name: string; description: string }[];
}

interface BotConfigProps {
    has_discord_token: boolean;
    discord_token_preview: string;
    guild_id: string;
    welcome_channel_id: string;
    ticket_category_id: string;
    closed_category_id: string;
    verified_role_id: string;
    has_gemini_api_key: boolean;
    gemini_api_key_preview: string;
    ocr_api_key: string;
    auto_reconnect: boolean;
}

interface Props {
    botStatus: BotStatus;
    botConfig: BotConfigProps;
    botLogs: string[];
    phpCliBinary: string;
}

export default function BotMonitorIndex({ botStatus, botConfig, botLogs, phpCliBinary }: Props) {
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [showConfig, setShowConfig] = useState<boolean>(!botConfig.has_discord_token);
    const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
    const [showTokenInput, setShowTokenInput] = useState<boolean>(false);

    const { data, setData, post, processing } = useForm({
        discord_token: '',
        guild_id: botConfig.guild_id || '',
        welcome_channel_id: botConfig.welcome_channel_id || '',
        ticket_category_id: botConfig.ticket_category_id || '',
        closed_category_id: botConfig.closed_category_id || '',
        verified_role_id: botConfig.verified_role_id || '',
        gemini_api_key: '',
        ocr_api_key: botConfig.ocr_api_key || 'helloworld',
        auto_reconnect: botConfig.auto_reconnect ?? true,
        connect_after_save: false,
    });

    // Live auto-refresh every 5s when enabled (or every 3s while connecting)
    useEffect(() => {
        if (!autoRefresh && !botStatus.isConnecting) return;
        const intervalMs = botStatus.isConnecting ? 3000 : 8000;
        const timer = setInterval(() => {
            router.reload({ only: ['botStatus', 'botLogs'] });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [autoRefresh, botStatus.isConnecting]);

    const runAction = (name: string, url: string) => {
        setBusyAction(name);
        router.post(url, {}, {
            preserveScroll: true,
            onFinish: () => {
                setBusyAction(null);
                setTimeout(() => router.reload({ only: ['botStatus', 'botLogs'] }), 1500);
            },
        });
    };

    const handleSaveConfig = (connectAfter: boolean) => {
        setData('connect_after_save', connectAfter);
        router.post(
            '/bot-monitor/config',
            { ...data, connect_after_save: connectAfter },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setData('discord_token', '');
                    setData('gemini_api_key', '');
                    if (connectAfter) {
                        setShowConfig(false);
                        setTimeout(() => router.reload({ only: ['botStatus', 'botLogs'] }), 2000);
                    }
                },
            }
        );
    };

    const badgeStyle =
        botStatus.status === 'online'
            ? 'bg-success-50 text-success-700 border-success-200 dark:bg-success-500/15 dark:text-success-400 dark:border-success-500/30'
            : botStatus.status === 'connecting'
            ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-500/15 dark:text-brand-400 dark:border-brand-500/30'
            : botStatus.status === 'rest-only'
            ? 'bg-warning-50 text-warning-700 border-warning-200 dark:bg-warning-500/15 dark:text-warning-400 dark:border-warning-500/30'
            : 'bg-error-50 text-error-700 border-error-200 dark:bg-error-500/15 dark:text-error-400 dark:border-error-500/30';

    const statusLabel =
        botStatus.status === 'online'
            ? `● Connected (PID ${botStatus.pid || '-'})`
            : botStatus.status === 'connecting'
            ? '◌ Connecting to Discord Gateway...'
            : botStatus.status === 'rest-only'
            ? '● Disconnected (REST Token Valid)'
            : '● Offline';

    return (
        <AppLayout title="Bot Monitor & Control">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Discord Bot Connection & Monitor
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Hubungkan, konfigurasi, restart, dan pantau bot Discord langsung dari halaman ini
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium text-gray-600 dark:text-gray-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoRefresh}
                                onChange={(e) => setAutoRefresh(e.target.checked)}
                                className="rounded border-gray-300 text-brand-500"
                            />
                            Live Auto-Refresh
                        </label>
                        <button
                            onClick={() => setShowConfig(!showConfig)}
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
                        >
                            ⚙️ {showConfig ? 'Tutup Konfigurasi' : 'Konfigurasi Token & Server'}
                        </button>
                        <button
                            onClick={() => router.reload({ only: ['botStatus', 'botLogs'] })}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            🔄 Refresh
                        </button>
                    </div>
                </div>

                {/* Bot Control & Connection Banner */}
                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="relative">
                                {botStatus.bot?.avatar ? (
                                    <img
                                        src={botStatus.bot.avatar}
                                        alt="Bot"
                                        className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                                    />
                                ) : (
                                    <div className="w-16 h-16 rounded-2xl bg-brand-500/15 text-3xl flex items-center justify-center">
                                        🤖
                                    </div>
                                )}
                                <span
                                    className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-gray-900 ${
                                        botStatus.daemonRunning
                                            ? 'bg-success-500 animate-pulse'
                                            : botStatus.isConnecting
                                            ? 'bg-brand-500 animate-ping'
                                            : 'bg-gray-400'
                                    }`}
                                />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                        {botStatus.bot?.tag || 'Bot Belum Terhubung'}
                                    </h2>
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                                        {statusLabel}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                    Uptime:{' '}
                                    <strong className="text-gray-700 dark:text-gray-200">
                                        {botStatus.uptime.formatted}
                                    </strong>{' '}
                                    • OCR: <strong>{botStatus.ocrEngine}</strong> • Token:{' '}
                                    <strong className={botConfig.has_discord_token ? 'text-success-600' : 'text-error-500'}>
                                        {botConfig.has_discord_token ? botConfig.discord_token_preview : 'Belum diatur'}
                                    </strong>
                                </p>
                            </div>
                        </div>

                        {/* Primary Connection Controls */}
                        <div className="flex flex-wrap items-center gap-2">
                            {!botStatus.daemonRunning && !botStatus.isConnecting ? (
                                <button
                                    onClick={() => runAction('connect', '/bot-monitor/connect')}
                                    disabled={busyAction !== null || !botConfig.has_discord_token}
                                    className="px-5 py-2.5 rounded-xl bg-success-600 hover:bg-success-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors"
                                >
                                    {busyAction === 'connect' ? '⏳ Connecting...' : '⚡ Connect Bot Discord'}
                                </button>
                            ) : (
                                <>
                                    <button
                                        onClick={() => runAction('restart', '/bot-monitor/restart')}
                                        disabled={busyAction !== null}
                                        className="px-4 py-2.5 rounded-xl bg-warning-500 hover:bg-warning-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                                    >
                                        {busyAction === 'restart' ? '⏳ Restarting...' : '🔄 Restart Bot'}
                                    </button>
                                    <button
                                        onClick={() => runAction('disconnect', '/bot-monitor/disconnect')}
                                        disabled={busyAction !== null}
                                        className="px-4 py-2.5 rounded-xl bg-error-600 hover:bg-error-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                                    >
                                        {busyAction === 'disconnect' ? '⏳ Stopping...' : '⏹ Disconnect'}
                                    </button>
                                </>
                            )}

                            <button
                                onClick={() => runAction('test', '/bot-monitor/test')}
                                disabled={busyAction !== null || !botConfig.has_discord_token}
                                className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                                {busyAction === 'test' ? 'Testing...' : '🔌 Test Token'}
                            </button>

                            <button
                                onClick={() => runAction('sync', '/bot-monitor/sync-commands')}
                                disabled={busyAction !== null || !botConfig.has_discord_token}
                                className="px-3.5 py-2.5 rounded-xl border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 disabled:opacity-50 text-xs font-semibold text-brand-700 dark:text-brand-300"
                            >
                                {busyAction === 'sync' ? 'Syncing...' : '📋 Sync Slash Commands'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Bot Configuration Panel (Connect with Token & Server IDs) */}
                {showConfig && (
                    <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border-2 border-brand-200 dark:border-brand-800/70 space-y-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                    🔑 Konfigurasi Koneksi Bot Discord
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    Token disimpan terenkripsi (AES-256) di database dan langsung dipakai oleh Bot Daemon & REST API.
                                </p>
                            </div>
                            <span className="text-[11px] font-mono text-gray-400 hidden sm:inline">
                                CLI: {phpCliBinary}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Discord Bot Token{' '}
                                    {botConfig.has_discord_token && (
                                        <span className="text-success-600 font-normal">
                                            (Saat ini: {botConfig.discord_token_preview} — kosongkan jika tidak ingin mengganti)
                                        </span>
                                    )}
                                </label>
                                <div className="relative">
                                    <input
                                        type={showTokenInput ? 'text' : 'password'}
                                        value={data.discord_token}
                                        onChange={(e) => setData('discord_token', e.target.value)}
                                        placeholder={
                                            botConfig.has_discord_token
                                                ? 'Masukkan token baru jika ingin mengganti...'
                                                : 'Paste Discord Bot Token dari Discord Developer Portal...'
                                        }
                                        className="w-full px-4 py-2.5 pr-20 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowTokenInput(!showTokenInput)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600"
                                    >
                                        {showTokenInput ? 'Hide' : 'Show'}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Guild / Server ID
                                </label>
                                <input
                                    type="text"
                                    value={data.guild_id}
                                    onChange={(e) => setData('guild_id', e.target.value)}
                                    placeholder="Opsional (otomatis deteksi server pertama)"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Verified Role ID
                                </label>
                                <input
                                    type="text"
                                    value={data.verified_role_id}
                                    onChange={(e) => setData('verified_role_id', e.target.value)}
                                    placeholder="Role ID otomatis saat verifikasi disetujui"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Welcome Channel ID
                                </label>
                                <input
                                    type="text"
                                    value={data.welcome_channel_id}
                                    onChange={(e) => setData('welcome_channel_id', e.target.value)}
                                    placeholder="Channel ID untuk panel verifikasi"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Ticket Category ID (Open Tickets)
                                </label>
                                <input
                                    type="text"
                                    value={data.ticket_category_id}
                                    onChange={(e) => setData('ticket_category_id', e.target.value)}
                                    placeholder="Category ID tempat channel open-ticket dibuat"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Closed Category ID (Archived Tickets)
                                </label>
                                <input
                                    type="text"
                                    value={data.closed_category_id}
                                    onChange={(e) => setData('closed_category_id', e.target.value)}
                                    placeholder="Opsional: Category ID untuk tiket ditutup"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Gemini API Key (OCR){' '}
                                    {botConfig.has_gemini_api_key && (
                                        <span className="text-success-600 font-normal">({botConfig.gemini_api_key_preview})</span>
                                    )}
                                </label>
                                <input
                                    type="password"
                                    value={data.gemini_api_key}
                                    onChange={(e) => setData('gemini_api_key', e.target.value)}
                                    placeholder="Opsional: Google Gemini Vision API Key"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                            <button
                                type="button"
                                onClick={() => handleSaveConfig(false)}
                                disabled={processing}
                                className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                                💾 Simpan Konfigurasi
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveConfig(true)}
                                disabled={processing}
                                className="px-5 py-2.5 rounded-xl bg-success-600 hover:bg-success-700 text-white text-sm font-semibold shadow-sm"
                            >
                                ⚡ Simpan & Connect Bot Sekarang
                            </button>
                        </div>
                    </div>
                )}

                {/* Metrics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Framework Runtime</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                            Laravel {botStatus.system.laravelVersion}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            PHP {botStatus.system.phpVersion} ({botStatus.system.platform})
                        </p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Discord Server</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                            {botStatus.guild?.name || '-'}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {botStatus.guild?.memberCount ?? 0} Members • {botStatus.guild?.rolesCount ?? 0} Roles
                        </p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Channels</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                            {botStatus.guild?.channels.total ?? 0} Total
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            Text: {botStatus.guild?.channels.text ?? 0} • Voice: {botStatus.guild?.channels.voice ?? 0}
                        </p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Memory & Tickets</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                            {botStatus.system.memoryMb} MB
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {botStatus.stats.activeTickets} Pending • {botStatus.stats.verifiedPlayers} Verified
                        </p>
                    </div>
                </div>

                {/* Live Console Logs */}
                <div className="rounded-2xl bg-gray-950 border border-gray-800 overflow-hidden">
                    <div className="px-5 py-3 border-b border-gray-800 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-error-500" />
                            <span className="w-2.5 h-2.5 rounded-full bg-warning-500" />
                            <span className="w-2.5 h-2.5 rounded-full bg-success-500" />
                            <span className="ml-2 text-xs font-mono font-semibold text-gray-300">
                                Live Bot Console (storage/logs/discord-bot.log)
                            </span>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => router.reload({ only: ['botLogs', 'botStatus'] })}
                                className="px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs text-gray-300"
                            >
                                Refresh Logs
                            </button>
                            <button
                                onClick={() => router.delete('/bot-monitor/logs', { preserveScroll: true })}
                                className="px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-error-600/30 text-xs text-gray-400 hover:text-error-400"
                            >
                                Clear
                            </button>
                        </div>
                    </div>
                    <pre className="p-4 text-xs font-mono text-gray-300 overflow-x-auto max-h-72 overflow-y-auto custom-scrollbar whitespace-pre-wrap">
                        {botLogs.length === 0
                            ? 'Belum ada log daemon. Klik "⚡ Connect Bot Discord" untuk menghubungkan bot.'
                            : botLogs.join('\n')}
                    </pre>
                </div>

                {/* Registered Commands */}
                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                        Registered Native Bot Commands ({botStatus.commands.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {botStatus.commands.map((cmd) => (
                            <div
                                key={cmd.name}
                                className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800"
                            >
                                <p className="font-mono text-sm font-semibold text-brand-600 dark:text-brand-400">
                                    {cmd.name}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{cmd.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
