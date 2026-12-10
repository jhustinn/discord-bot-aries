import React, { useMemo, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';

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
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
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
            { value: '', label: tr('Semua Departemen', 'All Departments'), icon: '🌐', badge: `${departemens.length} ${tr('client', 'clients')}` },
            ...departemens.map((d) => ({
                value: d.global_departemen_id,
                label: d.name,
                subtitle: d.code,
                icon: '🏢',
                badge: d.is_default ? 'DEFAULT' : d.code,
                color: '#4F46E5',
            })),
        ],
        [departemens, locale]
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
        if (!confirm(tr(`Hapus user "${u.name}" (${u.email})?`, `Delete user "${u.name}" (${u.email})?`))) return;
        router.delete(`/users/${u.id}`, { preserveScroll: true });
    };

    const isRoleSuperAdmin = (roleId: string) => {
        const found = roles.find((r) => r.role_id === roleId);
        return !!found?.is_superadmin_role;
    };

    const renderMenuChecklist = (form: typeof createForm) => {
        if (isRoleSuperAdmin(form.data.auth_roles_id)) {
            return (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300">
                    {tr(
                        'Role Super Admin otomatis memiliki akses penuh ke semua departemen, semua data, dan semua menu.',
                        'Super Admin role automatically grants full access to all departments, all data, and all menus.'
                    )}
                </div>
            );
        }

        const groups = Array.from(new Set(Object.values(menuCatalog).map((m) => m.group)));

        return (
            <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                        {tr('Menu yang Diizinkan (Khusus Departemennya)', 'Allowed Menus (Scoped to Department)')}
                    </label>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => form.setData('allowed_menus', [...defaultDepartemenMenus])}
                            className="text-[11px] font-medium text-brand-600 dark:text-brand-400 hover:underline"
                        >
                            {tr('Pilih Semua', 'Select All')}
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
                <div className="max-h-48 overflow-y-auto p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 space-y-3">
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
        <AppLayout title={tr('Manajemen User', 'Users')}>
            <Head title={tr('Manajemen User', 'Users')} />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Manajemen User', 'Users')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {isSuperAdmin
                                ? tr('Kelola semua user lintas departemen. Role tersinkronisasi langsung dengan halaman ', 'Manage all users across departments. Roles stay synced directly with ')
                                : tr(`Kelola user khusus departemen ${activeDepName || ''}. Role tersinkronisasi langsung dengan halaman `, `Manage users scoped to ${activeDepName || ''}. Roles stay synced directly with `)}
                            <Link href="/roles" className="text-brand-600 dark:text-brand-400 font-medium hover:underline">
                                /roles
                            </Link>
                            .
                        </p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="px-4 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        + {tr('Tambah User', 'Add User')}
                    </button>
                </div>

                {/* Filter & Tabs Bar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setActiveTab('web')}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                                activeTab === 'web'
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                        >
                            {tr('User Panel', 'Panel Users')} ({users.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('discord')}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                                activeTab === 'discord'
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                        >
                            {tr('Direktori Discord', 'Discord Directory')} ({discordUsers.length})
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
                                    placeholder={tr('Filter Departemen...', 'Filter Department...')}
                                    size="sm"
                                    searchable={departemens.length > 5}
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Tab 1: Web Panel Users */}
                {activeTab === 'web' && (
                    <DataTable
                        data={filteredUsers}
                        rowKey={(u) => u.id}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50, 100]}
                        searchValue={search}
                        onSearchChange={setSearch}
                        searchPlaceholder={tr('Cari nama, email, departemen, atau role...', 'Search name, email, department, or role...')}
                        searchableText={(u) =>
                            `${u.name} ${u.email} ${u.role_label} ${u.departemen?.name || ''} ${u.departemen?.code || ''}`
                        }
                        emptyMessage={tr('Belum ada user ditemukan.', 'No users found.')}
                        columns={[
                            {
                                key: 'name',
                                header: 'User',
                                sortable: true,
                                sortValue: (u) => u.name.toLowerCase(),
                                render: (u) => (
                                    <div>
                                        <p className="font-semibold text-gray-900 dark:text-white">
                                            {u.name}
                                            {u.id === currentUserId && (
                                                <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-800 text-gray-500">
                                                    {tr('Anda', 'You')}
                                                </span>
                                            )}
                                        </p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">{u.email}</p>
                                    </div>
                                ),
                            },
                            {
                                key: 'role',
                                header: 'Role (/roles)',
                                sortable: true,
                                sortValue: (u) => u.role_label.toLowerCase(),
                                render: (u) => {
                                    const badgeColor =
                                        u.rbac_role?.color || (u.is_superadmin ? '#dc2626' : '#4F46E5');
                                    const badgeIcon =
                                        u.rbac_role?.icon || (u.is_superadmin ? '👑' : '🛡️');
                                    return (
                                        <span
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white shadow-2xs"
                                            style={{ backgroundColor: badgeColor }}
                                        >
                                            <span>{badgeIcon}</span>
                                            <span>{u.role_label}</span>
                                        </span>
                                    );
                                },
                            },
                            {
                                key: 'departemen',
                                header: tr('Departemen', 'Department'),
                                sortable: true,
                                sortValue: (u) => (u.is_superadmin ? '0' : u.departemen?.name || 'zzz'),
                                render: (u) =>
                                    u.is_superadmin ? (
                                        <span className="text-xs font-medium text-brand-600 dark:text-brand-400">
                                            🌐 {tr('Semua Departemen', 'All Departments')}
                                        </span>
                                    ) : u.departemen ? (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200">
                                            <span>{u.departemen.name}</span>
                                            <span className="text-[10px] text-gray-500">
                                                ({u.departemen.code})
                                            </span>
                                        </span>
                                    ) : (
                                        <span className="text-xs text-error-500">{tr('Belum ditugaskan', 'Unassigned')}</span>
                                    ),
                            },
                            {
                                key: 'menus',
                                header: tr('Akses Menu', 'Menu Access'),
                                render: (u) =>
                                    u.is_superadmin ? (
                                        <span className="text-xs text-gray-500 dark:text-gray-400">
                                            {tr(`Semua Menu (${u.effective_menus.length})`, `All Menus (${u.effective_menus.length})`)}
                                        </span>
                                    ) : (
                                        <span className="text-xs text-gray-600 dark:text-gray-300">
                                            {u.effective_menus.length} / {defaultDepartemenMenus.length} {tr('menu', 'menus')}
                                        </span>
                                    ),
                            },
                            {
                                key: 'status',
                                header: 'Status',
                                sortable: true,
                                sortValue: (u) => (u.is_active ? 1 : 0),
                                render: (u) => (
                                    <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                                            u.is_active
                                                ? 'bg-success-500/15 text-success-600 dark:text-success-400'
                                                : 'bg-error-500/15 text-error-600 dark:text-error-400'
                                        }`}
                                    >
                                        {u.is_active ? tr('Aktif', 'Active') : tr('Nonaktif', 'Inactive')}
                                    </span>
                                ),
                            },
                            {
                                key: 'actions',
                                header: tr('Aksi', 'Actions'),
                                align: 'right',
                                render: (u) => (
                                    <div className="inline-flex items-center gap-2 justify-end">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(u)}
                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                        >
                                            Edit
                                        </button>
                                        {u.id !== currentUserId && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(u)}
                                                className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                            >
                                                {tr('Hapus', 'Delete')}
                                            </button>
                                        )}
                                    </div>
                                ),
                            },
                        ]}
                    />
                )}

                {/* Tab 2: Discord Users Directory */}
                {activeTab === 'discord' && (
                    <DataTable
                        data={filteredDiscordUsers}
                        rowKey={(du) => du.user_id}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50, 100]}
                        searchValue={search}
                        onSearchChange={setSearch}
                        searchPlaceholder={tr('Cari username, display name, atau Discord ID...', 'Search username, display name, or Discord ID...')}
                        searchableText={(du) => `${du.user_id} ${du.username} ${du.global_name || ''}`}
                        emptyMessage={tr('Belum ada Discord user tercatat.', 'No Discord users recorded yet.')}
                        columns={[
                            {
                                key: 'user_id',
                                header: 'Discord User ID',
                                sortable: true,
                                render: (du) => (
                                    <span className="font-mono text-xs text-gray-600 dark:text-gray-300">
                                        {du.user_id}
                                    </span>
                                ),
                            },
                            {
                                key: 'username',
                                header: 'Username',
                                sortable: true,
                                render: (du) => (
                                    <span className="font-semibold text-gray-900 dark:text-white">
                                        @{du.username}
                                    </span>
                                ),
                            },
                            {
                                key: 'global_name',
                                header: tr('Nama Tampilan', 'Display Name'),
                                sortable: true,
                                render: (du) => (
                                    <span className="text-xs text-gray-600 dark:text-gray-300">
                                        {du.global_name || '—'}
                                    </span>
                                ),
                            },
                            {
                                key: 'joined_at',
                                header: tr('Bergabung', 'Joined At'),
                                sortable: true,
                                render: (du) => (
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                        {du.joined_at ? new Date(du.joined_at).toLocaleString(fmtLocale) : '—'}
                                    </span>
                                ),
                            },
                        ]}
                    />
                )}
            </div>

            {/* Create User Modal */}
            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{tr('Tambah User Baru', 'Add New User')}</h2>
                        <form onSubmit={submitCreate} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        {tr('Nama *', 'Name *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder={tr('Nama user', 'User name')}
                                        value={createForm.data.name}
                                        onChange={(e) => createForm.setData('name', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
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
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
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
                                    placeholder={tr('Minimal 6 karakter', 'Minimum 6 characters')}
                                    value={createForm.data.password}
                                    onChange={(e) => createForm.setData('password', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {isSuperAdmin && (
                                <CustomSelect
                                    label={tr('Departemen / Client *', 'Department / Client *')}
                                    options={depFormOptions}
                                    value={createForm.data.global_departemen_id}
                                    onChange={(val: string) => {
                                        createForm.setData({
                                            ...createForm.data,
                                            global_departemen_id: val,
                                            auth_roles_id: pickDefaultRoleId(val),
                                        });
                                    }}
                                    placeholder={tr('Pilih Departemen...', 'Select Department...')}
                                    size="md"
                                />
                            )}

                            <CustomSelect
                                label={tr('Role (Sama dengan /roles) *', 'Role (Synced with /roles) *')}
                                options={buildRoleSelectOptions(createForm.data.global_departemen_id)}
                                value={createForm.data.auth_roles_id}
                                onChange={(val: string) => createForm.setData('auth_roles_id', val)}
                                placeholder={tr('Pilih Role dari /roles...', 'Select Role from /roles...')}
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
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={createForm.processing || !createForm.data.auth_roles_id}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {createForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan User', 'Save User')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit User Modal */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            {tr('Edit User', 'Edit User')}: {editing.name}
                        </h2>
                        <form onSubmit={submitEdit} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        {tr('Nama *', 'Name *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={editForm.data.name}
                                        onChange={(e) => editForm.setData('name', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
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
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Password Baru (opsional)', 'New Password (optional)')}
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    placeholder={tr('Kosongkan jika tidak ganti', 'Leave blank to keep current')}
                                    value={editForm.data.password}
                                    onChange={(e) => editForm.setData('password', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {isSuperAdmin && (
                                <CustomSelect
                                    label={tr('Departemen / Client *', 'Department / Client *')}
                                    options={depFormOptions}
                                    value={editForm.data.global_departemen_id}
                                    onChange={(val: string) => {
                                        editForm.setData({
                                            ...editForm.data,
                                            global_departemen_id: val,
                                            auth_roles_id: pickDefaultRoleId(val),
                                        });
                                    }}
                                    placeholder={tr('Pilih Departemen...', 'Select Department...')}
                                    size="md"
                                />
                            )}

                            <CustomSelect
                                label={tr('Role (Sama dengan /roles) *', 'Role (Synced with /roles) *')}
                                options={buildRoleSelectOptions(editForm.data.global_departemen_id)}
                                value={editForm.data.auth_roles_id}
                                onChange={(val: string) => editForm.setData('auth_roles_id', val)}
                                placeholder={tr('Pilih Role dari /roles...', 'Select Role from /roles...')}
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
                                {tr('Akun Aktif (bisa login)', 'Active Account (can sign in)')}
                            </label>

                            {renderMenuChecklist(editForm)}

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setEditing(null)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={editForm.processing || !editForm.data.auth_roles_id}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {editForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan Perubahan', 'Save Changes')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
