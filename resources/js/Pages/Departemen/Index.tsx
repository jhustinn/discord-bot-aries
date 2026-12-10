import React, { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';

interface DepartemenItem {
    global_departemen_id: string;
    code: string;
    name: string;
    slug: string;
    clan_tag: string | null;
    logo_url: string | null;
    description: string | null;
    is_active: boolean;
    is_default: boolean;
    ships_count: number;
    roles_count: number;
    players_count: number;
    tickets_count: number;
    teams_count: number;
    seasons_count: number;
    guilds_count: number;
    created_at: string | null;
}

interface Props {
    departemens: DepartemenItem[];
    activeDepartemenId: string | null;
}

export default function DepartemenIndex({ departemens, activeDepartemenId }: Props) {
    const { tr } = useLanguage();
    const [showCreate, setShowCreate] = useState(false);
    const [editing, setEditing] = useState<DepartemenItem | null>(null);

    const createForm = useForm({
        code: '',
        name: '',
        clan_tag: '',
        description: '',
        clone_master_data: true,
    });

    const editForm = useForm({
        name: '',
        clan_tag: '',
        description: '',
        is_active: true,
    });

    const openEdit = (dep: DepartemenItem) => {
        setEditing(dep);
        editForm.setData({
            name: dep.name,
            clan_tag: dep.clan_tag || '',
            description: dep.description || '',
            is_active: dep.is_active,
        });
    };

    const submitCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/departemen', {
            preserveScroll: true,
            onSuccess: () => {
                createForm.reset();
                setShowCreate(false);
            },
        });
    };

    const submitEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        editForm.put(`/departemen/${editing.global_departemen_id}`, {
            preserveScroll: true,
            onSuccess: () => setEditing(null),
        });
    };

    const handleSwitch = (id: string) => {
        router.post('/departemen/switch', { global_departemen_id: id }, { preserveScroll: true });
    };

    const handleDelete = (dep: DepartemenItem) => {
        if (!confirm(tr(`Hapus client "${dep.name}" (${dep.code}) beserta seluruh data master-nya?`, `Delete client "${dep.name}" (${dep.code}) and all its master data?`))) return;
        router.delete(`/departemen/${dep.global_departemen_id}`, { preserveScroll: true });
    };

    const activeDep = departemens.find((d) => d.global_departemen_id === activeDepartemenId);

    return (
        <AppLayout title={tr('Client / Departemen', 'Clients / Departments')}>
            <Head title={tr('Client / Departemen', 'Clients / Departments')} />

            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {tr('Client & Departemen', 'Clients & Departments')} (`global.global_departemen`)
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {tr(
                                'Kelola multi-client / departemen. Semua data master (Ships, Roles, Permissions, Ranks, Seasons, Teams, Bot Config) terisolasi per ',
                                'Manage multi-client departments. All master data (Ships, Roles, Permissions, Ranks, Seasons, Teams, Bot Config) is isolated per '
                            )}
                            <code className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-xs">global_departemen_id</code>.
                        </p>
                    </div>
                    <button
                        onClick={() => setShowCreate(true)}
                        className="px-4 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        + {tr('Tambah Client', 'Add Client')}
                    </button>
                </div>

                {/* Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Client Aktif', 'Active Client')}</p>
                        <p className="text-xl font-bold text-brand-500 mt-1">
                            {activeDep ? `${activeDep.name} (${activeDep.code})` : '—'}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-mono truncate">
                            ID: {activeDep?.global_departemen_id || '-'}
                        </p>
                    </div>
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Total Client', 'Total Clients')}</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{departemens.length}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {departemens.filter((d) => d.is_active).length} {tr('aktif', 'active')}
                        </p>
                    </div>
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Isolasi Data Master', 'Master Data Isolation')}</p>
                        <p className="text-lg font-bold text-success-600 dark:text-success-400 mt-1">{tr('Terisolasi per ID Dep', 'Scoped by Dept ID')}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {tr('7 Schema PostgreSQL • Auto-Filter Eloquent', '7 PostgreSQL Schemas • Eloquent Auto-Scope')}
                        </p>
                    </div>
                </div>

                {/* Client Cards Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {departemens.map((dep) => {
                        const isActive = dep.global_departemen_id === activeDepartemenId;
                        return (
                            <div
                                key={dep.global_departemen_id}
                                className={`p-6 rounded-lg bg-white dark:bg-gray-900 border transition-all ${
                                    isActive
                                        ? 'border-brand-500 ring-2 ring-brand-500/20'
                                        : 'border-gray-200 dark:border-gray-800'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-11 h-11 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold text-sm flex items-center justify-center border border-brand-500/20">
                                            {dep.code.slice(0, 4)}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                                    {dep.name}
                                                </h3>
                                                <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                                                    {dep.code}
                                                </span>
                                                {dep.is_default && (
                                                    <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-brand-500/10 text-brand-600 dark:text-brand-400">
                                                        DEFAULT
                                                    </span>
                                                )}
                                                {isActive && (
                                                    <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-success-500/15 text-success-600 dark:text-success-400">
                                                        ● ACTIVE SESSION
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-400 font-mono mt-0.5">
                                                {dep.global_departemen_id}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {dep.description && (
                                    <p className="text-sm text-gray-600 dark:text-gray-300 mt-3">{dep.description}</p>
                                )}

                                {/* Master Data Counts */}
                                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 text-center">
                                    {[
                                        ['Ships', dep.ships_count],
                                        ['Roles', dep.roles_count],
                                        ['Players', dep.players_count],
                                        ['Tickets', dep.tickets_count],
                                        ['Teams', dep.teams_count],
                                        ['Seasons', dep.seasons_count],
                                        ['Guilds', dep.guilds_count],
                                    ].map(([label, val]) => (
                                        <div key={String(label)} className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/60">
                                            <p className="text-sm font-bold text-gray-900 dark:text-white">{val}</p>
                                            <p className="text-[10px] text-gray-500 dark:text-gray-400">{label}</p>
                                        </div>
                                    ))}
                                </div>

                                {/* Actions */}
                                <div className="flex items-center justify-between gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                                    <div className="flex items-center gap-2">
                                        {!isActive ? (
                                            <button
                                                onClick={() => handleSwitch(dep.global_departemen_id)}
                                                className="px-3.5 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold transition-colors"
                                            >
                                                {tr('Masuk ke Client Ini', 'Switch to This Client')}
                                            </button>
                                        ) : (
                                            <span className="text-xs font-medium text-success-600 dark:text-success-400">
                                                {tr('Sedang aktif digunakan', 'Currently active')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => openEdit(dep)}
                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                        >
                                            Edit
                                        </button>
                                        {!dep.is_default && (
                                            <button
                                                onClick={() => handleDelete(dep)}
                                                className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                            >
                                                {tr('Hapus', 'Delete')}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Create Modal */}
            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{tr('Tambah Client / Departemen Baru', 'Add New Client / Department')}</h2>
                        <form onSubmit={submitCreate} className="space-y-4 mt-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        {tr('Kode Client *', 'Client Code *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="NOVA"
                                        value={createForm.data.code}
                                        onChange={(e) => createForm.setData('code', e.target.value.toUpperCase())}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                    {createForm.errors.code && (
                                        <p className="text-xs text-error-500 mt-1">{createForm.errors.code}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Clan Tag
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="NOVA"
                                        value={createForm.data.clan_tag}
                                        onChange={(e) => createForm.setData('clan_tag', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Nama Client / Clan *', 'Client / Clan Name *')}
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="NOVA Fleet Clan"
                                    value={createForm.data.name}
                                    onChange={(e) => createForm.setData('name', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Deskripsi', 'Description')}
                                </label>
                                <textarea
                                    rows={2}
                                    placeholder={tr('Keterangan singkat client...', 'Brief client description...')}
                                    value={createForm.data.description}
                                    onChange={(e) => createForm.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={createForm.data.clone_master_data}
                                    onChange={(e) => createForm.setData('clone_master_data', e.target.checked)}
                                    className="rounded border-gray-300 text-brand-500"
                                />
                                {tr('Clone data master awal (Ships, Permissions, Clan Ranks) dari default client (ARIES)', 'Clone initial master data (Ships, Permissions, Clan Ranks) from default client (ARIES)')}
                            </label>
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
                                    disabled={createForm.processing}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {createForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan Client', 'Save Client')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Modal */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            {tr('Edit Client', 'Edit Client')} ({editing.code})
                        </h2>
                        <form onSubmit={submitEdit} className="space-y-4 mt-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Nama Client *', 'Client Name *')}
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
                                    Clan Tag
                                </label>
                                <input
                                    type="text"
                                    value={editForm.data.clan_tag}
                                    onChange={(e) => editForm.setData('clan_tag', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Deskripsi', 'Description')}
                                </label>
                                <textarea
                                    rows={2}
                                    value={editForm.data.description}
                                    onChange={(e) => editForm.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                            {!editing.is_default && (
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={editForm.data.is_active}
                                        onChange={(e) => editForm.setData('is_active', e.target.checked)}
                                        className="rounded border-gray-300 text-brand-500"
                                    />
                                    {tr('Client Aktif', 'Active Client')}
                                </label>
                            )}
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
                                    disabled={editForm.processing}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {editForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Perbarui Client', 'Update Client')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
