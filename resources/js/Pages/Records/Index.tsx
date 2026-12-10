import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';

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
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const [mode, setMode] = useState<'leaderboard' | 'history'>('leaderboard');
    const [zoomImg, setZoomImg] = useState<string | null>(null);

    const switchClass = (classKey: string) => {
        router.get('/records', { class: classKey }, { preserveState: true, preserveScroll: true });
    };

    const syncToDiscord = () => {
        if (!confirm(tr('Posting pembaruan leaderboard ke semua channel kelas kapal di Discord?', 'Post updated leaderboards to all matching Discord ship-class channels?'))) return;
        router.post('/records/sync-leaderboards', {}, { preserveScroll: true });
    };

    const deleteRecord = (id: string) => {
        if (!confirm(tr('Hapus rekor pertempuran ini?', 'Delete this battle record?'))) return;
        router.delete(`/records/${id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title={tr('Rekor Clan', 'Clan Records')}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Rekor Damage Clan', 'Clan Damage Records')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr('Hall of Fame per kelas kapal & pengajuan scoreboard pertempuran', 'Hall of Fame per ship class & battle scoreboard submissions')}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setMode(mode === 'leaderboard' ? 'history' : 'leaderboard')}
                            className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                        >
                            {mode === 'leaderboard'
                                ? `📜 ${tr(`Lihat Semua Riwayat (${records.length})`, `View All History (${records.length})`)}`
                                : `🏆 ${tr('Lihat Leaderboard Kelas', 'View Class Leaderboard')}`}
                        </button>
                        <button
                            onClick={syncToDiscord}
                            className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            📢 {tr('Sync ke Discord', 'Sync to Discord')}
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
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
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
                                    <div key={category} className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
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
                    <DataTable
                        data={records}
                        rowKey={(r) => r.id}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50, 100]}
                        searchPlaceholder={tr('Cari player, kapal, kelas, atau peta...', 'Search sailor, ship, class, or map...')}
                        searchableText={(r) => `${r.player_name} ${r.ship_name} ${r.ship_class} ${r.map_name || ''}`}
                        emptyMessage={tr('Belum ada rekor pertempuran yang dikirim.', 'No battle records submitted yet.')}
                        columns={[
                            {
                                key: 'proof',
                                header: tr('Bukti', 'Proof'),
                                render: (r) =>
                                    r.screenshot_url ? (
                                        <img
                                            src={r.screenshot_url}
                                            alt="Scoreboard"
                                            loading="lazy"
                                            onClick={() => setZoomImg(r.screenshot_url)}
                                            className="w-14 h-10 rounded-lg object-cover cursor-zoom-in"
                                        />
                                    ) : (
                                        <span className="text-xs text-gray-400">-</span>
                                    ),
                            },
                            {
                                key: 'player_name',
                                header: tr('Player', 'Sailor'),
                                sortable: true,
                                render: (r) => <span className="font-semibold text-gray-900 dark:text-white">{r.player_name}</span>,
                            },
                            {
                                key: 'ship_name',
                                header: tr('Kapal', 'Ship'),
                                sortable: true,
                                render: (r) => (
                                    <div>
                                        <p className="font-medium text-gray-900 dark:text-white">{r.ship_name}</p>
                                        <p className="text-xs text-gray-400 capitalize">{r.ship_class}</p>
                                    </div>
                                ),
                            },
                            {
                                key: 'damage',
                                header: 'Damage',
                                sortable: true,
                                sortValue: (r) => r.damage,
                                render: (r) => (
                                    <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                                        {r.damage.toLocaleString(fmtLocale)}
                                        {r.is_ship_record && <span className="ml-1.5 text-xs">🏆</span>}
                                    </span>
                                ),
                            },
                            {
                                key: 'kills',
                                header: 'K / A',
                                sortable: true,
                                sortValue: (r) => r.kills,
                                render: (r) => <span className="text-xs">{r.kills} / {r.assists}</span>,
                            },
                            {
                                key: 'action',
                                header: tr('Aksi', 'Action'),
                                align: 'right',
                                render: (r) => (
                                    <button type="button" onClick={() => deleteRecord(r.id)} className="text-xs text-error-500 hover:underline">
                                        {tr('Hapus', 'Delete')}
                                    </button>
                                ),
                            },
                        ]}
                    />
                )}
            </div>

            {zoomImg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImg(null)}>
                    <img src={zoomImg} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-lg" />
                </div>
            )}
        </AppLayout>
    );
}
