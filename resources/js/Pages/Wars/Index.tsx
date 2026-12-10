import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';

interface ClanWar {
    war_id: string;
    opponent_name: string;
    opponent_team: string | null;
    war_type: string;
    team_size: number;
    scheduled_at: string | null;
    status: string;
    our_score: number | null;
    their_score: number | null;
    result: string | null;
}

export default function WarsIndex({
    wars,
    teams,
}: {
    wars: ClanWar[];
    teams: { team_id: string; team_name: string; team_tier: string }[];
}) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [createModal, setCreateModal] = useState(false);
    const [form, setForm] = useState({
        opponent_name: '',
        our_team_id: '',
        war_type: 'REGULAR',
        team_size: 5,
        scheduled_at: '',
        strategy_notes: '',
    });

    const filtered = wars.filter((w) => statusFilter === 'ALL' || w.status === statusFilter);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        router.post('/wars', form, {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModal(false);
                setForm({ opponent_name: '', our_team_id: '', war_type: 'REGULAR', team_size: 5, scheduled_at: '', strategy_notes: '' });
            },
        });
    };

    const markResult = (warId: string, result: 'WIN' | 'LOSS' | 'DRAW') => {
        router.put(`/wars/${warId}`, { status: 'COMPLETED', result }, { preserveScroll: true });
    };

    const deleteWar = (warId: string) => {
        if (!confirm(tr('Hapus jadwal clan war ini?', 'Delete this clan war?'))) return;
        router.delete(`/wars/${warId}`, { preserveScroll: true });
    };

    return (
        <AppLayout title={tr('Clan War', 'Clan Wars')}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Jadwal Clan War', 'Clan Wars Schedule')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{tr('Jadwalkan war kompetitif dan catat hasil pertandingan clan', 'Schedule competitive wars and track clan results')}</p>
                    </div>
                    <button onClick={() => setCreateModal(true)} className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                        + {tr('Jadwalkan War', 'Schedule War')}
                    </button>
                </div>

                <div className="flex gap-2">
                    {['ALL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].map((st) => (
                        <button
                            key={st}
                            onClick={() => setStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                statusFilter === st
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                            }`}
                        >
                            {st === 'ALL' ? tr('SEMUA', 'ALL') : st}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filtered.length === 0 ? (
                        <div className="md:col-span-2 p-12 text-center rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-400">
                            {tr('Belum ada jadwal clan war.', 'No clan wars found.')}
                        </div>
                    ) : (
                        filtered.map((w) => (
                            <div key={w.war_id} className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <span className="text-xs font-semibold uppercase text-brand-500">
                                            {w.war_type} • {w.team_size}v{w.team_size}
                                        </span>
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">ARIES vs {w.opponent_name}</h3>
                                        <p className="text-xs text-gray-400">
                                            {w.scheduled_at ? new Date(w.scheduled_at).toLocaleString(fmtLocale) : tr('Belum dijadwalkan', 'Unscheduled')}
                                        </p>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                                        {w.result || w.status}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                    <div className="flex gap-1.5">
                                        <button onClick={() => markResult(w.war_id, 'WIN')} className="px-2.5 py-1 rounded-lg bg-success-50 dark:bg-success-500/15 text-success-700 dark:text-success-400 text-xs font-semibold">
                                            {tr('Menang', 'Win')}
                                        </button>
                                        <button onClick={() => markResult(w.war_id, 'LOSS')} className="px-2.5 py-1 rounded-lg bg-error-50 dark:bg-error-500/15 text-error-700 dark:text-error-400 text-xs font-semibold">
                                            {tr('Kalah', 'Loss')}
                                        </button>
                                        <button onClick={() => markResult(w.war_id, 'DRAW')} className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-xs font-semibold">
                                            {tr('Seri', 'Draw')}
                                        </button>
                                    </div>
                                    <button onClick={() => deleteWar(w.war_id)} className="text-xs text-error-500 hover:underline">
                                        {tr('Hapus', 'Delete')}
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {createModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setCreateModal(false)}>
                    <form
                        onSubmit={handleCreate}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{tr('Jadwalkan Clan War', 'Schedule Clan War')}</h3>
                        <input
                            type="text"
                            required
                            placeholder={tr('Nama Clan Lawan', 'Opponent Clan Name')}
                            value={form.opponent_name}
                            onChange={(e) => setForm({ ...form, opponent_name: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <select
                            value={form.our_team_id}
                            onChange={(e) => setForm({ ...form, our_team_id: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        >
                            <option value="">— {tr('Pilih Squad Kita (Opsional)', 'Select Our Squad (Optional)')} —</option>
                            {teams.map((t) => (
                                <option key={t.team_id} value={t.team_id}>{t.team_name} (Tier {t.team_tier})</option>
                            ))}
                        </select>
                        <div className="grid grid-cols-2 gap-3">
                            <input
                                type="datetime-local"
                                value={form.scheduled_at}
                                onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                            <input
                                type="number"
                                min={1}
                                max={10}
                                value={form.team_size}
                                onChange={(e) => setForm({ ...form, team_size: Number(e.target.value) })}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 rounded-lg border text-sm">{tr('Batal', 'Cancel')}</button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">{tr('Jadwalkan', 'Schedule')}</button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
