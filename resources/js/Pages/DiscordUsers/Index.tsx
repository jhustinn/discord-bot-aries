import React, { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';

interface DepartemenOption {
    global_departemen_id: string;
    code: string;
    name: string;
    is_default: boolean;
}

interface DiscordUserRow {
    user_id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
    is_bot?: boolean;
    departemen?: { global_departemen_id: string; code: string; name: string } | null;
    joined_at?: string | null;
}

interface Props {
    users: DiscordUserRow[];
    departemens: DepartemenOption[];
    selectedDepartemenId: string;
    canFilterDepartemen: boolean;
    discordError?: string | null;
}

export default function DiscordUsersIndex({
    users,
    departemens,
    selectedDepartemenId,
    canFilterDepartemen,
    discordError,
}: Props) {
    const [search, setSearch] = useState('');
    const [showBots, setShowBots] = useState(false);
    const [syncing, setSyncing] = useState(false);

    const depFilterOptions = useMemo<CustomSelectOption<string>[]>(
        () => [
            { value: '', label: 'Semua Departemen', icon: '🌐', badge: `${departemens.length} client` },
            ...departemens.map((d) => ({
                value: d.global_departemen_id,
                label: d.name,
                subtitle: d.code,
                icon: '🏢',
                badge: d.is_default ? 'DEFAULT' : d.code,
                color: '#4F46E5',
            })),
        ],
        [departemens]
    );

    const handleDepartemenChange = (depId: string) => {
        router.get(
            '/discord-users',
            depId ? { departemen: depId } : {},
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const handleSync = () => {
        setSyncing(true);
        router.post(
            '/discord-users/sync',
            selectedDepartemenId ? { global_departemen_id: selectedDepartemenId } : {},
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            }
        );
    };

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return users.filter((u) => {
            if (!showBots && u.is_bot) return false;
            if (!q) return true;
            return (
                (u.username || '').toLowerCase().includes(q) ||
                (u.global_name || '').toLowerCase().includes(q) ||
                u.user_id.toLowerCase().includes(q) ||
                (u.departemen?.name || '').toLowerCase().includes(q)
            );
        });
    }, [users, search, showBots]);

    return (
        <AppLayout>
            <Head title="Discord Users" />

            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Discord Users</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Direktori akun Discord dari server terhubung, tiket verifikasi, dan RBAC (`discord.discord_users`).
                        </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <span className="px-3.5 py-2 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs font-semibold text-brand-600 dark:text-brand-400">
                            {filtered.length} User
                        </span>
                        <button
                            onClick={handleSync}
                            disabled={syncing}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                        >
                            {syncing ? '⏳ Menyinkronkan...' : '🔄 Sync dari Discord'}
                        </button>
                    </div>
                </div>

                {discordError && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
                        <strong>Info Discord API:</strong> {discordError}
                    </div>
                )}

                {/* Filter & Search Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <input
                            type="text"
                            placeholder="Cari username, display name, atau Discord ID..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white w-full sm:w-80 focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                        <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={showBots}
                                onChange={(e) => setShowBots(e.target.checked)}
                                className="rounded border-gray-300 text-brand-500"
                            />
                            Tampilkan Bot
                        </label>
                    </div>

                    {canFilterDepartemen && (
                        <div className="w-full sm:w-64">
                            <CustomSelect
                                options={depFilterOptions}
                                value={selectedDepartemenId}
                                onChange={(val: string) => handleDepartemenChange(val)}
                                placeholder="Filter Departemen..."
                                size="sm"
                                searchable={departemens.length > 5}
                            />
                        </div>
                    )}
                </div>

                {/* Discord Users Table */}
                <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3.5">Discord User ID</th>
                                    <th className="px-5 py-3.5">Username</th>
                                    <th className="px-5 py-3.5">Display Name</th>
                                    {canFilterDepartemen && <th className="px-5 py-3.5">Departemen</th>}
                                    <th className="px-5 py-3.5">Joined At</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canFilterDepartemen ? 5 : 4}
                                            className="px-5 py-10 text-center text-sm text-gray-400"
                                        >
                                            Belum ada Discord user tercatat. Klik <strong>🔄 Sync dari Discord</strong> untuk menarik member dari server Discord.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((u) => (
                                        <tr key={u.user_id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                                            <td className="px-5 py-3.5 font-mono text-xs text-gray-600 dark:text-gray-300">
                                                {u.user_id}
                                            </td>
                                            <td className="px-5 py-3.5 font-semibold text-gray-900 dark:text-white">
                                                <div className="flex items-center gap-2.5">
                                                    {u.avatar ? (
                                                        <img
                                                            src={u.avatar}
                                                            alt={u.username}
                                                            className="w-7 h-7 rounded-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="w-7 h-7 rounded-full bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-bold flex items-center justify-center">
                                                            {(u.username || '?')[0].toUpperCase()}
                                                        </div>
                                                    )}
                                                    <span>@{u.username}</span>
                                                    {u.is_bot && (
                                                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                                                            BOT
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                                                {u.global_name || '—'}
                                            </td>
                                            {canFilterDepartemen && (
                                                <td className="px-5 py-3.5">
                                                    {u.departemen ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">
                                                            {u.departemen.name} ({u.departemen.code})
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-gray-400">—</span>
                                                    )}
                                                </td>
                                            )}
                                            <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                                                {u.joined_at ? new Date(u.joined_at).toLocaleString() : '—'}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
