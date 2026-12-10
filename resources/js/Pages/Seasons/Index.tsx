import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';

interface Season {
    season_id: string;
    season_name: string;
    season_number: number;
    status: string;
    start_date: string | null;
    end_date: string | null;
    total_wars: number;
    wins: number;
    losses: number;
}

interface RankSubmission {
    id: string;
    discord_user_id: string;
    player_name: string;
    player_level: number | null;
    season_number: number;
    current_rank: string;
    best_rank: string;
    rank_points: number;
    permanent_image_url: string | null;
    submitted_at: string | null;
}

export default function SeasonsIndex({
    seasons,
    leaderboard,
    rankSubmissions,
}: {
    seasons: Season[];
    leaderboard: { id: string; player_id: string; player_name: string; total_points: number; rank: string }[];
    rankSubmissions: RankSubmission[];
}) {
    const { tr } = useLanguage();
    const [tab, setTab] = useState<'seasons' | 'ranks'>('ranks');
    const [createModal, setCreateModal] = useState(false);
    const [zoomImg, setZoomImg] = useState<string | null>(null);
    const [form, setForm] = useState({ season_name: '', season_number: 15, duration_days: 30, description: '' });

    const handleCreateSeason = (e: React.FormEvent) => {
        e.preventDefault();
        router.post('/seasons', form, {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModal(false);
                setForm({ season_name: '', season_number: 15, duration_days: 30, description: '' });
            },
        });
    };

    const deleteRank = (id: string) => {
        if (!confirm(tr('Hapus pengajuan rank ini?', 'Delete this rank submission?'))) return;
        router.delete(`/seasons/ranks/${id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title={tr('Musim & Rank', 'Seasons & Ranks')}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Musim Clan & Cek Rank', 'Clan Seasons & Rank Checks')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr('Progres musiman, pengajuan rank OCR (`/rank-check`), dan leaderboard clan', 'Seasonal progress, OCR rank submissions (`/rank-check`), and clan leaderboard')}
                        </p>
                    </div>
                    <button onClick={() => setCreateModal(true)} className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                        + {tr('Musim Baru', 'New Season')}
                    </button>
                </div>

                <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                    <button
                        onClick={() => setTab('ranks')}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'ranks' ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-400'}`}
                    >
                        📊 {tr('Pengajuan Rank', 'Rank Submissions')} ({rankSubmissions.length})
                    </button>
                    <button
                        onClick={() => setTab('seasons')}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'seasons' ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-400'}`}
                    >
                        🏆 {tr('Musim & Poin', 'Seasons & Points')} ({seasons.length})
                    </button>
                </div>

                {tab === 'ranks' && (
                    <DataTable
                        data={rankSubmissions}
                        rowKey={(r) => r.id}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50, 100]}
                        searchPlaceholder={tr('Cari player, Discord ID, atau rank...', 'Search player, Discord ID, or rank...')}
                        searchableText={(r) => `${r.player_name} ${r.discord_user_id} ${r.current_rank} ${r.best_rank} S${r.season_number}`}
                        emptyMessage={tr('Belum ada pengajuan rank. Member dapat mengirim lewat `/rank-check` di Discord.', 'No rank submissions yet. Members can submit via `/rank-check` in Discord.')}
                        columns={[
                            {
                                key: 'proof',
                                header: tr('Bukti', 'Proof'),
                                render: (r) =>
                                    r.permanent_image_url ? (
                                        <img
                                            src={r.permanent_image_url}
                                            alt="Rank Proof"
                                            loading="lazy"
                                            onClick={() => setZoomImg(r.permanent_image_url)}
                                            className="w-14 h-10 object-cover rounded-lg cursor-zoom-in"
                                        />
                                    ) : (
                                        <span className="text-xs text-gray-400">-</span>
                                    ),
                            },
                            {
                                key: 'player_name',
                                header: 'Player',
                                sortable: true,
                                render: (r) => (
                                    <div>
                                        <p className="font-semibold text-gray-900 dark:text-white">{r.player_name}</p>
                                        <p className="font-mono text-xs text-gray-400">{r.discord_user_id}</p>
                                    </div>
                                ),
                            },
                            {
                                key: 'season_number',
                                header: tr('Musim', 'Season'),
                                sortable: true,
                                sortValue: (r) => r.season_number,
                                render: (r) => <span className="font-semibold">S{r.season_number}</span>,
                            },
                            {
                                key: 'current_rank',
                                header: tr('Rank Saat Ini / Terbaik', 'Current / Best Rank'),
                                sortable: true,
                                render: (r) => (
                                    <div>
                                        <span className="font-semibold text-brand-600 dark:text-brand-400">{r.current_rank}</span>
                                        <span className="text-xs text-gray-400 ml-1.5">({tr('Terbaik', 'Best')}: {r.best_rank})</span>
                                    </div>
                                ),
                            },
                            {
                                key: 'rank_points',
                                header: tr('Poin', 'Points'),
                                sortable: true,
                                sortValue: (r) => r.rank_points,
                                render: (r) => <span className="font-mono font-bold">{r.rank_points} pts</span>,
                            },
                            {
                                key: 'action',
                                header: tr('Aksi', 'Action'),
                                align: 'right',
                                render: (r) => (
                                    <button type="button" onClick={() => deleteRank(r.id)} className="text-xs text-error-500 hover:underline">
                                        {tr('Hapus', 'Delete')}
                                    </button>
                                ),
                            },
                        ]}
                    />
                )}

                {tab === 'seasons' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-7 space-y-3">
                            {seasons.map((s) => (
                                <div key={s.season_id} className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                                    <div>
                                        <h3 className="font-bold text-gray-900 dark:text-white">
                                            {tr('Musim', 'Season')} {s.season_number} — {s.season_name}
                                        </h3>
                                        <p className="text-xs text-gray-400 mt-1">
                                            Wars: {s.total_wars} (W: {s.wins} / L: {s.losses})
                                        </p>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400">
                                        {s.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <div className="lg:col-span-5 p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                            <h3 className="font-bold text-gray-900 dark:text-white mb-3">🏆 {tr('Leaderboard Poin Clan', 'Clan Points Leaderboard')}</h3>
                            <div className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                                {leaderboard.length === 0 ? (
                                    <p className="py-6 text-center text-gray-400">{tr('Belum ada poin clan yang tercatat.', 'No clan points recorded yet.')}</p>
                                ) : (
                                    leaderboard.map((l, idx) => (
                                        <div key={l.id} className="py-2.5 flex items-center justify-between">
                                            <span className="font-medium text-gray-900 dark:text-white">
                                                #{idx + 1} {l.player_name}
                                            </span>
                                            <span className="font-mono font-bold text-brand-600 dark:text-brand-400">
                                                {l.total_points} pts
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {createModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setCreateModal(false)}>
                    <form
                        onSubmit={handleCreateSeason}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                            {tr('Buat Season Clan', 'Create Clan Season')}
                        </h3>
                        <input
                            type="text"
                            required
                            placeholder={tr('Nama Season (mis. Iron Tide)', 'Season Name (e.g. Iron Tide)')}
                            value={form.season_name}
                            onChange={(e) => setForm({ ...form, season_name: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <input
                                type="number"
                                min={1}
                                value={form.season_number}
                                onChange={(e) => setForm({ ...form, season_number: Number(e.target.value) })}
                                placeholder={tr('Nomor Season #', 'Season #')}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                            <input
                                type="number"
                                min={1}
                                value={form.duration_days}
                                onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
                                placeholder={tr('Durasi (hari)', 'Duration (days)')}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-300">
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold">
                                {tr('Buat', 'Create')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {zoomImg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImg(null)}>
                    <img src={zoomImg} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-lg" />
                </div>
            )}
        </AppLayout>
    );
}
