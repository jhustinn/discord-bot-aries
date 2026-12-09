import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface BattleRecord {
    id: string;
    discord_user_id: string;
    player_name: string;
    ship_name: string;
    ship_class: string;
    damage: number;
    kills: number;
    assists: number;
    map_name: string;
    screenshot_url: string | null;
    is_ship_record: boolean;
    submitted_at: string | null;
}

interface Props {
    activeClass: string;
    shipClasses: Record<string, { name: string; icon: string; channelName: string }>;
    leaderboard: {
        class: string;
        meta: { name: string; icon: string };
        grouped: Record<string, { ship_name: string; tier: number; record: BattleRecord | null }[]>;
    };
    records: BattleRecord[];
}

export default function RecordsIndex({ activeClass, shipClasses, leaderboard, records }: Props) {
    const [mode, setMode] = useState<'leaderboard' | 'history'>('leaderboard');
    const [zoomImg, setZoomImg] = useState<string | null>(null);

    const switchClass = (classKey: string) => {
        router.get('/records', { class: classKey }, { preserveState: true, preserveScroll: true });
    };

    const syncToDiscord = () => {
        if (!confirm('Post updated leaderboards to all matching Discord ship-class channels?')) return;
        router.post('/records/sync-leaderboards', {}, { preserveScroll: true });
    };

    const deleteRecord = (id: string) => {
        if (!confirm('Delete this battle record?')) return;
        router.delete(`/records/${id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title="Clan Records">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Clan Damage Records</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Hall of Fame per ship class & battle scoreboard submissions
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setMode(mode === 'leaderboard' ? 'history' : 'leaderboard')}
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                        >
                            {mode === 'leaderboard' ? `📜 View All History (${records.length})` : '🏆 View Class Leaderboard'}
                        </button>
                        <button
                            onClick={syncToDiscord}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            📢 Sync to Discord
                        </button>
                    </div>
                </div>

                {/* Ship Class Tabs */}
                {mode === 'leaderboard' && (
                    <>
                        <div className="flex flex-wrap gap-2">
                            {Object.entries(shipClasses).map(([key, meta]) => (
                                <button
                                    key={key}
                                    onClick={() => switchClass(key)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                                        activeClass === key
                                            ? 'bg-brand-500 text-white'
                                            : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                                    }`}
                                >
                                    {meta.icon} {meta.name}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            {Object.entries(leaderboard.grouped).map(([category, items]) =>
                                items.length > 0 ? (
                                    <div key={category} className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                                        <h3 className="text-sm font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-3">
                                            🏷️ {category} ({items.length})
                                        </h3>
                                        <div className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                                            {items.map((item) => (
                                                <div key={item.ship_name} className="py-2.5 flex items-center justify-between gap-2">
                                                    <div>
                                                        <p className="font-semibold text-gray-900 dark:text-white">{item.ship_name}</p>
                                                        {item.record ? (
                                                            <p className="text-xs text-gray-500">
                                                                👑 {item.record.player_name} • {item.record.kills}K / {item.record.assists}A
                                                            </p>
                                                        ) : (
                                                            <p className="text-xs text-gray-400 italic">Unclaimed</p>
                                                        )}
                                                    </div>
                                                    {item.record && (
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                                                                {item.record.damage.toLocaleString()}
                                                            </span>
                                                            {item.record.screenshot_url && (
                                                                <button
                                                                    onClick={() => setZoomImg(item.record!.screenshot_url)}
                                                                    className="text-xs text-brand-500 hover:underline"
                                                                >
                                                                    📸
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : null
                            )}
                        </div>
                    </>
                )}

                {mode === 'history' && (
                    <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-5 py-3">Proof</th>
                                        <th className="px-5 py-3">Sailor</th>
                                        <th className="px-5 py-3">Ship</th>
                                        <th className="px-5 py-3">Damage</th>
                                        <th className="px-5 py-3">K / A</th>
                                        <th className="px-5 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {records.map((r) => (
                                        <tr key={r.id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3">
                                                {r.screenshot_url ? (
                                                    <img
                                                        src={r.screenshot_url}
                                                        alt="Scoreboard"
                                                        onClick={() => setZoomImg(r.screenshot_url)}
                                                        className="w-14 h-10 rounded-lg object-cover cursor-zoom-in"
                                                    />
                                                ) : '-'}
                                            </td>
                                            <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">{r.player_name}</td>
                                            <td className="px-5 py-3">
                                                <p className="font-medium text-gray-900 dark:text-white">{r.ship_name}</p>
                                                <p className="text-xs text-gray-400 capitalize">{r.ship_class}</p>
                                            </td>
                                            <td className="px-5 py-3 font-mono font-bold text-orange-600 dark:text-orange-400">
                                                {r.damage.toLocaleString()}
                                                {r.is_ship_record && <span className="ml-1.5 text-xs">🏆</span>}
                                            </td>
                                            <td className="px-5 py-3 text-xs">{r.kills} / {r.assists}</td>
                                            <td className="px-5 py-3 text-right">
                                                <button onClick={() => deleteRecord(r.id)} className="text-xs text-error-500 hover:underline">
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {zoomImg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImg(null)}>
                    <img src={zoomImg} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-xl" />
                </div>
            )}
        </AppLayout>
    );
}
