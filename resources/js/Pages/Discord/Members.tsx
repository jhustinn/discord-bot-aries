import React, { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { TableSkeleton } from '../../components/common/Skeleton';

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
    isBot?: boolean;
    timedOutUntil: string | null;
}

interface ServerOption {
    id: string;
    name: string;
    icon: string | null;
    is_default?: boolean;
}

interface Props {
    servers?: ServerOption[];
    activeGuildId?: string | null;
    members?: DiscordMember[];
    roles?: DiscordRole[];
    clanMemberDiscordIds: string[];
    discordError?: string | null;
}

export default function DiscordMembersPage({
    servers = [],
    activeGuildId = null,
    members,
    roles = [],
    clanMemberDiscordIds,
    discordError,
}: Props) {
    const isLoadingMembers = members === undefined;
    const memberList = members ?? [];
    const [search, setSearch] = useState('');
    const [showBots, setShowBots] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [nickModal, setNickModal] = useState<DiscordMember | null>(null);
    const [nickname, setNickname] = useState('');

    const selectServer = (guildId: string) => {
        router.get('/discord/members', { guild: guildId }, { preserveScroll: true });
    };

    const clanSet = useMemo(() => new Set(clanMemberDiscordIds), [clanMemberDiscordIds]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return memberList.filter((m) => {
            if (!showBots && m.isBot) return false;
            if (!q) return true;
            return (
                m.displayName.toLowerCase().includes(q) ||
                m.username.toLowerCase().includes(q) ||
                m.id.includes(q)
            );
        });
    }, [memberList, search, showBots]);

    const handleSync = () => {
        setSyncing(true);
        router.post(
            '/discord/members/sync',
            { ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            }
        );
    };

    const handleAddRole = (userId: string, roleId: string) => {
        if (!roleId) return;
        router.post(
            `/discord/members/${userId}/roles`,
            { role_id: roleId, ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            { preserveScroll: true }
        );
    };

    const handleRemoveRole = (userId: string, roleId: string) => {
        const qs = activeGuildId ? `?guild_id=${encodeURIComponent(activeGuildId)}` : '';
        router.delete(`/discord/members/${userId}/roles/${roleId}${qs}`, { preserveScroll: true });
    };

    const handleSaveNickname = (e: React.FormEvent) => {
        e.preventDefault();
        if (!nickModal) return;
        router.put(
            `/discord/members/${nickModal.id}/nickname`,
            { nickname, ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            {
                preserveScroll: true,
                onSuccess: () => setNickModal(null),
            }
        );
    };

    const handleTimeout = (m: DiscordMember, mins: number) => {
        router.post(
            `/discord/members/${m.id}/timeout`,
            {
                duration_minutes: mins,
                reason: 'Discord moderation via Admin Panel',
                ...(activeGuildId ? { guild_id: activeGuildId } : {}),
            },
            { preserveScroll: true }
        );
    };

    const handleKick = (m: DiscordMember) => {
        if (!confirm(`Kick ${m.displayName} dari server Discord?`)) return;
        router.post(
            `/discord/members/${m.id}/kick`,
            { reason: 'Kicked via Admin Panel', ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            { preserveScroll: true }
        );
    };

    const handleBan = (m: DiscordMember) => {
        if (!confirm(`BAN PERMANEN ${m.displayName} dari server Discord?`)) return;
        router.post(
            `/discord/members/${m.id}/ban`,
            { reason: 'Banned via Admin Panel', ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            { preserveScroll: true }
        );
    };

    return (
        <AppLayout title="Discord Members">
            <Head title="Discord Members & Moderation" />

            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Discord Members &amp; Moderation
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {isLoadingMembers
                                ? 'Memuat daftar member server Discord...'
                                : `${filtered.length} member server • Kelola role Discord, nickname, timeout, kick & ban langsung dari Laravel.`}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {servers.length > 0 && (
                            <select
                                value={activeGuildId || servers[0]?.id || ''}
                                onChange={(e) => selectServer(e.target.value)}
                                className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                title="Pilih Server Discord"
                            >
                                {servers.map((srv) => (
                                    <option key={srv.id} value={srv.id}>
                                        🏰 {srv.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cari member atau Discord ID..."
                            className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white w-56"
                        />
                        <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={showBots}
                                onChange={(e) => setShowBots(e.target.checked)}
                                className="rounded border-gray-300 text-brand-500"
                            />
                            Bot
                        </label>
                        <button
                            onClick={handleSync}
                            disabled={syncing}
                            className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                        >
                            {syncing ? '⏳ Syncing...' : '🔄 Sync Server'}
                        </button>
                    </div>
                </div>

                {discordError && (
                    <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
                        <strong>Info Discord API:</strong> {discordError}
                    </div>
                )}

                {isLoadingMembers ? (
                    <TableSkeleton rows={8} cols={4} />
                ) : (
                <div className="rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3.5">Discord Member</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5">Discord Roles</th>
                                    <th className="px-5 py-3.5 text-right">Moderation</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-400">
                                            Belum ada member server ditemukan.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((m) => (
                                        <tr key={m.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <img
                                                        src={m.avatar}
                                                        alt={m.displayName}
                                                        className="w-10 h-10 rounded-full object-cover"
                                                    />
                                                    <div>
                                                        <div className="flex items-center gap-1.5">
                                                            <p className="font-semibold text-gray-900 dark:text-white">
                                                                {m.displayName}
                                                            </p>
                                                            {m.isBot && (
                                                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                                                                    BOT
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-400 font-mono">
                                                            @{m.username} • {m.id}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex flex-col gap-1 items-start">
                                                    {clanSet.has(m.id) ? (
                                                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-success-500/15 text-success-600 dark:text-success-400">
                                                            ✓ Clan Member
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-500">
                                                            Server Guest
                                                        </span>
                                                    )}
                                                    {m.timedOutUntil && (
                                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                                            ⏱ Timed Out
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {m.roles.map((r) => (
                                                        <span
                                                            key={r.id}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold text-white"
                                                            style={{ backgroundColor: r.color || '#4F46E5' }}
                                                        >
                                                            {r.name}
                                                            {!m.isBot && (
                                                                <button
                                                                    onClick={() => handleRemoveRole(m.id, r.id)}
                                                                    className="hover:bg-black/20 rounded px-0.5 text-[10px]"
                                                                    title="Hapus role"
                                                                >
                                                                    ✕
                                                                </button>
                                                            )}
                                                        </span>
                                                    ))}
                                                    {!m.isBot && roles.length > 0 && (
                                                        <select
                                                            defaultValue=""
                                                            onChange={(e) => {
                                                                handleAddRole(m.id, e.target.value);
                                                                e.target.value = '';
                                                            }}
                                                            className="px-2 py-0.5 rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300"
                                                        >
                                                            <option value="">+ Role</option>
                                                            {roles
                                                                .filter((r) => !m.roles.some((mr) => mr.id === r.id))
                                                                .map((r) => (
                                                                    <option key={r.id} value={r.id}>
                                                                        {r.name}
                                                                    </option>
                                                                ))}
                                                        </select>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                {!m.isBot && (
                                                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                                        <button
                                                            onClick={() => {
                                                                setNickModal(m);
                                                                setNickname(m.displayName);
                                                            }}
                                                            className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                                        >
                                                            Nick
                                                        </button>
                                                        {m.timedOutUntil ? (
                                                            <button
                                                                onClick={() => handleTimeout(m, 0)}
                                                                className="px-2.5 py-1 rounded-lg bg-success-500/15 text-success-600 dark:text-success-400 text-xs font-semibold"
                                                            >
                                                                Unmute
                                                            </button>
                                                        ) : (
                                                            <button
                                                                onClick={() => handleTimeout(m, 10)}
                                                                className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold"
                                                            >
                                                                Timeout 10m
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={() => handleKick(m)}
                                                            className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-semibold"
                                                        >
                                                            Kick
                                                        </button>
                                                        <button
                                                            onClick={() => handleBan(m)}
                                                            className="px-2.5 py-1 rounded-lg bg-error-500/15 text-error-600 dark:text-error-400 text-xs font-semibold"
                                                        >
                                                            Ban
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
                )}
            </div>

            {/* Edit Nickname Modal */}
            {nickModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            Edit Nickname: @{nickModal.username}
                        </h2>
                        <form onSubmit={handleSaveNickname} className="space-y-4 mt-4">
                            <input
                                type="text"
                                maxLength={32}
                                placeholder="Kosongkan untuk reset nickname"
                                value={nickname}
                                onChange={(e) => setNickname(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setNickModal(null)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold"
                                >
                                    Simpan
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
