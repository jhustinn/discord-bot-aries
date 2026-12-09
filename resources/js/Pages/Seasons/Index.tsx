import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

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
        if (!confirm('Delete this rank submission?')) return;
        router.delete(`/seasons/ranks/${id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title="Seasons & Ranks">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Clan Seasons & Rank Checks</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Seasonal progress, OCR rank submissions (`/rank-check`), and clan leaderboard
                        </p>
                    </div>
                    <button onClick={() => setCreateModal(true)} className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                        + New Season
                    </button>
                </div>

                <div className="flex gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                    <button
                        onClick={() => setTab('ranks')}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'ranks' ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-400'}`}
                    >
                        📊 Rank Submissions ({rankSubmissions.length})
                    </button>
                    <button
                        onClick={() => setTab('seasons')}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'seasons' ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-400'}`}
                    >
                        🏆 Seasons & Points ({seasons.length})
                    </button>
                </div>

                {tab === 'ranks' && (
                    <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-5 py-3">Proof</th>
                                        <th className="px-5 py-3">Player</th>
                                        <th className="px-5 py-3">Season</th>
                                        <th className="px-5 py-3">Current / Best Rank</th>
                                        <th className="px-5 py-3">Points</th>
                                        <th className="px-5 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {rankSubmissions.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                                                No rank submissions yet. Members can submit via `/rank-check` in Discord.
                                            </td>
                                        </tr>
                                    ) : (
                                        rankSubmissions.map((r) => (
                                            <tr key={r.id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                                <td className="px-5 py-3">
                                                    {r.permanent_image_url ? (
                                                        <img
                                                            src={r.permanent_image_url}
                                                            alt="Rank Proof"
                                                            onClick={() => setZoomImg(r.permanent_image_url)}
                                                            className="w-14 h-10 object-cover rounded-lg cursor-zoom-in"
                                                        />
                                                    ) : '-'}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <p className="font-semibold text-gray-900 dark:text-white">{r.player_name}</p>
                                                    <p className="font-mono text-xs text-gray-400">{r.discord_user_id}</p>
                                                </td>
                                                <td className="px-5 py-3 font-semibold">S{r.season_number}</td>
                                                <td className="px-5 py-3">
                                                    <span className="font-semibold text-brand-600 dark:text-brand-400">{r.current_rank}</span>
                                                    <span className="text-xs text-gray-400 ml-1.5">(Best: {r.best_rank})</span>
                                                </td>
                                                <td className="px-5 py-3 font-mono font-bold">{r.rank_points} pts</td>
                                                <td className="px-5 py-3 text-right">
                                                    <button onClick={() => deleteRank(r.id)} className="text-xs text-error-500 hover:underline">Delete</button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {tab === 'seasons' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-7 space-y-3">
                            {seasons.map((s) => (
                                <div key={s.season_id} className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                                    <div>
                                        <h3 className="font-bold text-gray-900 dark:text-white">
                                            Season {s.season_number} — {s.season_name}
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
                        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                            <h3 className="font-bold text-gray-900 dark:text-white mb-3">🏆 Clan Points Leaderboard</h3>
                            <div className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                                {leaderboard.length === 0 ? (
                                    <p className="py-6 text-center text-gray-400">No clan points recorded yet.</p>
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
                        className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Create Clan Season</h3>
                        <input
                            type="text"
                            required
                            placeholder="Season Name (e.g. Iron Tide)"
                            value={form.season_name}
                            onChange={(e) => setForm({ ...form, season_name: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <input
                                type="number"
                                min={1}
                                value={form.season_number}
                                onChange={(e) => setForm({ ...form, season_number: Number(e.target.value) })}
                                placeholder="Season #"
                                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                            <input
                                type="number"
                                min={1}
                                value={form.duration_days}
                                onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
                                placeholder="Duration (days)"
                                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                            <button type="submit" className="px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-semibold">Create</button>
                        </div>
                    </form>
                </div>
            )}

            {zoomImg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImg(null)}>
                    <img src={zoomImg} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-xl" />
                </div>
            )}
        </AppLayout>
    );
}
