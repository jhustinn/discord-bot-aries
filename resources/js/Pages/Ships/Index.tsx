import React, { useMemo, useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';

interface Ship {
    id: string;
    name: string;
    class: string;
    tier: number;
    category: string;
    country: string | null;
    aliases: string[] | null;
    description: string | null;
}

interface ShipClassMeta {
    id: string;
    name: string;
    icon: string;
    count: number;
}

export default function ShipsIndex({ ships, classes }: { ships: Ship[]; classes: ShipClassMeta[] }) {
    const { tr } = useLanguage();
    const [activeClass, setActiveClass] = useState<string>('ALL');
    const [search, setSearch] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Ship | null>(null);
    const [form, setForm] = useState({
        name: '',
        class: 'frigates',
        tier: 3,
        category: 'Market',
        country: '',
        aliases: '',
        description: '',
    });

    const filtered = useMemo(() => {
        return ships.filter((s) => {
            if (activeClass !== 'ALL' && s.class !== activeClass) return false;
            if (search.trim()) {
                const q = search.toLowerCase();
                return (
                    s.name.toLowerCase().includes(q) ||
                    (s.country || '').toLowerCase().includes(q) ||
                    s.category.toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [ships, activeClass, search]);

    const openCreate = () => {
        setEditing(null);
        setForm({ name: '', class: activeClass !== 'ALL' ? activeClass : 'frigates', tier: 3, category: 'Market', country: '', aliases: '', description: '' });
        setModalOpen(true);
    };

    const openEdit = (s: Ship) => {
        setEditing(s);
        setForm({
            name: s.name,
            class: s.class,
            tier: s.tier,
            category: s.category,
            country: s.country || '',
            aliases: (s.aliases || []).join(', '),
            description: s.description || '',
        });
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            ...form,
            aliases: form.aliases
                .split(',')
                .map((a) => a.trim())
                .filter(Boolean),
        };
        if (editing) {
            router.put(`/ships/${editing.id}`, payload, { preserveScroll: true, onSuccess: () => setModalOpen(false) });
        } else {
            router.post('/ships', payload, { preserveScroll: true, onSuccess: () => setModalOpen(false) });
        }
    };

    const handleDelete = (id: string, name: string) => {
        if (!confirm(tr(`Hapus kapal "${name}"?`, `Delete ship "${name}"?`))) return;
        router.delete(`/ships/${id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title={tr('Master Kapal', 'Master Ships')}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Katalog Master Kapal', 'Master Ships Catalog')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr(
                                `${ships.length} kapal Modern Warships untuk pengenalan OCR scoreboard & rekor damage`,
                                `${ships.length} Modern Warships vessels used for OCR scoreboard recognition & records`
                            )}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={openCreate} className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium">
                            + {tr('Tambah Kapal', 'Add Ship')}
                        </button>
                    </div>
                </div>

                {/* Class Pills */}
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveClass('ALL')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            activeClass === 'ALL'
                                ? 'bg-brand-500 text-white'
                                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                    >
                        {tr('Semua', 'All')} ({ships.length})
                    </button>
                    {classes.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => setActiveClass(c.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                activeClass === c.id
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                            }`}
                        >
                            {c.icon} {c.name} ({c.count})
                        </button>
                    ))}
                </div>

                <DataTable
                    data={filtered}
                    rowKey={(s) => s.id}
                    defaultPerPage={10}
                    perPageOptions={[10, 25, 50, 100]}
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder={tr('Cari nama kapal, negara, kategori...', 'Search ship name, country, category...')}
                    searchableText={(s) => `${s.name} ${s.class} ${s.category} ${s.country || ''} ${(s.aliases || []).join(' ')}`}
                    emptyMessage={tr('Tidak ada kapal ditemukan.', 'No ships found.')}
                    columns={[
                        {
                            key: 'name',
                            header: tr('Nama Kapal', 'Ship Name'),
                            sortable: true,
                            render: (s) => <span className="font-semibold text-gray-900 dark:text-white">{s.name}</span>,
                        },
                        {
                            key: 'class',
                            header: tr('Kelas', 'Class'),
                            sortable: true,
                            render: (s) => <span className="capitalize text-gray-600 dark:text-gray-300">{s.class.replace(/-/g, ' ')}</span>,
                        },
                        {
                            key: 'tier',
                            header: 'Tier',
                            sortable: true,
                            sortValue: (s) => s.tier,
                            render: (s) => (
                                <span className="px-2 py-0.5 rounded bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-bold">
                                    T{s.tier}
                                </span>
                            ),
                        },
                        {
                            key: 'category',
                            header: tr('Kategori', 'Category'),
                            sortable: true,
                            render: (s) => <span className="text-xs text-gray-600 dark:text-gray-300">{s.category}</span>,
                        },
                        {
                            key: 'country',
                            header: tr('Negara', 'Country'),
                            sortable: true,
                            render: (s) => <span className="text-xs text-gray-500">{s.country || '-'}</span>,
                        },
                        {
                            key: 'actions',
                            header: tr('Aksi', 'Actions'),
                            align: 'right',
                            render: (s) => (
                                <div className="inline-flex items-center gap-3 justify-end">
                                    <button type="button" onClick={() => openEdit(s)} className="text-xs text-brand-500 hover:underline font-medium">Edit</button>
                                    <button type="button" onClick={() => handleDelete(s.id, s.name)} className="text-xs text-error-500 hover:underline font-medium">{tr('Hapus', 'Delete')}</button>
                                </div>
                            ),
                        },
                    ]}
                />
            </div>

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setModalOpen(false)}>
                    <form
                        onSubmit={handleSubmit}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                            {editing ? `${tr('Edit Kapal', 'Edit Ship')}: ${editing.name}` : tr('Tambah Master Kapal', 'Add Master Ship')}
                        </h3>
                        <input
                            type="text"
                            required
                            placeholder={tr('Nama Kapal (mis. IT FREMM-EVO)', 'Ship Name (e.g. IT FREMM-EVO)')}
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="grid grid-cols-3 gap-3">
                            <select
                                value={form.class}
                                onChange={(e) => setForm({ ...form, class: e.target.value })}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            >
                                {classes.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                            <select
                                value={form.tier}
                                onChange={(e) => setForm({ ...form, tier: Number(e.target.value) })}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            >
                                <option value={1}>Tier I</option>
                                <option value={2}>Tier II</option>
                                <option value={3}>Tier III</option>
                            </select>
                            <select
                                value={form.category}
                                onChange={(e) => setForm({ ...form, category: e.target.value })}
                                className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            >
                                <option value="Market">Market</option>
                                <option value="Shop">Shop</option>
                                <option value="Battle Pass">Battle Pass</option>
                                <option value="Gacha">Gacha</option>
                            </select>
                        </div>
                        <input
                            type="text"
                            placeholder={tr('Negara (mis. USA, Italy, Russia)', 'Country (e.g. USA, Italy, Russia)')}
                            value={form.country}
                            onChange={(e) => setForm({ ...form, country: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <input
                            type="text"
                            placeholder={tr('Alias OCR (pisahkan dengan koma)', 'OCR Aliases (comma separated)')}
                            value={form.aliases}
                            onChange={(e) => setForm({ ...form, aliases: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border text-sm">{tr('Batal', 'Cancel')}</button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">{tr('Simpan', 'Save')}</button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
