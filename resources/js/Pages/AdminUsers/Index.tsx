import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface DepartemenOption {
    global_departemen_id: string;
    code: string;
    name: string;
    is_default: boolean;
}

interface AdminUserItem {
    id: number;
    name: string;
    email: string;
    role: 'superadmin' | 'admin';
    role_label: string;
    is_superadmin: boolean;
    is_active: boolean;
    global_departemen_id: string | null;
    departemen: { global_departemen_id: string; code: string; name: string } | null;
    allowed_menus: string[] | null;
    effective_menus: string[];
    created_at: string | null;
}

interface MenuMeta {
    label: string;
    group: string;
}

interface Props {
    adminUsers: AdminUserItem[];
    departemens: DepartemenOption[];
    menuCatalog: Record<string, MenuMeta>;
    defaultDepartemenMenus: string[];
}

export default function AdminUsersIndex({
    adminUsers,
    departemens,
    menuCatalog,
    defaultDepartemenMenus,
}: Props) {
    const { props } = usePage<{ auth: { user: { id: number } | null } }>();
    const currentUserId = props.auth?.user?.id;

    const [showCreate, setShowCreate] = useState(false);
    const [editing, setEditing] = useState<AdminUserItem | null>(null);

    const defaultDepId = departemens[0]?.global_departemen_id ?? '';

    const createForm = useForm({
        name: '',
        email: '',
        password: '',
        role: 'admin' as 'superadmin' | 'admin',
        global_departemen_id: defaultDepId,
        allowed_menus: [...defaultDepartemenMenus],
        is_active: true,
    });

    const editForm = useForm({
        name: '',
        email: '',
        password: '',
        role: 'admin' as 'superadmin' | 'admin',
        global_departemen_id: defaultDepId,
        allowed_menus: [...defaultDepartemenMenus],
        is_active: true,
    });

    const toggleMenu = (form: typeof createForm, key: string) => {
        const current = form.data.allowed_menus;
        if (current.includes(key)) {
            form.setData('allowed_menus', current.filter((m) => m !== key));
        } else {
            form.setData('allowed_menus', [...current, key]);
        }
    };

    const openEdit = (u: AdminUserItem) => {
        setEditing(u);
        editForm.setData({
            name: u.name,
            email: u.email,
            password: '',
            role: u.role,
            global_departemen_id: u.global_departemen_id || defaultDepId,
            allowed_menus:
                u.allowed_menus && u.allowed_menus.length > 0
                    ? [...u.allowed_menus]
                    : [...defaultDepartemenMenus],
            is_active: u.is_active,
        });
    };

    const submitCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/admin-users', {
            preserveScroll: true,
            onSuccess: () => {
                createForm.reset();
                createForm.setData({
                    name: '',
                    email: '',
                    password: '',
                    role: 'admin',
                    global_departemen_id: defaultDepId,
                    allowed_menus: [...defaultDepartemenMenus],
                    is_active: true,
                });
                setShowCreate(false);
            },
        });
    };

    const submitEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        editForm.put(`/admin-users/${editing.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditing(null),
        });
    };

    const handleDelete = (u: AdminUserItem) => {
        if (!confirm(`Hapus akun "${u.name}" (${u.email})?`)) return;
        router.delete(`/admin-users/${u.id}`, { preserveScroll: true });
    };

    const superAdminCount = adminUsers.filter((u) => u.is_superadmin).length;
    const deptAdminCount = adminUsers.filter((u) => !u.is_superadmin).length;

    const renderMenuChecklist = (form: typeof createForm) => {
        if (form.data.role === 'superadmin') {
            return (
                <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs text-brand-700 dark:text-brand-300">
                    <strong>Super Admin</strong> otomatis memiliki akses penuh ke <strong>semua departemen</strong>,{' '}
                    <strong>semua data</strong>, dan <strong>semua menu</strong> (termasuk Clients / Departemen &amp; Admin Accounts).
                </div>
            );
        }

        const groups = Array.from(new Set(Object.values(menuCatalog).map((m) => m.group)));

        return (
            <div className="space-y-3">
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
                <div className="max-h-52 overflow-y-auto p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 space-y-3">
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

    return (
        <AppLayout>
            <Head title="Admin Accounts & RBAC" />

            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Admin Accounts &amp; Web RBAC
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Kelola hak akses panel web: <strong>Super Admin</strong> (akses seluruh departemen &amp; menu) dan{' '}
                            <strong>Admin Departemen</strong> (terkunci ke data &amp; menu departemennya saja).
                        </p>
                    </div>
                    <button
                        onClick={() => setShowCreate(true)}
                        className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        + Tambah Admin
                    </button>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Super Admin</p>
                        <p className="text-2xl font-bold text-brand-500 mt-1">{superAdminCount}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Akses penuh semua client &amp; menu</p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Admin Departemen</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{deptAdminCount}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Terkunci sesuai departemen &amp; menu</p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Total Akun</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{adminUsers.length}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {adminUsers.filter((u) => u.is_active).length} aktif
                        </p>
                    </div>
                </div>

                {/* Users Table */}
                <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3.5">Akun</th>
                                    <th className="px-5 py-3.5">Role</th>
                                    <th className="px-5 py-3.5">Departemen / Scope</th>
                                    <th className="px-5 py-3.5">Akses Menu</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {adminUsers.map((u) => (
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
                                            {u.is_superadmin ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-brand-500/15 text-brand-600 dark:text-brand-400">
                                                    👑 Super Admin
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                                    🛡️ Admin Departemen
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-5 py-4">
                                            {u.is_superadmin ? (
                                                <span className="text-xs font-medium text-brand-600 dark:text-brand-400">
                                                    🌐 Semua Departemen
                                                </span>
                                            ) : u.departemen ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200">
                                                    <span>{u.departemen.name}</span>
                                                    <span className="text-[10px] text-gray-500">({u.departemen.code})</span>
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
                                                onClick={() => openEdit(u)}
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
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Create Modal */}
            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Tambah Akun Admin</h2>
                        <form onSubmit={submitCreate} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Nama *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Admin ARIES"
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
                                        placeholder="admin.nova@aries.com"
                                        value={createForm.data.email}
                                        onChange={(e) => createForm.setData('email', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                    {createForm.errors.email && (
                                        <p className="text-xs text-error-500 mt-1">{createForm.errors.email}</p>
                                    )}
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Role *
                                    </label>
                                    <select
                                        value={createForm.data.role}
                                        onChange={(e) =>
                                            createForm.setData('role', e.target.value as 'superadmin' | 'admin')
                                        }
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="admin">Admin Departemen (Per Client)</option>
                                        <option value="superadmin">Super Admin (Semua Client &amp; Menu)</option>
                                    </select>
                                </div>
                            </div>

                            {createForm.data.role === 'admin' && (
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Departemen / Client *
                                    </label>
                                    <select
                                        required
                                        value={createForm.data.global_departemen_id}
                                        onChange={(e) => createForm.setData('global_departemen_id', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        {departemens.map((d) => (
                                            <option key={d.global_departemen_id} value={d.global_departemen_id}>
                                                {d.name} ({d.code})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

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
                                    disabled={createForm.processing}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {createForm.processing ? 'Menyimpan...' : 'Buat Akun'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Modal */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            Edit Akun: {editing.name}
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
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Role *
                                    </label>
                                    <select
                                        value={editForm.data.role}
                                        onChange={(e) =>
                                            editForm.setData('role', e.target.value as 'superadmin' | 'admin')
                                        }
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="admin">Admin Departemen</option>
                                        <option value="superadmin">Super Admin</option>
                                    </select>
                                </div>
                            </div>

                            {editForm.data.role === 'admin' && (
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Departemen / Client *
                                    </label>
                                    <select
                                        required
                                        value={editForm.data.global_departemen_id}
                                        onChange={(e) => editForm.setData('global_departemen_id', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        {departemens.map((d) => (
                                            <option key={d.global_departemen_id} value={d.global_departemen_id}>
                                                {d.name} ({d.code})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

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
                                    disabled={editForm.processing}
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
