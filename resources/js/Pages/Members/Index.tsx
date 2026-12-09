import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface DiscordRole {
    id: string;
    name: string;
    color: string;
}

interface DiscordMember {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    joinedAt: string | null;
    roles: DiscordRole[];
    timedOutUntil: string | null;
}

interface Props {
    members: DiscordMember[];
    roles: DiscordRole[];
    verifiedUserIds: string[];
}

export default function MembersIndex({ members, roles, verifiedUserIds }: Props) {
    const [search, setSearch] = useState('');
    const [nickModal, setNickModal] = useState<DiscordMember | null>(null);
    const [nickname, setNickname] = useState('');

    const verifiedSet = new Set(verifiedUserIds);

    const filtered = members.filter(
        (m) =>
            m.displayName.toLowerCase().includes(search.toLowerCase()) ||
            m.username.toLowerCase().includes(search.toLowerCase()) ||
            m.id.includes(search)
    );

    const handleAddRole = (userId: string, roleId: string) => {
        if (!roleId) return;
        router.post(`/members/${userId}/roles`, { role_id: roleId }, { preserveScroll: true });
    };

    const handleRemoveRole = (userId: string, roleId: string) => {
        router.delete(`/members/${userId}/roles/${roleId}`, { preserveScroll: true });
    };

    const handleSaveNickname = (e: React.FormEvent) => {
        e.preventDefault();
        if (!nickModal) return;
        router.put(`/members/${nickModal.id}/nickname`, { nickname }, {
            preserveScroll: true,
            onSuccess: () => setNickModal(null),
        });
    };

    const handleTimeout = (m: DiscordMember, mins: number) => {
        router.post(`/members/${m.id}/timeout`, { duration_minutes: mins, reason: 'Admin moderation' }, { preserveScroll: true });
    };

    const handleKick = (m: DiscordMember) => {
        if (!confirm(`Kick ${m.displayName} from the Discord server?`)) return;
        router.post(`/members/${m.id}/kick`, { reason: 'Kicked via ARIES Admin' }, { preserveScroll: true });
    };

    const handleBan = (m: DiscordMember) => {
        if (!confirm(`PERMANENTLY BAN ${m.displayName} from the Discord server?`)) return;
        router.post(`/members/${m.id}/ban`, { reason: 'Banned via ARIES Admin' }, { preserveScroll: true });
    };

    return (
        <AppLayout title="Members">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Discord Server Members</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {members.length} human members • Direct Discord moderation from Laravel
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search member..."
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                        />
                        <button
                            onClick={() => router.reload({ only: ['members', 'roles'] })}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            🔄 Refresh
                        </button>
                    </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3">Member</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3">Roles</th>
                                    <th className="px-5 py-3 text-right">Moderation</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.map((m) => (
                                    <tr key={m.id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-3">
                                                <img src={m.avatar} alt={m.displayName} className="w-10 h-10 rounded-full object-cover" />
                                                <div>
                                                    <p className="font-semibold text-gray-900 dark:text-white">{m.displayName}</p>
                                                    <p className="text-xs text-gray-400">@{m.username} • {m.id}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {verifiedSet.has(m.id) ? (
                                                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400">
                                                    ✓ Verified
                                                </span>
                                            ) : (
                                                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                                                    Unverified
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {m.roles.map((r) => (
                                                    <span
                                                        key={r.id}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border"
                                                        style={{ borderColor: `${r.color}66`, color: r.color, backgroundColor: `${r.color}15` }}
                                                    >
                                                        {r.name}
                                                        <button onClick={() => handleRemoveRole(m.id, r.id)} className="hover:opacity-60">✕</button>
                                                    </span>
                                                ))}
                                                <select
                                                    defaultValue=""
                                                    onChange={(e) => {
                                                        handleAddRole(m.id, e.target.value);
                                                        e.target.value = '';
                                                    }}
                                                    className="px-2 py-0.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300"
                                                >
                                                    <option value="">+ Role</option>
                                                    {roles
                                                        .filter((r) => !m.roles.some((mr) => mr.id === r.id))
                                                        .map((r) => (
                                                            <option key={r.id} value={r.id}>{r.name}</option>
                                                        ))}
                                                </select>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    onClick={() => {
                                                        setNickModal(m);
                                                        setNickname(m.displayName);
                                                    }}
                                                    className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs text-gray-700 dark:text-gray-300"
                                                >
                                                    Nick
                                                </button>
                                                <button
                                                    onClick={() => handleTimeout(m, m.timedOutUntil ? 0 : 10)}
                                                    className="px-2.5 py-1 rounded-lg bg-warning-50 dark:bg-warning-500/15 text-warning-700 dark:text-warning-400 text-xs font-medium"
                                                >
                                                    {m.timedOutUntil ? 'Untimeout' : 'Timeout 10m'}
                                                </button>
                                                <button
                                                    onClick={() => handleKick(m)}
                                                    className="px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400 text-xs font-medium"
                                                >
                                                    Kick
                                                </button>
                                                <button
                                                    onClick={() => handleBan(m)}
                                                    className="px-2.5 py-1 rounded-lg bg-error-50 dark:bg-error-500/15 text-error-700 dark:text-error-400 text-xs font-medium"
                                                >
                                                    Ban
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {nickModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setNickModal(null)}>
                    <form
                        onSubmit={handleSaveNickname}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Edit Nickname: @{nickModal.username}</h3>
                        <input
                            type="text"
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            placeholder="Leave empty to reset"
                            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setNickModal(null)} className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm">
                                Cancel
                            </button>
                            <button type="submit" className="px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-semibold">
                                Save
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
