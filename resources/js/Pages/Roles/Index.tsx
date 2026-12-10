import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { CustomSelect, CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';

const COLOR_PALETTE = [
    '#DC2626', '#EA580C', '#D97706', '#16A34A', '#0D9488', '#2563EB',
    '#4F46E5', '#7C3AED', '#C026D3', '#DB2777', '#4B5563', '#1F2937',
];
const ICON_PRESETS = ['👑', '⚡', '⭐', '🛡️', '⚓', '⚔️', '👁️', '🎯', '🎖️', '🔥', '🚀', '💎'];

interface RbacPermission {
    permission_id: string;
    permission_name: string;
    permission_slug: string;
    category: string;
    description?: string;
}

interface RbacRole {
    role_id: string;
    role_name: string;
    role_slug: string;
    description: string | null;
    is_system: boolean;
    is_active: boolean;
    discord_role_id: string | null;
    discord_role_name: string | null;
    color: string;
    icon: string;
    members_count: number;
    permissions_count: number;
    permission_ids: string[];
}

interface UserAssignment {
    id: string;
    user_id: string;
    player_name: string;
    player_id: string | null;
    player_level: number | null;
    role_id: string;
    role: {
        role_id: string;
        role_name: string;
        role_slug: string;
        color: string;
        icon: string;
        is_system: boolean;
    } | null;
    assigned_by: string;
    assigned_at: string | null;
}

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
    isBot: boolean;
}

interface DiscordSyncStatus {
    configured: boolean;
    guildName: string | null;
    guildId: string | null;
    serverRolesCount: number;
    linkedRolesCount: number;
    unlinkedRolesCount: number;
    error: string | null;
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
    roles: RbacRole[];
    permissions: RbacPermission[];
    userAssignments: UserAssignment[];
    discordRoles?: DiscordRole[];
    discordMembers?: DiscordMember[];
    discordSyncStatus?: DiscordSyncStatus;
}

