import React from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface BotStatus {
    status: 'online' | 'rest-only' | 'offline';
    daemonRunning: boolean;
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

export default function BotMonitorIndex({ botStatus }: { botStatus: BotStatus }) {
    const refresh = () => router.reload({ only: ['botStatus'] });

    const badgeColor =
        botStatus.status === 'online'
            ? 'bg-success-50 text-success-700 border-success-200 dark:bg-success-500/15 dark:text-success-400'
            : botStatus.status === 'rest-only'
            ? 'bg-warning-50 text-warning-700 border-warning-200 dark:bg-warning-500/15 dark:text-warning-400'
            : 'bg-error-50 text-error-700 border-error-200 dark:bg-error-500/15 dark:text-error-400';

    return (
        <AppLayout title="Bot Monitor">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Native Laravel Bot Monitor</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {botStatus.system.architecture}
                        </p>
                    </div>
                    <button
                        onClick={refresh}
                        className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                    >
                        🔄 Refresh Status
                    </button>
                </div>

                {/* Bot Identity Banner */}
                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        {botStatus.bot?.avatar ? (
                            <img src={botStatus.bot.avatar} alt="Bot" className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-gray-700" />
                        ) : (
                            <div className="w-16 h-16 rounded-2xl bg-brand-500/15 text-3xl flex items-center justify-center">🤖</div>
                        )}
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                    {botStatus.bot?.tag || 'Bot Not Connected'}
                                </h2>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border uppercase ${badgeColor}`}>
                                    {botStatus.status === 'online' ? '● Daemon Online' : botStatus.status === 'rest-only' ? '● REST Active (Daemon Stopped)' : '● Offline'}
                                </span>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                Uptime: <strong className="text-gray-700 dark:text-gray-200">{botStatus.uptime.formatted}</strong> • OCR Engine: <strong>{botStatus.ocrEngine}</strong>
                            </p>
                        </div>
                    </div>

                    {!botStatus.daemonRunning && (
                        <div className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-mono text-gray-700 dark:text-gray-300">
                            Start daemon: <span className="text-brand-600 dark:text-brand-400 font-semibold">php artisan discord:run</span>
                        </div>
                    )}
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Framework Runtime</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">Laravel {botStatus.system.laravelVersion}</p>
                        <p className="text-xs text-gray-400 mt-0.5">PHP {botStatus.system.phpVersion} ({botStatus.system.platform})</p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Discord Server</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{botStatus.guild?.name || '-'}</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {botStatus.guild?.memberCount ?? 0} Members • {botStatus.guild?.rolesCount ?? 0} Roles
                        </p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Channels</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{botStatus.guild?.channels.total ?? 0} Total</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            Text: {botStatus.guild?.channels.text ?? 0} • Voice: {botStatus.guild?.channels.voice ?? 0}
                        </p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Memory & Pending Tickets</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{botStatus.system.memoryMb} MB</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {botStatus.stats.activeTickets} Pending • {botStatus.stats.verifiedPlayers} Verified
                        </p>
                    </div>
                </div>

                {/* Registered Commands */}
                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                        Registered Native Bot Commands ({botStatus.commands.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {botStatus.commands.map((cmd) => (
                            <div key={cmd.name} className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                                <p className="font-mono text-sm font-semibold text-brand-600 dark:text-brand-400">{cmd.name}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{cmd.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
