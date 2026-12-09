import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface Player {
    player_id: string;
    discord_user_id: string | null;
    player_name: string;
    player_level: number;
    clan_tag: string;
    region: string;
    timezone: string;
    status: string;
    notes: string | null;
}

export default function PlayersIndex({
    players,
    discordUsers,
}: {
    players: Player[];
    discordUsers: { user_id: string; username: string }[];
}) {
    const [search, setSearch] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Player | null>(null);
    const [form, setForm] = useState({
        player_id: '',
        discord_user_id: '',
        player_name: '',
        player_level: 1,
        clan_tag: 'ARIES',
        region: 'ASIA',
        timezone: 'UTC+7',
        status: 'ACTIVE',
        notes: '',
    });

    const filtered = players.filter(
        (p) =>
            p.player_name.toLowerCase().includes(search.toLowerCase()) ||
            p.player_id.toLowerCase().includes(search.toLowerCase())
    );

    const openCreate = () => {
        setEditing(null);
        setForm({ player_id: '', discord_user_id: '', player_name: '', player_level: 25, clan_tag: 'ARIES', region: 'ASIA', timezone: 'UTC+7', status: 'ACTIVE', notes: '' });
        setModalOpen(true);
    };

    const openEdit = (p: Player) => {
        setEditing(p);
        setForm({
            player_id: p.player_id,
            discord_user_id: p.discord_user_id || '',
            player_name: p.player_name,
            player_level: p.player_level || 1,
            clan_tag: p.clan_tag || 'ARIES',
            region: p.region || 'GLOBAL',
            timezone: p.timezone || 'UTC',
            status: p.status || 'ACTIVE',
            notes: p.notes || '',
        });
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            router.put(`/players/${editing.player_id}`, form, { preserveScroll: true, onSuccess: () => setModalOpen(false) });
        } else {
            router.post('/players', form, { preserveScroll: true, onSuccess: () => setModalOpen(false) });
        }
    };

    const handleDelete = (playerId: string, name: string) => {
        if (!confirm(`Delete player "${name}"?`)) return;
        router.delete(`/players/${playerId}`, { preserveScroll: true });
    };

    return (
        <AppLayout title="Players">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Verified Clan Players</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{players.length} registered players</p>
                    </div>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search IGN or Player ID..."
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <button onClick={openCreate} className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                            + Add Player
                        </button>
                    </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3">Player</th>
                                    <th className="px-5 py-3">Player ID</th>
                                    <th className="px-5 py-3">Level</th>
                                    <th className="px-5 py-3">Region / TZ</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.map((p) => (
                                    <tr key={p.player_id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                        <td className="px-5 py-3.5">
                                            <p className="font-semibold text-gray-900 dark:text-white">
                                                [{p.clan_tag}] {p.player_name}
                                            </p>
                                            <p className="font-mono text-xs text-gray-400">Discord: {p.discord_user_id || '-'}</p>
                                        </td>
                                        <td className="px-5 py-3.5 font-mono text-xs">{p.player_id}</td>
                                        <td className="px-5 py-3.5 font-semibold">Lv. {p.player_level}</td>
                                        <td className="px-5 py-3.5 text-xs text-gray-500">{p.region} • {p.timezone}</td>
                                        <td className="px-5 py-3.5">
                                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400">
                                                {p.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-right space-x-2">
                                            <button onClick={() => openEdit(p)} className="text-xs text-brand-500 hover:underline font-medium">Edit</button>
                                            <button onClick={() => handleDelete(p.player_id, p.player_name)} className="text-xs text-error-500 hover:underline font-medium">Delete</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setModalOpen(false)}>
                    <form
                        onSubmit={handleSubmit}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                            {editing ? `Edit Player: ${editing.player_name}` : 'Add Verified Player'}
                        </h3>
                        {!editing && (
                            <input
                                type="text"
                                required
                                placeholder="Modern Warships Player ID"
                                value={form.player_id}
                                onChange={(e) => setForm({ ...form, player_id: e.target.value })}
                                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                        )}
                        <input
                            type="text"
                            required
                            placeholder="In-Game Player Name"
                            value={form.player_name}
                            onChange={(e) => setForm({ ...form, player_name: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        {!editing && (
                            <select
                                value={form.discord_user_id}
                                onChange={(e) => setForm({ ...form, discord_user_id: e.target.value })}
                                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            >
                                <option value="">— Link Discord User (Optional) —</option>
                                {discordUsers.map((u) => (
                                    <option key={u.user_id} value={u.user_id}>@{u.username} ({u.user_id})</option>
                                ))}
                            </select>
                        )}
                        <div className="grid grid-cols-3 gap-3">
                            <input
                                type="number"
                                min={1}
                                max={100}
                                value={form.player_level}
                                onChange={(e) => setForm({ ...form, player_level: Number(e.target.value) })}
                                placeholder="Level"
                                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                            <input
                                type="text"
                                value={form.clan_tag}
                                onChange={(e) => setForm({ ...form, clan_tag: e.target.value })}
                                placeholder="Clan Tag"
                                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                            <input
                                type="text"
                                value={form.region}
                                onChange={(e) => setForm({ ...form, region: e.target.value })}
                                placeholder="Region"
                                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                            <button type="submit" className="px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-semibold">Save</button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