export default function RolesIndex({
    servers = [],
    activeGuildId = null,
    roles,
    permissions,
    userAssignments,
    discordRoles = [],
    discordMembers = [],
    discordSyncStatus,
}: Props) {
    const { tr } = useLanguage();
    const [activeTab, setActiveTab] = useState<'roles' | 'users'>('roles');
    const [search, setSearch] = useState('');
    const [syncing, setSyncing] = useState(false);

    // Role Create/Edit Modal
    const [roleModal, setRoleModal] = useState(false);
    const [editingRole, setEditingRole] = useState<RbacRole | null>(null);
    const [roleName, setRoleName] = useState('');
    const [roleDesc, setRoleDesc] = useState('');
    const [roleColor, setRoleColor] = useState('#4F46E5');
    const [roleIcon, setRoleIcon] = useState('🛡️');
    const [roleDiscordId, setRoleDiscordId] = useState('');

    // Permission Matrix Modal
    const [permModalRole, setPermModalRole] = useState<RbacRole | null>(null);
    const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

    // Multi-Role Assignment Modal
    const [assignModal, setAssignModal] = useState(false);
    const [assignUserId, setAssignUserId] = useState('');
    const [assignRoleIds, setAssignRoleIds] = useState<string[]>([]);

    const groupedPermissions = useMemo(() => {
        const map: Record<string, RbacPermission[]> = {};
        permissions.forEach((p) => {
            const cat = p.category || 'General';
            if (!map[cat]) map[cat] = [];
            map[cat].push(p);
        });
        return map;
    }, [permissions]);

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

    // Group user assignments per user (1 user -> many roles)
    const groupedMembers = useMemo(() => {
        const memberMap = new Map<string, DiscordMember>();
        discordMembers.forEach((m) => memberMap.set(m.id, m));

        const grouped = new Map<string, {
            user_id: string;
            displayName: string;
            username: string;
            avatar: string;
            assignments: UserAssignment[];
        }>();

        userAssignments.forEach((a) => {
            const dm = memberMap.get(a.user_id);
            if (!grouped.has(a.user_id)) {
                grouped.set(a.user_id, {
                    user_id: a.user_id,
                    displayName: dm?.displayName || a.player_name || a.user_id,
                    username: dm?.username || a.player_name || a.user_id,
                    avatar: dm?.avatar || '',
                    assignments: [],
                });
            }
            grouped.get(a.user_id)!.assignments.push(a);
        });

        return Array.from(grouped.values()).filter((g) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            return g.displayName.toLowerCase().includes(q) || g.user_id.includes(q);
        });
    }, [userAssignments, discordMembers, search]);

    const memberOptions: CustomSelectOption[] = useMemo(
        () =>
            discordMembers
                .filter((m) => !m.isBot)
                .map((m) => ({
                    value: m.id,
                    label: m.displayName,
                    description: `@${m.username} (${m.id})`,
                    avatar: m.avatar,
                })),
        [discordMembers]
    );

    const roleOptions: CustomSelectOption[] = useMemo(
        () =>
            roles.map((r) => ({
                value: r.role_id,
                label: r.role_name,
                description: r.discord_role_name ? `Discord: @${r.discord_role_name}` : r.role_slug,
                icon: r.icon,
                color: r.color,
            })),
        [roles]
    );

    const selectServer = (guildId: string) => {
        router.get('/roles', { guild: guildId }, { preserveScroll: true });
    };

    const handleSyncDiscord = () => {
        setSyncing(true);
        router.post(
            '/roles/sync-discord',
            { ...(activeGuildId ? { guild_id: activeGuildId } : {}) },
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            }
        );
    };

    const openCreateRole = () => {
        setEditingRole(null);
        setRoleName('');
        setRoleDesc('');
        setRoleColor('#4F46E5');
        setRoleIcon('🛡️');
        setRoleDiscordId('');
        setRoleModal(true);
    };

    const openEditRole = (role: RbacRole) => {
        setEditingRole(role);
        setRoleName(role.role_name);
        setRoleDesc(role.description || '');
        setRoleColor(role.color || '#4F46E5');
        setRoleIcon(role.icon || '🛡️');
        setRoleDiscordId(role.discord_role_id || '');
        setRoleModal(true);
    };

    const saveRole = (e: React.FormEvent) => {
        e.preventDefault();
        const linkedDiscord = discordRoles.find((d) => d.id === roleDiscordId);
        const payload = {
            role_name: roleName,
            description: roleDesc,
            color: roleColor,
            icon: roleIcon,
            discord_role_id: roleDiscordId || null,
            discord_role_name: linkedDiscord?.name || null,
        };

        if (editingRole) {
            router.put(`/roles/${editingRole.role_id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setRoleModal(false),
            });
        } else {
            router.post('/roles', payload, {
                preserveScroll: true,
                onSuccess: () => setRoleModal(false),
            });
        }
    };

    const deleteRole = (role: RbacRole) => {
        if (
            !confirm(
                tr(
                    `Hapus role "${role.role_name}" (beserta role Discord yang terhubung)?`,
                    `Delete role "${role.role_name}" (and linked Discord role)?`
                )
            )
        )
            return;
        router.delete(`/roles/${role.role_id}`, { preserveScroll: true });
    };

    const openPermissions = (role: RbacRole) => {
        setPermModalRole(role);
        setSelectedPerms(role.permission_ids || []);
    };

    const savePermissions = () => {
        if (!permModalRole) return;
        router.post(
            `/roles/${permModalRole.role_id}/permissions`,
            { permission_ids: selectedPerms },
            {
                preserveScroll: true,
                onSuccess: () => setPermModalRole(null),
            }
        );
    };

    const handleAssignSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!assignUserId || assignRoleIds.length === 0) return;
        router.post(
            '/roles/user-assignments',
            { user_id: assignUserId, role_ids: assignRoleIds },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAssignModal(false);
                    setAssignUserId('');
                    setAssignRoleIds([]);
                },
            }
        );
    };

    const handleRevoke = (assignmentId: string) => {
        if (
            !confirm(
                tr(
                    'Cabut role ini dari member & Discord?',
                    'Revoke this role from user and Discord?'
                )
            )
        )
            return;
        router.delete(`/roles/user-assignments/${assignmentId}`, { preserveScroll: true });
    };

    const filteredRoles = roles.filter(
        (r) =>
            r.role_name.toLowerCase().includes(search.toLowerCase()) ||
            r.role_slug.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <AppLayout title={tr('Role & Hak Akses', 'Roles & Permissions')}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {tr('Role Discord & Web Terpadu (RBAC 1:1)', 'Unified Discord & Web Roles (1:1 RBAC)')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr(
                                'Sinkronisasi 2 arah antara Discord Server Roles & Web RBAC langsung via Discord API v10',
                                'Two-way sync between Discord Server Roles & Web RBAC directly via Discord API v10'
                            )}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={handleSyncDiscord}
                            disabled={syncing || (discordSyncStatus && !discordSyncStatus.configured)}
                            className="px-4 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-sm font-medium hover:bg-brand-100 disabled:opacity-50 inline-flex items-center gap-2"
                        >
                            {syncing ? (
                                <>
                                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                    </svg>
                                    {tr('Menyinkronkan...', 'Syncing...')}
                                </>
                            ) : (
                                <>🔄 {tr('Sync Discord Roles', 'Sync Discord Roles')}</>
                            )}
                        </button>
                        {activeTab === 'roles' ? (
                            <button
                                type="button"
                                onClick={openCreateRole}
                                className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                            >
                                + {tr('Buat Role', 'Create Role')}
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setAssignModal(true)}
                                className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                            >
                                + {tr('Assign Multi-Role', 'Assign Multi-Role')}
                            </button>
                        )}
                    </div>
                </div>

                {/* Live Discord Sync Status Strip */}
                {!discordSyncStatus ? (
                    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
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
                            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-[#435ebe]" />
                                {tr('Memuat status live Discord...', 'Loading live Discord status...')}
                            </span>
                            <div className="h-4 w-24 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                            <div className="h-4 w-24 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                        </div>
                    </div>
                ) : (
                    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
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
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                                    discordSyncStatus.configured && discordSyncStatus.guildId
                                        ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        discordSyncStatus.configured && discordSyncStatus.guildId
                                            ? 'bg-green-500'
                                            : 'bg-amber-500'
                                    }`}
                                />
                                {discordSyncStatus.configured && discordSyncStatus.guildId
                                    ? `${tr('Server Terhubung', 'Connected Server')}: ${discordSyncStatus.guildName || discordSyncStatus.guildId}`
                                    : tr('Bot Discord Belum Terhubung', 'Discord Bot Not Connected')}
                            </span>
                            <span className="text-gray-600 dark:text-gray-300">
                                {tr('Role Discord', 'Discord Roles')}: <strong>{discordSyncStatus.serverRolesCount}</strong>
                            </span>
                            <span className="text-gray-600 dark:text-gray-300">
                                {tr('Terhubung 1:1', 'Linked 1:1')}: <strong className="text-emerald-600 dark:text-emerald-400">{discordSyncStatus.linkedRolesCount}</strong>
                            </span>
                            {discordSyncStatus.unlinkedRolesCount > 0 && (
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                    • {discordSyncStatus.unlinkedRolesCount} {tr('role web belum terhubung ke Discord', 'web role(s) not linked to Discord')}
                                </span>
                            )}
                        </div>
                        {(!discordSyncStatus.configured || discordSyncStatus.error) && (
                            <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                                <span>{discordSyncStatus.error || tr('Konfigurasi token di Bot Studio terlebih dahulu.', 'Configure bot token in Bot Studio first.')}</span>
                                <Link href="/bot-monitor" className="text-[#435ebe] font-semibold hover:underline shrink-0">
                                    Bot Studio →
                                </Link>
                            </div>
                        )}
                    </div>
                )}

                {/* Unified 2 Tabs + Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                        <button
                            type="button"
                            onClick={() => setActiveTab('roles')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                                activeTab === 'roles'
                                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                            }`}
                        >
                            🛡️ {tr('Role & Hak Akses', 'Roles & Permissions')} ({roles.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('users')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                                activeTab === 'users'
                                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                            }`}
                        >
                            👥 {tr('Assignment Member', 'Member Assignments')} ({groupedMembers.length})
                        </button>
                    </div>

                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                            activeTab === 'roles'
                                ? tr('Cari role...', 'Search roles...')
                                : tr('Cari member...', 'Search members...')
                        }
                        className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white w-full sm:w-64"
                    />
                </div>

                {/* TAB 1: Roles Grid */}
                {activeTab === 'roles' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredRoles.map((role) => (
                            <div
                                key={role.role_id}
                                className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col justify-between gap-4"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-3">
                                            <span
                                                className="w-11 h-11 rounded-lg flex items-center justify-center text-xl"
                                                style={{ backgroundColor: `${role.color}22`, color: role.color }}
                                            >
                                                {role.icon}
                                            </span>
                                            <div>
                                                <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                                    {role.role_name}
                                                    {role.is_system && (
                                                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-800 text-gray-500 uppercase">
                                                            {tr('Sistem', 'System')}
                                                        </span>
                                                    )}
                                                </h3>
                                                <p className="font-mono text-xs text-gray-400">{role.role_slug}</p>
                                            </div>
                                        </div>
                                        <span
                                            className="w-3.5 h-3.5 rounded-full flex-shrink-0 mt-1"
                                            style={{ backgroundColor: role.color }}
                                        />
                                    </div>

                                    {role.description && (
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 line-clamp-2">
                                            {role.description}
                                        </p>
                                    )}

                                    <div className="flex flex-wrap gap-2 mt-4 text-xs">
                                        <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-medium">
                                            🔑 {role.permissions_count} {tr('Izin', 'Perms')}
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-medium">
                                            👥 {role.members_count} {tr('Member', 'Members')}
                                        </span>
                                        {role.discord_role_id ? (
                                            <span className="px-2.5 py-1 rounded-lg bg-[#5865F2]/15 text-[#5865F2] font-medium">
                                                ✓ {tr('Terhubung Discord', 'Discord Linked')}
                                            </span>
                                        ) : (
                                            <span className="px-2.5 py-1 rounded-lg bg-warning-50 text-warning-600 dark:bg-warning-500/15 font-medium">
                                                {tr('Belum Terhubung', 'Unlinked')}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                    <button
                                        onClick={() => openPermissions(role)}
                                        className="flex-1 py-2 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-semibold hover:bg-brand-100"
                                    >
                                        {tr('Matriks Hak Akses', 'Permissions Matrix')}
                                    </button>
                                    <button
                                        onClick={() => openEditRole(role)}
                                        className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        {tr('Ubah', 'Edit')}
                                    </button>
                                    {!role.is_system && (
                                        <button
                                            onClick={() => deleteRole(role)}
                                            className="px-2.5 py-2 rounded-lg text-error-600 hover:bg-error-50 dark:hover:bg-error-500/10 text-xs"
                                        >
                                            🗑️
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* TAB 2: Member Multi-Role Assignments */}
                {activeTab === 'users' && (
                    <DataTable
                        data={groupedMembers}
                        rowKey={(gm) => gm.user_id}
                        loading={!discordSyncStatus && groupedMembers.length === 0}
                        refreshing={syncing}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50, 100]}
                        searchPlaceholder={tr('Cari member, Discord ID, atau role...', 'Search member, Discord ID, or role...')}
                        searchableText={(gm) =>
                            `${gm.displayName} ${gm.username} ${gm.user_id} ${gm.assignments.map((a) => a.role?.role_name || '').join(' ')}`
                        }
                        emptyMessage={tr(
                            'Belum ada assignment role member. Klik "+ Assign Multi-Role" atau "Sync Discord Roles".',
                            'No member role assignments yet. Click "+ Assign Multi-Role" or "Sync Discord Roles".'
                        )}
                        columns={[
                            {
                                key: 'member',
                                header: tr('Member', 'Member'),
                                sortable: true,
                                sortValue: (gm) => gm.displayName.toLowerCase(),
                                render: (gm) => (
                                    <div className="flex items-center gap-3">
                                        {gm.avatar ? (
                                            <img src={gm.avatar} alt={gm.displayName} loading="lazy" className="w-9 h-9 rounded-full object-cover" />
                                        ) : (
                                            <div className="w-9 h-9 rounded-full bg-brand-500/15 text-brand-600 font-bold flex items-center justify-center text-xs">
                                                {gm.displayName.slice(0, 2).toUpperCase()}
                                            </div>
                                        )}
                                        <div>
                                            <p className="font-semibold text-gray-900 dark:text-white">{gm.displayName}</p>
                                            <p className="font-mono text-xs text-gray-400">{gm.user_id}</p>
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                key: 'roles',
                                header: tr('Role Terpasang (Multi-Role)', 'Assigned Roles (Multi-Role)'),
                                render: (gm) => (
                                    <div className="flex flex-wrap gap-1.5">
                                        {gm.assignments.map((a) => (
                                            <span
                                                key={a.id}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border"
                                                style={{
                                                    backgroundColor: `${a.role?.color || '#4F46E5'}18`,
                                                    borderColor: `${a.role?.color || '#4F46E5'}44`,
                                                    color: a.role?.color || '#4F46E5',
                                                }}
                                            >
                                                <span>{a.role?.icon || '🛡️'}</span>
                                                <span>{a.role?.role_name || tr('Tidak diketahui', 'Unknown')}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRevoke(a.id)}
                                                    className="ml-0.5 hover:opacity-70"
                                                    title={tr('Cabut role', 'Revoke role')}
                                                >
                                                    ✕
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                ),
                            },
                            {
                                key: 'action',
                                header: tr('Aksi Cepat', 'Quick Action'),
                                align: 'right',
                                render: (gm) => (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setAssignUserId(gm.user_id);
                                            setAssignRoleIds(gm.assignments.map((a) => a.role_id));
                                            setAssignModal(true);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-semibold hover:bg-brand-100"
                                    >
                                        + {tr('Tambah Role', 'Add Roles')}
                                    </button>
                                ),
                            },
                        ]}
                    />
                )}
            </div>

            {/* Create/Edit Role Modal */}
            {roleModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setRoleModal(false)}>
                    <form
                        onSubmit={saveRole}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4 overflow-visible"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                            {editingRole
                                ? `${tr('Edit Role', 'Edit Role')}: ${editingRole.role_name}`
                                : tr('Buat Role Terpadu', 'Create Unified Role')}
                        </h3>

                        <div>
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                {tr('Nama Role', 'Role Name')}
                            </label>
                            <input
                                type="text"
                                required
                                value={roleName}
                                onChange={(e) => setRoleName(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                {tr('Deskripsi', 'Description')}
                            </label>
                            <textarea
                                rows={2}
                                value={roleDesc}
                                onChange={(e) => setRoleDesc(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                {tr('Warna', 'Color')}
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {COLOR_PALETTE.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setRoleColor(c)}
                                        className={`w-7 h-7 rounded-full border-2 ${roleColor === c ? 'border-gray-900 dark:border-white scale-110' : 'border-transparent'}`}
                                        style={{ backgroundColor: c }}
                                    />
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                {tr('Ikon', 'Icon')}
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                                {ICON_PRESETS.map((ic) => (
                                    <button
                                        key={ic}
                                        type="button"
                                        onClick={() => setRoleIcon(ic)}
                                        className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center border ${
                                            roleIcon === ic
                                                ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/20'
                                                : 'border-gray-200 dark:border-gray-700'
                                        }`}
                                    >
                                        {ic}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                {tr(
                                    'Hubungkan ke Role Discord yang Ada (kosongkan untuk otomatis buat baru di Discord)',
                                    'Link Existing Discord Role (leave empty to auto-create in Discord)'
                                )}
                            </label>
                            <select
                                value={roleDiscordId}
                                onChange={(e) => setRoleDiscordId(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            >
                                <option value="">
                                    {tr('— Otomatis Buat Role Discord Baru —', '— Auto-Create New Discord Role —')}
                                </option>
                                {discordRoles.map((dr) => (
                                    <option key={dr.id} value={dr.id}>
                                        @{dr.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setRoleModal(false)} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm">
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold">
                                {tr('Simpan Role', 'Save Role')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Permissions Matrix Modal */}
            {permModalRole && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPermModalRole(null)}>
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-3xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 max-h-[88vh] flex flex-col"
                    >
                        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                {permModalRole.icon} {tr('Matriks Hak Akses', 'Permissions Matrix')} — {permModalRole.role_name}
                            </h3>
                            <button onClick={() => setPermModalRole(null)} className="text-gray-400">✕</button>
                        </div>

                        <div className="flex-1 overflow-y-auto py-4 space-y-5">
                            {Object.entries(groupedPermissions).map(([category, perms]) => (
                                <div key={category} className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">{category}</h4>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const catIds = perms.map((p) => p.permission_id);
                                                const allOn = catIds.every((id) => selectedPerms.includes(id));
                                                setSelectedPerms((prev) =>
                                                    allOn
                                                        ? prev.filter((id) => !catIds.includes(id))
                                                        : Array.from(new Set([...prev, ...catIds]))
                                                );
                                            }}
                                            className="text-xs text-brand-500 hover:underline"
                                        >
                                            {tr('Pilih / Hapus Semua', 'Toggle All')}
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {perms.map((p) => {
                                            const checked = selectedPerms.includes(p.permission_id);
                                            return (
                                                <label
                                                    key={p.permission_id}
                                                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                                                        checked
                                                            ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-500/10'
                                                            : 'border-gray-200 dark:border-gray-800'
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() =>
                                                            setSelectedPerms((prev) =>
                                                                checked
                                                                    ? prev.filter((id) => id !== p.permission_id)
                                                                    : [...prev, p.permission_id]
                                                            )
                                                        }
                                                        className="mt-0.5 rounded border-gray-300 text-brand-500"
                                                    />
                                                    <div>
                                                        <p className="text-xs font-semibold text-gray-900 dark:text-white">{p.permission_name}</p>
                                                        <p className="font-mono text-[11px] text-gray-400">{p.permission_slug}</p>
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="flex justify-end gap-2 pt-4 border-t border-gray-100 dark:border-gray-800">
                            <button onClick={() => setPermModalRole(null)} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm">
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button onClick={savePermissions} className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold">
                                {tr(`Simpan Hak Akses (${selectedPerms.length})`, `Save Permissions (${selectedPerms.length})`)}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Multi-Role Assignment Modal (uses CustomSelect with placement="top" & overflow-visible) */}
            {assignModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setAssignModal(false)}>
                    <form
                        onSubmit={handleAssignSubmit}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-5 overflow-visible"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                {tr('Assign Multi-Role ke Member', 'Assign Multi-Role to Member')}
                            </h3>
                            <button type="button" onClick={() => setAssignModal(false)} className="text-gray-400">✕</button>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
                                {tr('Pilih Member Discord', 'Select Discord Member')}
                            </label>
                            <CustomSelect
                                options={memberOptions}
                                value={assignUserId}
                                onChange={(val) => setAssignUserId(val as string)}
                                placeholder={tr('Pilih member server Discord...', 'Choose a Discord server member...')}
                                searchable
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
                                {tr('Pilih Role (Bisa Lebih dari 1 • Sinkron ke Discord)', 'Select Roles (Multiple Allowed • Syncs to Discord)')}
                            </label>
                            <CustomSelect
                                options={roleOptions}
                                value={assignRoleIds}
                                onChange={(val) => setAssignRoleIds(val as string[])}
                                placeholder={tr('Pilih satu atau lebih role...', 'Select one or more roles...')}
                                multiple
                                searchable
                                placement="top"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setAssignModal(false)} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm">
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={!assignUserId || assignRoleIds.length === 0}
                                className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white text-sm font-semibold"
                            >
                                {tr(`Assign ${assignRoleIds.length} Role`, `Assign ${assignRoleIds.length} Role(s)`)}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
