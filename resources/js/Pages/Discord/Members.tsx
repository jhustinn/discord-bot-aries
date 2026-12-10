import React, { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable, { DataTableColumn } from '../../components/ui/table/DataTable';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';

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
    const { tr } = useLanguage();
    const isLoadingMembers = members === undefined;
    const memberList = members ?? [];
    const [showBots, setShowBots] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [switchingServer, setSwitchingServer] = useState(false);
    const [nickModal, setNickModal] = useState<DiscordMember | null>(null);
    const [nickname, setNickname] = useState('');

    const selectServer = (guildId: string) => {
        setSwitchingServer(true);
        router.get('/discord/members', { guild: guildId }, {
            preserveScroll: true,
            onFinish: () => setSwitchingServer(false),
        });
    };

    const clanSet = useMemo(() => new Set(clanMemberDiscordIds), [clanMemberDiscordIds]);

    const visibleMembers = useMemo(
        () => (showBots ? memberList : memberList.filter((m) => !m.isBot)),
        [memberList, showBots]
    );

    const serverOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            servers.map((srv) => ({
                value: srv.id,
                label: srv.name,
                image: srv.icon,
                icon: !srv.icon ? (
                    <span className="w-5 h-5 rounded-md bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300 font-bold text-[10px] inline-flex items-center justify-center">
                        {srv.name.slice(0, 2).toUpperCase()}
                    </span>
                ) : undefined,
                badge: srv.is_default ? 'DEFAULT' : undefined,
                badgeColor: '#435ebe',
            })),
        [servers]
    );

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
        if (!confirm(tr(`Kick ${m.displayName} dari server Discord?`, `Kick ${m.displayName} from the Discord server?`))) return;
        router.post(
            `/discord/members/${m.id}/kick`,
            { reason: 'Kicked via Admin Panel', ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            { preserveScroll: true }
        );
    };

    const handleBan = (m: DiscordMember) => {
        if (!confirm(tr(`BAN PERMANEN ${m.displayName} dari server Discord?`, `PERMANENTLY BAN ${m.displayName} from the Discord server?`))) return;
        router.post(
            `/discord/members/${m.id}/ban`,
            { reason: 'Banned via Admin Panel', ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            { preserveScroll: true }
        );
    };

    const columns: DataTableColumn<DiscordMember>[] = [
        {
            key: 'displayName',
            header: tr('Member Discord', 'Discord Member'),
            sortable: true,
            sortValue: (m) => m.displayName.toLowerCase(),
            render: (m) => (
                <div className="flex items-center gap-3">
                    <img
                        src={m.avatar}
                        alt={m.displayName}
                        loading="lazy"
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-gray-900 dark:text-white truncate">
                                {m.displayName}
                            </p>
                            {m.isBot && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                                    BOT
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-gray-400 font-mono truncate">
                            @{m.username} • {m.id}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            sortable: true,
            sortValue: (m) => (clanSet.has(m.id) ? 1 : 0),
            render: (m) => (
                <div className="flex flex-col gap-1 items-start">
                    {clanSet.has(m.id) ? (
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-success-500/15 text-success-600 dark:text-success-400">
                            ✓ {tr('Anggota Clan', 'Clan Member')}
                        </span>
                    ) : (
                        <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-500">
                            {tr('Tamu Server', 'Server Guest')}
                        </span>
                    )}
                    {m.timedOutUntil && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            ⏱ {tr('Di-Timeout', 'Timed Out')}
                        </span>
                    )}
                </div>
            ),
        },
        {
            key: 'roles',
            header: tr('Role Discord', 'Discord Roles'),
            render: (m) => (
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
                                    type="button"
                                    onClick={() => handleRemoveRole(m.id, r.id)}
                                    className="hover:bg-black/20 rounded px-0.5 text-[10px]"
                                    title={tr('Hapus role', 'Remove role')}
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
            ),
        },
        {
            key: 'moderation',
            header: tr('Moderasi', 'Moderation'),
            align: 'right',
            render: (m) =>
                !m.isBot ? (
                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        <button
                            type="button"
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
                                type="button"
                                onClick={() => handleTimeout(m, 0)}
                                className="px-2.5 py-1 rounded-lg bg-success-500/15 text-success-600 dark:text-success-400 text-xs font-semibold"
                            >
                                Unmute
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => handleTimeout(m, 10)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold"
                            >
                                Timeout 10m
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleKick(m)}
                            className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-semibold"
                        >
                            Kick
                        </button>
                        <button
                            type="button"
                            onClick={() => handleBan(m)}
                            className="px-2.5 py-1 rounded-lg bg-error-500/15 text-error-600 dark:text-error-400 text-xs font-semibold"
                        >
                            Ban
                        </button>
                    </div>
                ) : null,
        },
    ];

    return (
        <AppLayout title={tr('Member Discord', 'Discord Members')}>
            <Head title={tr('Member Discord & Moderasi', 'Discord Members & Moderation')} />

            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {tr('Member Discord & Moderasi', 'Discord Members & Moderation')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {isLoadingMembers
                                ? tr('Memuat daftar member server Discord...', 'Loading Discord server members...')
                                : tr(
                                      `${visibleMembers.length} member server • Kelola role Discord, nickname, timeout, kick & ban langsung dari Laravel.`,
                                      `${visibleMembers.length} server member(s) • Manage Discord roles, nicknames, timeouts, kicks & bans directly from Laravel.`
                                  )}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSync}
                            disabled={syncing}
                            className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                        >
                            {syncing ? `⏳ ${tr('Menyinkronkan...', 'Syncing...')}` : `🔄 ${tr('Sync Server', 'Sync Server')}`}
                        </button>
                    </div>
                </div>

                {discordError && (
                    <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
                        <strong>{tr('Info Discord API:', 'Discord API Info:')}</strong> {discordError}
                    </div>
                )}

                <DataTable
                    data={isLoadingMembers ? undefined : visibleMembers}
                    columns={columns}
                    rowKey={(m) => m.id}
                    loading={isLoadingMembers}
                    refreshing={syncing || switchingServer}
                    skeletonRows={8}
                    defaultPerPage={25}
                    perPageOptions={[10, 25, 50, 100]}
                    resizableHeight={true}
                    defaultHeight={520}
                    storageKey="dt_discord_members_height"
                    searchPlaceholder={tr('Cari member, username, role, atau Discord ID...', 'Search member, username, role, or Discord ID...')}
                    searchableText={(m) =>
                        `${m.displayName} ${m.username} ${m.id} ${m.roles.map((r) => r.name).join(' ')}`
                    }
                    emptyMessage={tr('Belum ada member server ditemukan.', 'No server members found.')}
                    toolbarLeft={
                        <>
                            {servers.length > 0 && (
                                <div className="w-56">
                                    <CustomSelect
                                        options={serverOptions}
                                        value={activeGuildId || servers[0]?.id || ''}
                                        onChange={(val: string) => selectServer(val)}
                                        placeholder={tr('Pilih Server Discord...', 'Select Discord Server...')}
                                        size="sm"
                                        searchable={servers.length > 4}
                                    />
                                </div>
                            )}
                            <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={showBots}
                                    onChange={(e) => setShowBots(e.target.checked)}
                                    className="rounded border-gray-300 text-[#435ebe]"
                                />
                                Bot
                            </label>
                        </>
                    }
                />
            </div>

            {/* Edit Nickname Modal */}
            {nickModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            {tr('Edit Nickname', 'Edit Nickname')}: @{nickModal.username}
                        </h2>
                        <form onSubmit={handleSaveNickname} className="space-y-4 mt-4">
                            <input
                                type="text"
                                maxLength={32}
                                placeholder={tr('Kosongkan untuk reset nickname', 'Leave blank to reset nickname')}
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
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold"
                                >
                                    {tr('Simpan', 'Save')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
