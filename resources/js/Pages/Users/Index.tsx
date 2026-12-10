import React, { useMemo, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';

interface DepartemenOption {
    global_departemen_id: string;
    code: string;
    name: string;
    is_default: boolean;
}

interface RoleOption {
    role_id: string;
    global_departemen_id: string;
    role_name: string;
    role_slug: string;
    color: string;
    icon: string;
    is_system: boolean;
    is_superadmin_role: boolean;
    discord_role_name?: string | null;
}

interface UserItem {
    id: number;
    name: string;
    email: string;
    role: string;
    auth_roles_id: string | null;
    role_label: string;
    rbac_role: {
        role_id: string;
        role_name: string;
        role_slug: string;
        color: string;
        icon: string;
        is_system: boolean;
    } | null;
    is_superadmin: boolean;
    is_active: boolean;
    global_departemen_id: string | null;
    departemen: { global_departemen_id: string; code: string; name: string } | null;
    allowed_menus: string[] | null;
    effective_menus: string[];
    created_at: string | null;
}

interface DiscordUserItem {
    user_id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
    global_departemen_id?: string | null;
    joined_at?: string | null;
}

interface MenuMeta {
    label: string;
    group: string;
}

interface Props {
    users: UserItem[];
    discordUsers: DiscordUserItem[];
    roles: RoleOption[];
    departemens: DepartemenOption[];
    selectedDepartemenId: string;
    canFilterDepartemen: boolean;
    menuCatalog: Record<string, MenuMeta>;
    defaultDepartemenMenus: string[];
}

export default function UsersIndex({
    users,
    discordUsers,
    roles,
    departemens,
    selectedDepartemenId,
    canFilterDepartemen,
    menuCatalog,
    defaultDepartemenMenus,
}: Props) {
    const { props } = usePage<{
        auth: { user: { id: number; is_superadmin?: boolean; global_departemen_id?: string | null } | null };
    }>();
    const currentUserId = props.auth?.user?.id;
    const isSuperAdmin = !!props.auth?.user?.is_superadmin;

    const [activeTab, setActiveTab] = useState<'web' | 'discord'>('web');
    const [search, setSearch] = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [editing, setEditing] = useState<UserItem | null>(null);

    const defaultDepId =
        selectedDepartemenId ||
        props.auth?.user?.global_departemen_id ||
        departemens[0]?.global_departemen_id ||
        '';

    const getRolesForDep = (depId: string): RoleOption[] => {
        // Roles from /roles belonging to selected departemen + global Super Admin role (for Super Admin)
        const depRoles = roles.filter((r) => r.global_departemen_id === depId);
        if (isSuperAdmin) {
            const hasSuperInDep = depRoles.some((r) => r.is_superadmin_role);
            if (!hasSuperInDep) {
                const globalSuper = roles.find((r) => r.is_superadmin_role);
                if (globalSuper) {
                    return [globalSuper, ...depRoles];
                }
            }
        }
        return depRoles;
    };

    const pickDefaultRoleId = (depId: string): string => {
        const list = getRolesForDep(depId);
        const nonSuper = list.find((r) => !r.is_superadmin_role);
        return nonSuper?.role_id || list[0]?.role_id || '';
    };

    const createForm = useForm({
        name: '',
        email: '',
        password: '',
        auth_roles_id: pickDefaultRoleId(defaultDepId),
        global_departemen_id: defaultDepId,
        allowed_menus: [...defaultDepartemenMenus],
        is_active: true,
    });

    const editForm = useForm({
        name: '',
        email: '',
        password: '',
        auth_roles_id: '',
        global_departemen_id: defaultDepId,
        allowed_menus: [...defaultDepartemenMenus],
        is_active: true,
    });

    // Departemen filter options (Super Admin)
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

    const depFormOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            departemens.map((d) => ({
                value: d.global_departemen_id,
                label: d.name,
                subtitle: d.code,
                icon: '🏢',
                badge: d.code,
                color: '#4F46E5',
            })),
        [departemens]
    );

    const buildRoleSelectOptions = (depId: string): CustomSelectOption<string>[] => {
        return getRolesForDep(depId).map((r) => ({
            value: r.role_id,
            label: r.role_name,
            subtitle: r.discord_role_name ? `@${r.discord_role_name} • ${r.role_slug}` : r.role_slug,
            icon: r.icon || '🛡️',
            color: r.color || '#4F46E5',
            badge: r.is_superadmin_role ? 'ALL CLIENTS' : r.is_system ? 'SYSTEM' : 'DISCORD',
            badgeColor: r.color || '#4F46E5',
        }));
    };

    const handleDepartemenFilterChange = (depId: string) => {
        router.get(
            '/users',
            depId ? { departemen: depId } : {},
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return users;
        return users.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.role_label.toLowerCase().includes(q) ||
                (u.departemen?.name || '').toLowerCase().includes(q) ||
                (u.departemen?.code || '').toLowerCase().includes(q)
        );
    }, [users, search]);

    const filteredDiscordUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return discordUsers;
        return discordUsers.filter(
            (u) =>
                (u.username || '').toLowerCase().includes(q) ||
                (u.global_name || '').toLowerCase().includes(q) ||
                u.user_id.toLowerCase().includes(q)
        );
    }, [discordUsers, search]);

    const toggleMenu = (form: typeof createForm, key: string) => {
        const current = form.data.allowed_menus;
        if (current.includes(key)) {
            form.setData('allowed_menus', current.filter((m) => m !== key));
        } else {
            form.setData('allowed_menus', [...current, key]);
        }
    };

    const openCreateModal = () => {
        const initDep = defaultDepId;
        createForm.setData({
            name: '',
            email: '',
            password: '',
            auth_roles_id: pickDefaultRoleId(initDep),
            global_departemen_id: initDep,
            allowed_menus: [...defaultDepartemenMenus],
            is_active: true,
        });
        createForm.clearErrors();
        setShowCreate(true);
    };

    const openEditModal = (u: UserItem) => {
        const depId = u.global_departemen_id || defaultDepId;
        let resolvedRoleId = u.auth_roles_id || '';
        if (!resolvedRoleId) {
            const depRoles = getRolesForDep(depId);
            if (u.is_superadmin) {
                resolvedRoleId = depRoles.find((r) => r.is_superadmin_role)?.role_id || '';
            } else {
                resolvedRoleId =
                    depRoles.find((r) => r.role_slug === 'admin')?.role_id ||
                    depRoles.find((r) => !r.is_superadmin_role)?.role_id ||
                    '';
            }
        }
        setEditing(u);
        editForm.setData({
            name: u.name,
            email: u.email,
            password: '',
            auth_roles_id: resolvedRoleId,
            global_departemen_id: depId,
            allowed_menus:
                u.allowed_menus && u.allowed_menus.length > 0
                    ? [...u.allowed_menus]
                    : [...defaultDepartemenMenus],
            is_active: u.is_active,
        });
        editForm.clearErrors();
    };

    const submitCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/users', {
            preserveScroll: true,
            onSuccess: () => setShowCreate(false),
        });
    };

    const submitEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        editForm.put(`/users/${editing.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditing(null),
        });
    };

    const handleDelete = (u: UserItem) => {
        if (!confirm(`Hapus user "${u.name}" (${u.email})?`)) return;
        router.delete(`/users/${u.id}`, { preserveScroll: true });
    };

    const isRoleSuperAdmin = (roleId: string) => {
        const found = roles.find((r) => r.role_id === roleId);
        return !!found?.is_superadmin_role;
    };

    const renderMenuChecklist = (form: typeof createForm) => {
        if (isRoleSuperAdmin(form.data.auth_roles_id)) {
            return (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300">
                    Role <strong>Super Admin</strong> otomatis memiliki akses penuh ke <strong>semua departemen</strong>,{' '}
                    <strong>semua data</strong>, dan <strong>semua menu</strong>.
                </div>
            );
        }

        const groups = Array.from(new Set(Object.values(menuCatalog).map((m) => m.group)));

        return (
            <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                        Menu yang Diizinkan (Khusus Departemennya)
                    </label>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => form.setData('allowed_menus', [...defaultDepartemenMenus])}
                            className="text-[11px] font-medium text-brand-600 dark:text-brand-400 hover:underline"
                        >
                            Pilih Semua
                        </button>
                        <button
                            type="button"
                            onClick={() => form.setData('allowed_menus', ['dashboard'])}
                            className="text-[11px] font-medium text-gray-500 hover:underline"
                        >
                            Minimal
                        </button>
                    </div>
                </div>
                <div className="max-h-48 overflow-y-auto p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 space-y-3">
                    {groups.map((grp) => (
                        <div key={grp}>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                                {grp}
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                                {Object.entries(menuCatalog)
                                    .filter(([, meta]) => meta.group === grp)
                                    .map(([key, meta]) => (
                                        <label
                                            key={key}
                                            className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-200 cursor-pointer"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={form.data.allowed_menus.includes(key)}
                                                onChange={() => toggleMenu(form, key)}
                                                className="rounded border-gray-300 text-brand-500"
                                            />
                                            <span>{meta.label}</span>
                                        </label>
                                    ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const activeDepName = departemens.find((d) => d.global_departemen_id === selectedDepartemenId)?.name;

    return (
        <AppLayout>
            <Head title="Users" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Users</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {isSuperAdmin
                                ? 'Kelola semua user lintas departemen. Role tersinkronisasi langsung dengan halaman '
                                : `Kelola user khusus departemen ${activeDepName || ''}. Role tersinkronisasi langsung dengan halaman `}
                            <Link href="/roles" className="text-brand-600 dark:text-brand-400 font-medium hover:underline">
                                /roles
                            </Link>
                            .
                        </p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        + Tambah User
                    </button>
                </div>

                {/* Filter & Tabs Bar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setActiveTab('web')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                                activeTab === 'web'
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                        >
                            Panel Users ({users.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('discord')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                                activeTab === 'discord'
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                        >
                            Discord Directory ({discordUsers.length})
                        </button>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        {/* Departemen Filter (Super Admin Only) */}
                        {canFilterDepartemen && (
                            <div className="w-full sm:w-64">
                                <CustomSelect
                                    options={depFilterOptions}
                                    value={selectedDepartemenId}
                                    onChange={(val: string) => handleDepartemenFilterChange(val)}
                                    placeholder="Filter Departemen..."
                                    size="sm"
                                    searchable={departemens.length > 5}
                                />
                            </div>
                        )}

                        <input
                            type="text"
                            placeholder="Cari nama, email, atau role..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white w-full sm:w-60 focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                    </div>
                </div>

                {/* Tab 1: Web Panel Users */}
                {activeTab === 'web' && (
                    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-5 py-3.5">User</th>
                                        <th className="px-5 py-3.5">Role (`/roles`)</th>
                                        <th className="px-5 py-3.5">Departemen</th>
                                        <th className="px-5 py-3.5">Akses Menu</th>
                                        <th className="px-5 py-3.5">Status</th>
                                        <th className="px-5 py-3.5 text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {filteredUsers.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-5 py-10 text-center text-sm text-gray-400">
                                                Belum ada user ditemukan.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredUsers.map((u) => {
                                            const badgeColor =
                                                u.rbac_role?.color || (u.is_superadmin ? '#dc2626' : '#4F46E5');
                                            const badgeIcon =
                                                u.rbac_role?.icon || (u.is_superadmin ? '👑' : '🛡️');
                                            return (
                                                <tr key={u.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                                                    <td className="px-5 py-4">
                                                        <p className="font-semibold text-gray-900 dark:text-white">
                                                            {u.name}
                                                            {u.id === currentUserId && (
                                                                <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-800 text-gray-500">
                                                                    You
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400">{u.email}</p>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <span
                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white shadow-2xs"
                                                            style={{ backgroundColor: badgeColor }}
                                                        >
                                                            <span>{badgeIcon}</span>
                                                            <span>{u.role_label}</span>
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        {u.is_superadmin ? (
                                                            <span className="text-xs font-medium text-brand-600 dark:text-brand-400">
                                                                🌐 Semua Departemen
                                                            </span>
                                                        ) : u.departemen ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200">
                                                                <span>{u.departemen.name}</span>
                                                                <span className="text-[10px] text-gray-500">
                                                                    ({u.departemen.code})
                                                                </span>
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-error-500">Belum ditugaskan</span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        {u.is_superadmin ? (
                                                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                                                Semua Menu ({u.effective_menus.length})
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-gray-600 dark:text-gray-300">
                                                                {u.effective_menus.length} / {defaultDepartemenMenus.length} menu
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <span
                                                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                                                                u.is_active
                                                                    ? 'bg-success-500/15 text-success-600 dark:text-success-400'
                                                                    : 'bg-error-500/15 text-error-600 dark:text-error-400'
                                                            }`}
                                                        >
                                                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4 text-right space-x-2">
                                                        <button
                                                            onClick={() => openEditModal(u)}
                                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                                        >
                                                            Edit
                                                        </button>
                                                        {u.id !== currentUserId && (
                                                            <button
                                                                onClick={() => handleDelete(u)}
                                                                className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                                            >
                                                                Hapus
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab 2: Discord Users Directory */}
                {activeTab === 'discord' && (
                    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-5 py-3.5">Discord User ID</th>
                                        <th className="px-5 py-3.5">Username</th>
                                        <th className="px-5 py-3.5">Display Name</th>
                                        <th className="px-5 py-3.5">Joined At</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {filteredDiscordUsers.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-400">
                                                Belum ada Discord user tercatat.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredDiscordUsers.map((du) => (
                                            <tr key={du.user_id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                                                <td className="px-5 py-3.5 font-mono text-xs text-gray-600 dark:text-gray-300">
                                                    {du.user_id}
                                                </td>
                                                <td className="px-5 py-3.5 font-semibold text-gray-900 dark:text-white">
                                                    @{du.username}
                                                </td>
                                                <td className="px-5 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                                                    {du.global_name || '—'}
                                                </td>
                                                <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                                                    {du.joined_at ? new Date(du.joined_at).toLocaleString() : '—'}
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

            {/* Create User Modal */}
            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Tambah User Baru</h2>
                        <form onSubmit={submitCreate} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Nama *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Nama user"
                                        value={createForm.data.name}
                                        onChange={(e) => createForm.setData('name', e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Email *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        placeholder="user@aries.com"
                                        value={createForm.data.email}
                                        onChange={(e) => createForm.setData('email', e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                    {createForm.errors.email && (
                                        <p className="text-xs text-error-500 mt-1">{createForm.errors.email}</p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    Password *
                                </label>
                                <input
                                    type="password"
                                    required
                                    minLength={6}
                                    placeholder="Minimal 6 karakter"
                                    value={createForm.data.password}
                                    onChange={(e) => createForm.setData('password', e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {isSuperAdmin && (
                                <CustomSelect
                                    label="Departemen / Client *"
                                    options={depFormOptions}
                                    value={createForm.data.global_departemen_id}
                                    onChange={(val: string) => {
                                        createForm.setData({
                                            ...createForm.data,
                                            global_departemen_id: val,
                                            auth_roles_id: pickDefaultRoleId(val),
                                        });
                                    }}
                                    placeholder="Pilih Departemen..."
                                    size="md"
                                />
                            )}

                            <CustomSelect
                                label="Role (Sama dengan /roles) *"
                                options={buildRoleSelectOptions(createForm.data.global_departemen_id)}
                                value={createForm.data.auth_roles_id}
                                onChange={(val: string) => createForm.setData('auth_roles_id', val)}
                                placeholder="Pilih Role dari /roles..."
                                searchable
                                size="md"
                                error={createForm.errors.auth_roles_id}
                            />

                            {renderMenuChecklist(createForm)}

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCreate(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={createForm.processing || !createForm.data.auth_roles_id}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {createForm.processing ? 'Menyimpan...' : 'Simpan User'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit User Modal */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            Edit User: {editing.name}
                        </h2>
                        <form onSubmit={submitEdit} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Nama *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={editForm.data.name}
                                        onChange={(e) => editForm.setData('name', e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Email *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        value={editForm.data.email}
                                        onChange={(e) => editForm.setData('email', e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    Password Baru (opsional)
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    placeholder="Kosongkan jika tidak ganti"
                                    value={editForm.data.password}
                                    onChange={(e) => editForm.setData('password', e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {isSuperAdmin && (
                                <CustomSelect
                                    label="Departemen / Client *"
                                    options={depFormOptions}
                                    value={editForm.data.global_departemen_id}
                                    onChange={(val: string) => {
                                        editForm.setData({
                                            ...editForm.data,
                                            global_departemen_id: val,
                                            auth_roles_id: pickDefaultRoleId(val),
                                        });
                                    }}
                                    placeholder="Pilih Departemen..."
                                    size="md"
                                />
                            )}

                            <CustomSelect
                                label="Role (Sama dengan /roles) *"
                                options={buildRoleSelectOptions(editForm.data.global_departemen_id)}
                                value={editForm.data.auth_roles_id}
                                onChange={(val: string) => editForm.setData('auth_roles_id', val)}
                                placeholder="Pilih Role dari /roles..."
                                searchable
                                size="md"
                                error={editForm.errors.auth_roles_id}
                            />

                            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={editForm.data.is_active}
                                    onChange={(e) => editForm.setData('is_active', e.target.checked)}
                                    className="rounded border-gray-300 text-brand-500"
                                />
                                Akun Aktif (bisa login)
                            </label>

                            {renderMenuChecklist(editForm)}

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setEditing(null)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={editForm.processing || !editForm.data.auth_roles_id}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {editForm.processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
