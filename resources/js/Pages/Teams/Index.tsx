import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';

interface Team {
    team_id: string;
    team_name: string;
    team_tier: string;
    description: string | null;
    max_members: number;
    members: { id: string; player_id: string; role: string; player_name: string; player_level: number }[];
}

export default function TeamsIndex({
    teams,
    players,
}: {
    teams: Team[];
    players: { player_id: string; player_name: string; player_level: number }[];
}) {
    const { tr } = useLanguage();
    const [createModal, setCreateModal] = useState(false);
    const [teamName, setTeamName] = useState('');
    const [teamTier, setTeamTier] = useState('A');
    const [maxMembers, setMaxMembers] = useState(10);
    const [description, setDescription] = useState('');

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        router.post('/teams', { team_name: teamName, team_tier: teamTier, max_members: maxMembers, description }, {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModal(false);
                setTeamName('');
                setDescription('');
            },
        });
    };

    const handleAddMember = (teamId: string, playerId: string) => {
        if (!playerId) return;
        router.post(`/teams/${teamId}/members`, { player_id: playerId, role: 'MEMBER' }, { preserveScroll: true });
    };

    const handleRemoveMember = (teamId: string, playerId: string) => {
        router.delete(`/teams/${teamId}/members/${playerId}`, { preserveScroll: true });
    };

    const handleDeleteTeam = (teamId: string, name: string) => {
        if (!confirm(tr(`Hapus tim "${name}"?`, `Delete team "${name}"?`))) return;
        router.delete(`/teams/${teamId}`, { preserveScroll: true });
    };

    return (
        <AppLayout title={tr('Tim Clan', 'Clan Teams')}>
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Squad & Tim Clan', 'Clan Squads & Teams')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{tr('Kelola player ke dalam squad kompetitif Clan War', 'Organize players into competitive war squads')}</p>
                    </div>
                    <button onClick={() => setCreateModal(true)} className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                        + {tr('Buat Tim', 'Create Team')}
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {teams.length === 0 ? (
                        <div className="md:col-span-2 p-12 text-center rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-400">
                            {tr('Belum ada tim clan dibuat.', 'No clan teams created yet.')}
                        </div>
                    ) : (
                        teams.map((t) => (
                            <div key={t.team_id} className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-4">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="px-2.5 py-0.5 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-bold">
                                                Tier {t.team_tier}
                                            </span>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t.team_name}</h3>
                                        </div>
                                        {t.description && <p className="text-xs text-gray-500 mt-1">{t.description}</p>}
                                    </div>
                                    <button onClick={() => handleDeleteTeam(t.team_id, t.team_name)} className="text-xs text-error-500 hover:underline">
                                        {tr('Hapus', 'Delete')}
                                    </button>
                                </div>

                                <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-gray-500 uppercase">
                                        Roster ({t.members.length} / {t.max_members})
                                    </p>
                                    {t.members.length === 0 ? (
                                        <p className="text-xs text-gray-400 italic">{tr('Belum ada anggota yang ditugaskan.', 'No members assigned yet.')}</p>
                                    ) : (
                                        t.members.map((m) => (
                                            <div key={m.id} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 text-xs">
                                                <span className="font-medium text-gray-900 dark:text-white">
                                                    {m.player_name} <span className="text-gray-400">(Lv.{m.player_level})</span>
                                                </span>
                                                <button onClick={() => handleRemoveMember(t.team_id, m.player_id)} className="text-error-500 hover:underline">
                                                    {tr('Keluarkan', 'Remove')}
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>

                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        handleAddMember(t.team_id, e.target.value);
                                        e.target.value = '';
                                    }}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                                >
                                    <option value="">+ {tr(`Tambahkan Player ke ${t.team_name}...`, `Add Player to ${t.team_name}...`)}</option>
                                    {players
                                        .filter((p) => !t.members.some((m) => m.player_id === p.player_id))
                                        .map((p) => (
                                            <option key={p.player_id} value={p.player_id}>
                                                {p.player_name} (Lv.{p.player_level})
                                            </option>
                                        ))}
                                </select>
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
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{tr('Buat Tim Clan', 'Create Clan Team')}</h3>
                        <input
                            type="text"
                            required
                            placeholder={tr('Nama Tim (mis. ARIES Alpha)', 'Team Name (e.g. ARIES Alpha)')}
                            value={teamName}
                            onChange={(e) => setTeamName(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <select value={teamTier} onChange={(e) => setTeamTier(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                                <option value="S">Tier S</option>
                                <option value="A">Tier A</option>
                                <option value="B">Tier B</option>
                            </select>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={maxMembers}
                                onChange={(e) => setMaxMembers(Number(e.target.value))}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                        </div>
                        <textarea
                            rows={2}
                            placeholder={tr('Deskripsi (opsional)', 'Description (optional)')}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 rounded-lg border text-sm">{tr('Batal', 'Cancel')}</button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">{tr('Buat', 'Create')}</button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
