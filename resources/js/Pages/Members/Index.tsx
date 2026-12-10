import React, { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';

interface DiscordRoleBadge {
    id: string;
    name: string;
    color: string;
}

interface ClanMember {
    player_id: string;
    discord_user_id: string | null;
    player_name: string;
    player_level: number;
    clan_tag: string;
    region: string;
    timezone: string;
    status: string;
    notes: string | null;
    verified_at?: string | null;
    verified_by?: string | null;
    discord?: {
        username: string;
        display_name: string;
        avatar: string | null;
        roles: DiscordRoleBadge[];
    } | null;
    teams: { team_id: string; team_name: string; team_tier?: string | null; role?: string | null }[];
    clan_points: number;
    clan_rank: string;
}

interface DiscordOption {
    user_id: string;
    username: string;
    display_name: string;
    avatar: string | null;
}

interface Props {
    members: ClanMember[];
    discordUsers: DiscordOption[];
    defaultClanTag: string;
}

export default function ClanMembersIndex({ members, discordUsers, defaultClanTag }: Props) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<ClanMember | null>(null);
    const [form, setForm] = useState({
        player_id: '',
        discord_user_id: '',
        player_name: '',
        player_level: 25,
        clan_tag: defaultClanTag || 'ARIES',
        region: 'ASIA',
        timezone: 'UTC+7',
        status: 'ACTIVE',
        notes: '',
    });

    const discordSelectOptions = useMemo<CustomSelectOption<string>[]>(
        () => [
            { value: '', label: tr('Tidak terhubung ke Discord', 'Not linked to Discord'), icon: '—' },
            ...discordUsers.map((du) => ({
                value: du.user_id,
                label: du.display_name || du.username,
                subtitle: `@${du.username} • ${du.user_id}`,
                icon: '💬',
            })),
        ],
        [discordUsers, locale]
    );

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return members.filter((m) => {
            if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
            if (!q) return true;
            return (
                m.player_name.toLowerCase().includes(q) ||
                m.player_id.toLowerCase().includes(q) ||
                (m.discord?.username || '').toLowerCase().includes(q) ||
                (m.discord?.display_name || '').toLowerCase().includes(q) ||
                m.teams.some((t) => t.team_name.toLowerCase().includes(q))
            );
        });
    }, [members, search, statusFilter]);

    const activeCount = members.filter((m) => m.status === 'ACTIVE').length;
    const linkedDiscordCount = members.filter((m) => !!m.discord_user_id).length;

    const openCreate = () => {
        setEditing(null);
        setForm({
            player_id: '',
            discord_user_id: '',
            player_name: '',
            player_level: 25,
            clan_tag: defaultClanTag || 'ARIES',
            region: 'ASIA',
            timezone: 'UTC+7',
            status: 'ACTIVE',
            notes: '',
        });
        setModalOpen(true);
    };

    const openEdit = (m: ClanMember) => {
        setEditing(m);
        setForm({
            player_id: m.player_id,
            discord_user_id: m.discord_user_id || '',
            player_name: m.player_name,
            player_level: m.player_level || 1,
            clan_tag: m.clan_tag || defaultClanTag || 'ARIES',
            region: m.region || 'GLOBAL',
            timezone: m.timezone || 'UTC',
            status: m.status || 'ACTIVE',
            notes: m.notes || '',
        });
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            router.put(`/members/${editing.player_id}`, form, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/members', form, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleDelete = (playerId: string, name: string) => {
        if (!confirm(tr(`Hapus clan member "${name}"?`, `Delete clan member "${name}"?`))) return;
        router.delete(`/members/${playerId}`, { preserveScroll: true });
    };

    const statusBadgeClass = (status: string) => {
        switch (status) {
            case 'ACTIVE':
                return 'bg-success-500/15 text-success-600 dark:text-success-400';
            case 'TRIAL':
                return 'bg-amber-500/15 text-amber-700 dark:text-amber-400';
            case 'INACTIVE':
                return 'bg-gray-500/15 text-gray-600 dark:text-gray-400';
            default:
                return 'bg-error-500/15 text-error-600 dark:text-error-400';
        }
    };

    return (
        <AppLayout title={tr('Member Clan', 'Clan Members')}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tr('Member Clan', 'Clan Members')}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {tr(
                                'Daftar anggota resmi clan beserta profil in-game, tautan Discord, squad/tim, dan poin clan.',
                                'Official clan roster with in-game profiles, linked Discord accounts, war squads, and clan points.'
                            )}
                        </p>
                    </div>
                    <button
                        onClick={openCreate}
                        className="px-4 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        + {tr('Tambah Member Clan', 'Add Clan Member')}
                    </button>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Total Member Clan', 'Total Clan Members')}</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{members.length}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{activeCount} {tr('member aktif', 'active members')}</p>
                    </div>
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Terhubung Discord', 'Linked to Discord')}</p>
                        <p className="text-2xl font-bold text-brand-500 mt-1">{linkedDiscordCount}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{tr('Sinkron dengan akun server', 'Synced with server accounts')}</p>
                    </div>
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{tr('Tergabung Squad', 'In War Squads')}</p>
                        <p className="text-2xl font-bold text-success-600 dark:text-success-400 mt-1">
                            {members.filter((m) => m.teams.length > 0).length}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{tr('Aktif di roster Clan War', 'Active in Clan War roster')}</p>
                    </div>
                </div>

                {/* Status Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                    {['ALL', 'ACTIVE', 'TRIAL', 'INACTIVE', 'KICKED'].map((st) => (
                        <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                statusFilter === st
                                    ? 'bg-brand-500 text-white'
                                    : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                            }`}
                        >
                            {st === 'ALL' ? tr('SEMUA', 'ALL') : st}
                        </button>
                    ))}
                </div>

                {/* Table */}
                <DataTable
                    data={filtered}
                    rowKey={(m) => m.player_id}
                    defaultPerPage={10}
                    perPageOptions={[10, 25, 50, 100]}
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder={tr('Cari IGN, Player ID, Discord, atau Squad...', 'Search IGN, Player ID, Discord, or Squad...')}
                    searchableText={(m) =>
                        `${m.player_name} ${m.player_id} ${m.clan_tag} ${m.discord?.username || ''} ${m.teams.map((t) => t.team_name).join(' ')}`
                    }
                    emptyMessage={tr('Belum ada member clan ditemukan.', 'No clan members found.')}
                    columns={[
                        {
                            key: 'player_name',
                            header: tr('Member Clan (IGN)', 'Clan Member (IGN)'),
                            sortable: true,
                            sortValue: (m) => m.player_name.toLowerCase(),
                            render: (m) => (
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-600 dark:text-brand-400 text-[10px] font-bold">
                                            [{m.clan_tag || defaultClanTag}]
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {m.player_name}
                                        </span>
                                        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                                            Lv.{m.player_level}
                                        </span>
                                    </div>
                                    <p className="text-xs font-mono text-gray-400 mt-0.5">
                                        ID: {m.player_id} • {m.region || 'GLOBAL'} ({m.timezone || 'UTC'})
                                    </p>
                                </div>
                            ),
                        },
                        {
                            key: 'discord',
                            header: tr('Akun Discord', 'Discord Account'),
                            render: (m) =>
                                m.discord ? (
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            {m.discord.avatar ? (
                                                <img
                                                    src={m.discord.avatar}
                                                    alt={m.discord.username}
                                                    loading="lazy"
                                                    className="w-6 h-6 rounded-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-6 h-6 rounded-full bg-indigo-500/15 text-indigo-600 text-[10px] font-bold flex items-center justify-center">
                                                    {(m.discord.username || '?')[0].toUpperCase()}
                                                </div>
                                            )}
                                            <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                                @{m.discord.username}
                                            </span>
                                        </div>
                                        {m.discord.roles.length > 0 && (
                                            <div className="flex flex-wrap gap-1">
                                                {m.discord.roles.slice(0, 3).map((r) => (
                                                    <span
                                                        key={r.id}
                                                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-white"
                                                        style={{ backgroundColor: r.color || '#4F46E5' }}
                                                    >
                                                        {r.name}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <span className="text-xs text-gray-400">{tr('Belum terhubung', 'Not linked')}</span>
                                ),
                        },
                        {
                            key: 'teams',
                            header: tr('Squad / Tim', 'Squad / Team'),
                            render: (m) =>
                                m.teams.length > 0 ? (
                                    <div className="flex flex-wrap gap-1">
                                        {m.teams.map((t) => (
                                            <span
                                                key={t.team_id}
                                                className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200"
                                            >
                                                {t.team_name}
                                                {t.role ? ` (${t.role})` : ''}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <span className="text-xs text-gray-400">—</span>
                                ),
                        },
                        {
                            key: 'clan_points',
                            header: tr('Rank & Poin', 'Rank & Points'),
                            sortable: true,
                            sortValue: (m) => m.clan_points,
                            render: (m) => (
                                <div>
                                    <p className="text-xs font-semibold text-gray-900 dark:text-white">
                                        {m.clan_points.toLocaleString(fmtLocale)} pts
                                    </p>
                                    <p className="text-[11px] text-gray-400">{m.clan_rank}</p>
                                </div>
                            ),
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            sortable: true,
                            render: (m) => (
                                <span
                                    className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold ${statusBadgeClass(
                                        m.status
                                    )}`}
                                >
                                    {m.status}
                                </span>
                            ),
                        },
                        {
                            key: 'actions',
                            header: tr('Aksi', 'Actions'),
                            align: 'right',
                            render: (m) => (
                                <div className="inline-flex items-center gap-2 justify-end">
                                    <button
                                        type="button"
                                        onClick={() => openEdit(m)}
                                        className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(m.player_id, m.player_name)}
                                        className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                    >
                                        {tr('Hapus', 'Delete')}
                                    </button>
                                </div>
                            ),
                        },
                    ]}
                />
            </div>

            {/* Create / Edit Clan Member Modal */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            {editing ? `${tr('Edit Member Clan', 'Edit Clan Member')}: ${editing.player_name}` : tr('Tambah Member Clan', 'Add Clan Member')}
                        </h2>
                        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Player ID (In-Game) *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={!!editing}
                                        placeholder="MW123456"
                                        value={form.player_id}
                                        onChange={(e) => setForm({ ...form, player_id: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white disabled:opacity-60"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        In-Game Name (IGN) *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="AdmiralAries"
                                        value={form.player_name}
                                        onChange={(e) => setForm({ ...form, player_name: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {!editing && (
                                <CustomSelect
                                    label={tr('Tautkan Akun Discord (Opsional)', 'Link Discord Account (Optional)')}
                                    options={discordSelectOptions}
                                    value={form.discord_user_id}
                                    onChange={(val: string) => setForm({ ...form, discord_user_id: val })}
                                    placeholder={tr('Pilih Member Discord...', 'Select Discord Member...')}
                                    searchable
                                    size="md"
                                />
                            )}

                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Level
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={form.player_level}
                                        onChange={(e) => setForm({ ...form, player_level: Number(e.target.value) })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Clan Tag
                                    </label>
                                    <input
                                        type="text"
                                        value={form.clan_tag}
                                        onChange={(e) => setForm({ ...form, clan_tag: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Status
                                    </label>
                                    <select
                                        value={form.status}
                                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="ACTIVE">ACTIVE</option>
                                        <option value="TRIAL">TRIAL</option>
                                        <option value="INACTIVE">INACTIVE</option>
                                        <option value="KICKED">KICKED</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Region
                                    </label>
                                    <input
                                        type="text"
                                        value={form.region}
                                        onChange={(e) => setForm({ ...form, region: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                        Timezone
                                    </label>
                                    <input
                                        type="text"
                                        value={form.timezone}
                                        onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                    {tr('Catatan', 'Notes')}
                                </label>
                                <textarea
                                    rows={2}
                                    value={form.notes}
                                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold"
                                >
                                    {editing ? tr('Simpan Perubahan', 'Save Changes') : tr('Simpan Member', 'Save Member')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
