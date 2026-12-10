import React, { useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import { SubscriptionSummary } from '../../types';

interface PlanOption {
    id: string;
    code: string;
    name: string;
    badge_text?: string | null;
    price_monthly_usd: number;
    price_yearly_usd: number;
    price_monthly_idr: number;
    price_yearly_idr: number;
    trial_days: number;
    grace_days: number;
    max_bots: number;
    max_servers: number;
    max_users: number;
    max_clan_members: number;
    max_custom_commands: number;
    features: string[];
}

interface DepartemenItem {
    global_departemen_id: string;
    code: string;
    name: string;
    brand_name?: string | null;
    display_brand_name: string;
    slug: string;
    clan_tag?: string | null;
    logo_url?: string | null;
    favicon_url?: string | null;
    primary_color: string;
    description?: string | null;
    settings?: {
        timezone?: string;
        default_locale?: 'id' | 'en';
        support_contact?: string | null;
        footer_text?: string | null;
    };
    is_active: boolean;
    is_default: boolean;
    ships_count: number;
    roles_count: number;
    players_count: number;
    tickets_count: number;
    teams_count: number;
    seasons_count: number;
    guilds_count: number;
    bots_count: number;
    servers_count: number;
    users_count: number;
    subscription?: SubscriptionSummary | null;
    created_at?: string | null;
}

interface Props {
    departemens: DepartemenItem[];
    plans: PlanOption[];
    activeDepartemenId: string | null;
}

const COLOR_PRESETS = ['#435ebe', '#2563eb', '#4f46e5', '#7c3aed', '#059669', '#0891b2', '#d97706', '#dc2626'];
const TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC', 'America/New_York', 'Europe/London'];

export default function DepartemenIndex({ departemens, plans, activeDepartemenId }: Props) {
    const { tr, locale } = useLanguage();
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<DepartemenItem | null>(null);
    const [logoPreview, setLogoPreview] = useState<string>('');
    const [faviconPreview, setFaviconPreview] = useState<string>('');

    const [subModalDep, setSubModalDep] = useState<DepartemenItem | null>(null);

    const form = useForm<{
        code: string;
        name: string;
        brand_name: string;
        clan_tag: string;
        description: string;
        primary_color: string;
        logo: File | null;
        favicon: File | null;
        remove_logo: boolean;
        remove_favicon: boolean;
        timezone: string;
        default_locale: 'id' | 'en';
        support_contact: string;
        footer_text: string;
        plan_id: string;
        billing_cycle: 'trial' | 'monthly' | 'yearly' | 'lifetime';
        clone_master_data: boolean;
        is_active: boolean;
    }>({
        code: '',
        name: '',
        brand_name: '',
        clan_tag: '',
        description: '',
        primary_color: '#435ebe',
        logo: null,
        favicon: null,
        remove_logo: false,
        remove_favicon: false,
        timezone: 'Asia/Jakarta',
        default_locale: 'id',
        support_contact: '',
        footer_text: '',
        plan_id: plans[0]?.id || '',
        billing_cycle: 'trial',
        clone_master_data: true,
        is_active: true,
    });

    const subForm = useForm<{
        plan_id: string;
        billing_cycle: 'trial' | 'monthly' | 'yearly' | 'lifetime';
        status: 'trial' | 'active' | 'grace_period' | 'expired' | 'suspended';
        expires_at: string;
        grace_days: number;
        notes: string;
        custom_overrides: {
            max_bots: string;
            max_servers: string;
            max_users: string;
            max_clan_members: string;
            max_custom_commands: string;
        };
    }>({
        plan_id: plans[0]?.id || '',
        billing_cycle: 'monthly',
        status: 'active',
        expires_at: '',
        grace_days: 5,
        notes: '',
        custom_overrides: {
            max_bots: '',
            max_servers: '',
            max_users: '',
            max_clan_members: '',
            max_custom_commands: '',
        },
    });

    const openCreate = () => {
        setEditing(null);
        setLogoPreview('');
        setFaviconPreview('');
        form.setData({
            code: '',
            name: '',
            brand_name: '',
            clan_tag: '',
            description: '',
            primary_color: '#435ebe',
            logo: null,
            favicon: null,
            remove_logo: false,
            remove_favicon: false,
            timezone: 'Asia/Jakarta',
            default_locale: 'id',
            support_contact: '',
            footer_text: '',
            plan_id: plans[0]?.id || '',
            billing_cycle: 'trial',
            clone_master_data: true,
            is_active: true,
        });
        form.clearErrors();
        setShowModal(true);
    };

    const openEdit = (dep: DepartemenItem) => {
        setEditing(dep);
        setLogoPreview(dep.logo_url || '');
        setFaviconPreview(dep.favicon_url || '');
        form.setData({
            code: dep.code,
            name: dep.name,
            brand_name: dep.brand_name || dep.display_brand_name || '',
            clan_tag: dep.clan_tag || '',
            description: dep.description || '',
            primary_color: dep.primary_color || '#435ebe',
            logo: null,
            favicon: null,
            remove_logo: false,
            remove_favicon: false,
            timezone: dep.settings?.timezone || 'Asia/Jakarta',
            default_locale: dep.settings?.default_locale || 'id',
            support_contact: dep.settings?.support_contact || '',
            footer_text: dep.settings?.footer_text || '',
            plan_id: dep.subscription?.plan?.id || plans[0]?.id || '',
            billing_cycle: (dep.subscription?.billing_cycle as any) || 'trial',
            clone_master_data: false,
            is_active: dep.is_active,
        });
        form.clearErrors();
        setShowModal(true);
    };

    const openSubscriptionModal = (dep: DepartemenItem) => {
        setSubModalDep(dep);
        const sub = dep.subscription;
        const ov = sub?.custom_overrides || {};
        subForm.setData({
            plan_id: sub?.plan?.id || plans[0]?.id || '',
            billing_cycle: (sub?.billing_cycle as any) || 'monthly',
            status: (sub?.status as any) || 'active',
            expires_at: sub?.expires_at ? sub.expires_at.slice(0, 10) : '',
            grace_days: sub?.plan?.grace_days ?? 5,
            notes: sub?.notes || '',
            custom_overrides: {
                max_bots: ov.max_bots !== undefined ? String(ov.max_bots) : '',
                max_servers: ov.max_servers !== undefined ? String(ov.max_servers) : '',
                max_users: ov.max_users !== undefined ? String(ov.max_users) : '',
                max_clan_members: ov.max_clan_members !== undefined ? String(ov.max_clan_members) : '',
                max_custom_commands: ov.max_custom_commands !== undefined ? String(ov.max_custom_commands) : '',
            },
        });
        subForm.clearErrors();
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.post(`/departemen/${editing.global_departemen_id}`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        } else {
            form.post('/departemen', {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        }
    };

    const submitSubscription = (e: React.FormEvent) => {
        e.preventDefault();
        if (!subModalDep) return;
        subForm.post(`/departemen/${subModalDep.global_departemen_id}/subscription`, {
            preserveScroll: true,
            onSuccess: () => setSubModalDep(null),
        });
    };

    const handleSwitch = (id: string) => {
        router.post('/departemen/switch', { global_departemen_id: id }, { preserveScroll: true });
    };

    const handleDelete = (dep: DepartemenItem) => {
        if (
            !confirm(
                tr(
                    `Hapus client "${dep.name}" (${dep.code}) beserta seluruh data master-nya?`,
                    `Delete client "${dep.name}" (${dep.code}) and all its master data?`
                )
            )
        )
            return;
        router.delete(`/departemen/${dep.global_departemen_id}`, { preserveScroll: true });
    };

    const statusBadge = (status?: string) => {
        switch (status) {
            case 'active':
                return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
            case 'trial':
                return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
            case 'grace_period':
                return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300';
            case 'expired':
            case 'suspended':
                return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
            default:
                return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
        }
    };

    const fmtLimit = (used: number, limit?: number) => {
        if (limit === undefined || limit < 0) return `${used} / ∞`;
        return `${used} / ${limit}`;
    };

    return (
        <AppLayout title={tr('Client / Departemen', 'Clients / Departments')}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {tr('Client / Departemen & White-Label', 'Clients / Departments & White-Label')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {tr(
                                'Kelola tenant client, logo & branding sistem, konfigurasi dasar, serta paket subscription & masa tenggang tiap client.',
                                'Manage client tenants, white-label system logos & branding, base setup, and per-client subscription plans & grace periods.'
                            )}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/subscriptions"
                            className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-medium transition-colors"
                        >
                            💎 {tr('Paket & Payment Gateway', 'Plans & Payment Gateways')}
                        </Link>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-medium shadow-sm transition-colors"
                        >
                            <span>+</span> {tr('Tambah Client Baru', 'Add New Client')}
                        </button>
                    </div>
                </div>

                {/* Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {departemens.map((dep) => {
                        const isActiveContext = dep.global_departemen_id === activeDepartemenId;
                        const sub = dep.subscription;
                        const limits = sub?.limits;
                        return (
                            <div
                                key={dep.global_departemen_id}
                                className={`rounded-lg border p-5 bg-white dark:bg-gray-900 transition-all flex flex-col justify-between gap-4 ${
                                    isActiveContext
                                        ? 'border-[#435ebe] ring-2 ring-[#435ebe]/15'
                                        : 'border-gray-200 dark:border-gray-800'
                                }`}
                            >
                                <div className="space-y-4">
                                    {/* Top Row: Logo + Brand + Status */}
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            {dep.logo_url ? (
                                                <img
                                                    src={dep.logo_url}
                                                    alt={dep.name}
                                                    className="w-12 h-12 rounded-xl object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                                                />
                                            ) : (
                                                <div
                                                    className="w-12 h-12 rounded-xl text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs"
                                                    style={{ backgroundColor: dep.primary_color || '#435ebe' }}
                                                >
                                                    {dep.code.slice(0, 3)}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">
                                                        {dep.name}
                                                    </h3>
                                                    {dep.is_default && (
                                                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                                                            DEFAULT
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                                    {dep.display_brand_name} • <span className="font-mono">{dep.code}</span>
                                                    {dep.clan_tag ? ` • [${dep.clan_tag}]` : ''}
                                                </p>
                                            </div>
                                        </div>

                                        <span
                                            className="w-4 h-4 rounded-full border border-black/10 shrink-0 mt-1"
                                            style={{ backgroundColor: dep.primary_color }}
                                            title={`${tr('Warna Aksen', 'Accent Color')}: ${dep.primary_color}`}
                                        />
                                    </div>

                                    {/* Subscription Pill Strip */}
                                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                                💎 {sub?.plan?.name || tr('Tanpa Paket', 'No Plan')}
                                            </span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusBadge(
                                                    sub?.status
                                                )}`}
                                            >
                                                {sub?.status?.replace('_', ' ') || '—'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                                            <span>
                                                {sub?.is_lifetime
                                                    ? tr('Masa Aktif: Selamanya (Lifetime)', 'Validity: Lifetime')
                                                    : sub?.expires_at
                                                    ? `${tr('Berakhir', 'Expires')}: ${new Date(sub.expires_at).toLocaleDateString(
                                                          locale === 'en' ? 'en-US' : 'id-ID'
                                                      )}`
                                                    : '—'}
                                            </span>
                                            {sub?.is_grace_period && (
                                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                                    ⏳ {sub.grace_days_remaining}d grace
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Live Quota Usage Grid */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                                        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-2">
                                            <div className="text-xs font-bold text-gray-900 dark:text-white">
                                                {fmtLimit(dep.bots_count, limits?.max_bots)}
                                            </div>
                                            <div className="text-[10px] text-gray-500">Bots</div>
                                        </div>
                                        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-2">
                                            <div className="text-xs font-bold text-gray-900 dark:text-white">
                                                {fmtLimit(dep.servers_count, limits?.max_servers)}
                                            </div>
                                            <div className="text-[10px] text-gray-500">Servers</div>
                                        </div>
                                        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-2">
                                            <div className="text-xs font-bold text-gray-900 dark:text-white">
                                                {fmtLimit(dep.users_count, limits?.max_users)}
                                            </div>
                                            <div className="text-[10px] text-gray-500">{tr('Admin', 'Users')}</div>
                                        </div>
                                        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-2">
                                            <div className="text-xs font-bold text-gray-900 dark:text-white">
                                                {fmtLimit(dep.players_count, limits?.max_clan_members)}
                                            </div>
                                            <div className="text-[10px] text-gray-500">{tr('Member', 'Members')}</div>
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                    {!isActiveContext ? (
                                        <button
                                            type="button"
                                            onClick={() => handleSwitch(dep.global_departemen_id)}
                                            className="px-3 py-1.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold transition-colors"
                                        >
                                            {tr('Gunakan', 'Switch')}
                                        </button>
                                    ) : (
                                        <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                                            ✓ {tr('Aktif', 'Active')}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openEdit(dep)}
                                        className="flex-1 py-1.5 px-2.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200 transition-colors"
                                    >
                                        🎨 {tr('Branding & Setup', 'Branding & Setup')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => openSubscriptionModal(dep)}
                                        className="py-1.5 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-900/25 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#435ebe] dark:text-blue-300 text-xs font-semibold transition-colors"
                                    >
                                        💎 {tr('Paket', 'Plan')}
                                    </button>
                                    {!dep.is_default && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(dep)}
                                            className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-medium transition-colors"
                                            title={tr('Hapus Client', 'Delete Client')}
                                        >
                                            🗑️
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ═════════ CREATE / EDIT CLIENT + BRANDING & SETUP MODAL ═════════ */}
            {showModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
                    onClick={() => setShowModal(false)}
                >
                    <div
                        className="w-full max-w-2xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                    {editing
                                        ? `🎨 ${tr('Branding & Setup Client', 'Client Branding & Setup')}: ${editing.code}`
                                        : `🏢 ${tr('Tambah Client / Departemen Baru', 'Add New Client / Department')}`}
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    {tr(
                                        'Upload logo sistem, favicon, nama panel, warna aksen, serta pengaturan operasional client.',
                                        'Upload system logo, favicon, panel brand name, accent color, and operational defaults.'
                                    )}
                                </p>
                            </div>
                            <button type="button" onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                                ✕
                            </button>
                        </div>

                        <form onSubmit={submit} className="space-y-4 mt-4">
                            {/* Basic Identity */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {!editing && (
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Kode Client *', 'Client Code *')}
                                        </label>
                                        <input
                                            type="text"
                                            value={form.data.code}
                                            onChange={(e) => form.setData('code', e.target.value.toUpperCase())}
                                            placeholder="NOVA"
                                            required
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white uppercase font-mono"
                                        />
                                        {form.errors.code && <p className="text-xs text-red-500 mt-1">{form.errors.code}</p>}
                                    </div>
                                )}
                                <div className={editing ? 'sm:col-span-2' : ''}>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Client *', 'Client Name *')}
                                    </label>
                                    <input
                                        type="text"
                                        value={form.data.name}
                                        onChange={(e) => form.setData('name', e.target.value)}
                                        placeholder="NOVA Clan"
                                        required
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Tag Clan Default', 'Default Clan Tag')}
                                    </label>
                                    <input
                                        type="text"
                                        value={form.data.clan_tag}
                                        onChange={(e) => form.setData('clan_tag', e.target.value)}
                                        placeholder="NOVA"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {/* White-Label Branding Section */}
                            <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-4">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    🎨 {tr('White-Label Branding Sistem', 'White-Label System Branding')}
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Nama Sistem / Panel', 'System / Panel Brand Name')}
                                        </label>
                                        <input
                                            type="text"
                                            value={form.data.brand_name}
                                            onChange={(e) => form.setData('brand_name', e.target.value)}
                                            placeholder="ARIES Command"
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Warna Aksen Utama', 'Primary Accent Color')}
                                        </label>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <input
                                                type="color"
                                                value={form.data.primary_color}
                                                onChange={(e) => form.setData('primary_color', e.target.value)}
                                                className="w-9 h-9 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5 cursor-pointer"
                                            />
                                            {COLOR_PRESETS.map((c) => (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => form.setData('primary_color', c)}
                                                    className={`w-6 h-6 rounded-full border-2 ${
                                                        form.data.primary_color === c
                                                            ? 'border-gray-900 dark:border-white scale-110'
                                                            : 'border-transparent'
                                                    }`}
                                                    style={{ backgroundColor: c }}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Logo Upload */}
                                    <div className="space-y-2">
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                            {tr('Upload Logo Sistem (Sidebar & Login)', 'Upload System Logo (Sidebar & Login)')}
                                        </label>
                                        <div className="flex items-center gap-3">
                                            {logoPreview ? (
                                                <img
                                                    src={logoPreview}
                                                    alt="Logo preview"
                                                    className="w-12 h-12 rounded-lg object-cover border border-gray-300 dark:border-gray-600 shrink-0"
                                                />
                                            ) : (
                                                <div
                                                    className="w-12 h-12 rounded-lg text-white font-bold flex items-center justify-center text-xs shrink-0"
                                                    style={{ backgroundColor: form.data.primary_color }}
                                                >
                                                    LOGO
                                                </div>
                                            )}
                                            <div className="flex-1 min-w-0">
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0] || null;
                                                        form.setData((prev) => ({ ...prev, logo: f, remove_logo: false }));
                                                        if (f) setLogoPreview(URL.createObjectURL(f));
                                                    }}
                                                    className="w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#435ebe]/15 file:text-[#435ebe]"
                                                />
                                                {logoPreview && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setLogoPreview('');
                                                            form.setData((prev) => ({ ...prev, logo: null, remove_logo: true }));
                                                        }}
                                                        className="text-[11px] text-red-500 hover:underline mt-1"
                                                    >
                                                        {tr('Hapus logo', 'Remove logo')}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Favicon Upload */}
                                    <div className="space-y-2">
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                            {tr('Upload Favicon Tab Browser', 'Upload Browser Tab Favicon')}
                                        </label>
                                        <div className="flex items-center gap-3">
                                            {faviconPreview ? (
                                                <img
                                                    src={faviconPreview}
                                                    alt="Favicon preview"
                                                    className="w-10 h-10 rounded-lg object-cover border border-gray-300 dark:border-gray-600 shrink-0"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-500 flex items-center justify-center text-xs shrink-0">
                                                    ICO
                                                </div>
                                            )}
                                            <div className="flex-1 min-w-0">
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0] || null;
                                                        form.setData((prev) => ({ ...prev, favicon: f, remove_favicon: false }));
                                                        if (f) setFaviconPreview(URL.createObjectURL(f));
                                                    }}
                                                    className="w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#435ebe]/15 file:text-[#435ebe]"
                                                />
                                                {faviconPreview && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setFaviconPreview('');
                                                            form.setData((prev) => ({ ...prev, favicon: null, remove_favicon: true }));
                                                        }}
                                                        className="text-[11px] text-red-500 hover:underline mt-1"
                                                    >
                                                        {tr('Hapus favicon', 'Remove favicon')}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* System Setup Section */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Zona Waktu (Timezone)', 'Timezone')}
                                    </label>
                                    <select
                                        value={form.data.timezone}
                                        onChange={(e) => form.setData('timezone', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        {TIMEZONES.map((tz) => (
                                            <option key={tz} value={tz}>
                                                {tz}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Bahasa Default', 'Default Language')}
                                    </label>
                                    <select
                                        value={form.data.default_locale}
                                        onChange={(e) => form.setData('default_locale', e.target.value as 'id' | 'en')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="id">🇮🇩 Bahasa Indonesia</option>
                                        <option value="en">🇬🇧 English</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Kontak Support / Discord Invite', 'Support Contact / Discord Invite')}
                                    </label>
                                    <input
                                        type="text"
                                        value={form.data.support_contact}
                                        onChange={(e) => form.setData('support_contact', e.target.value)}
                                        placeholder="discord.gg/... / support@clan.com"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Teks Footer Login / Panel', 'Footer Text')}
                                    </label>
                                    <input
                                        type="text"
                                        value={form.data.footer_text}
                                        onChange={(e) => form.setData('footer_text', e.target.value)}
                                        placeholder="© 2026 NOVA Clan Command"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {/* Initial Subscription Plan (Create only) */}
                            {!editing && plans.length > 0 && (
                                <div className="p-4 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-blue-900 dark:text-blue-200 mb-1">
                                            💎 {tr('Paket Subscription Awal', 'Initial Subscription Plan')}
                                        </label>
                                        <select
                                            value={form.data.plan_id}
                                            onChange={(e) => form.setData('plan_id', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
                                        >
                                            {plans.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name} (${p.price_monthly_usd}/mo)
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-blue-900 dark:text-blue-200 mb-1">
                                            {tr('Siklus Awal', 'Initial Cycle')}
                                        </label>
                                        <select
                                            value={form.data.billing_cycle}
                                            onChange={(e) => form.setData('billing_cycle', e.target.value as any)}
                                            className="w-full px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
                                        >
                                            <option value="trial">{tr('Trial (Uji Coba)', 'Trial')}</option>
                                            <option value="monthly">{tr('Bulanan (Aktif 1 Bulan)', 'Monthly (1 Month)')}</option>
                                            <option value="yearly">{tr('Tahunan (Aktif 1 Tahun)', 'Yearly (1 Year)')}</option>
                                            <option value="lifetime">{tr('Lifetime (Selamanya)', 'Lifetime')}</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Deskripsi', 'Description')}
                                </label>
                                <textarea
                                    rows={2}
                                    value={form.data.description}
                                    onChange={(e) => form.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {!editing ? (
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.data.clone_master_data}
                                        onChange={(e) => form.setData('clone_master_data', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    {tr(
                                        'Salin master data awal (Ships, RBAC Roles, Permissions & Ranks) dari client default',
                                        'Clone starter master data (Ships, RBAC Roles, Permissions & Ranks) from default client'
                                    )}
                                </label>
                            ) : (
                                !editing.is_default && (
                                    <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={form.data.is_active}
                                            onChange={(e) => form.setData('is_active', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        {tr('Client Aktif', 'Client Active')}
                                    </label>
                                )
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="px-5 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {form.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan Setup & Branding', 'Save Setup & Branding')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ═════════ ASSIGN / MANAGE CLIENT SUBSCRIPTION MODAL ═════════ */}
            {subModalDep && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
                    onClick={() => setSubModalDep(null)}
                >
                    <div
                        className="w-full max-w-xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                    💎 {tr('Kelola Subscription Client', 'Manage Client Subscription')}: {subModalDep.name}
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {tr(
                                        'Assign paket, atur masa aktif, masa tenggang (grace period), atau override kuota khusus VIP.',
                                        'Assign plan, adjust validity, grace period, or override VIP custom quotas.'
                                    )}
                                </p>
                            </div>
                            <button type="button" onClick={() => setSubModalDep(null)} className="text-gray-400">
                                ✕
                            </button>
                        </div>

                        <form onSubmit={submitSubscription} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Paket Subscription *', 'Subscription Plan *')}
                                    </label>
                                    <select
                                        value={subForm.data.plan_id}
                                        onChange={(e) => subForm.setData('plan_id', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        {plans.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name} (${p.price_monthly_usd}/mo)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Siklus Billing *', 'Billing Cycle *')}
                                    </label>
                                    <select
                                        value={subForm.data.billing_cycle}
                                        onChange={(e) => subForm.setData('billing_cycle', e.target.value as any)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="trial">Trial</option>
                                        <option value="monthly">{tr('Bulanan', 'Monthly')}</option>
                                        <option value="yearly">{tr('Tahunan', 'Yearly')}</option>
                                        <option value="lifetime">Lifetime</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Status Langganan *', 'Subscription Status *')}
                                    </label>
                                    <select
                                        value={subForm.data.status}
                                        onChange={(e) => subForm.setData('status', e.target.value as any)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="active">{tr('Aktif (Active)', 'Active')}</option>
                                        <option value="trial">Trial</option>
                                        <option value="grace_period">{tr('Masa Tenggang (Grace Period)', 'Grace Period')}</option>
                                        <option value="expired">{tr('Kedaluwarsa (Expired)', 'Expired')}</option>
                                        <option value="suspended">{tr('Ditangguhkan (Suspended)', 'Suspended')}</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Masa Tenggang (Hari)', 'Grace Period (Days)')}
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={60}
                                        value={subForm.data.grace_days}
                                        onChange={(e) => subForm.setData('grace_days', Number(e.target.value))}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {subForm.data.billing_cycle !== 'lifetime' && (
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Tanggal Berakhir (Opsional — kosongkan untuk otomatis hitung)', 'Expiry Date (Optional — leave blank to auto-calculate)')}
                                    </label>
                                    <input
                                        type="date"
                                        value={subForm.data.expires_at}
                                        onChange={(e) => subForm.setData('expires_at', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            )}

                            {/* Custom Quota Overrides */}
                            <div className="p-3.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-2.5">
                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                    ⚡ {tr('Override Kuota Khusus (Opsional, -1 = Unlimited, kosong = ikut paket)', 'Custom Quota Overrides (Optional, -1 = Unlimited, blank = plan default)')}
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                    {(
                                        [
                                            ['max_bots', 'Bots'],
                                            ['max_servers', 'Servers'],
                                            ['max_users', 'Users'],
                                            ['max_clan_members', 'Members'],
                                            ['max_custom_commands', 'Cmds'],
                                        ] as const
                                    ).map(([key, label]) => (
                                        <div key={key}>
                                            <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">{label}</label>
                                            <input
                                                type="number"
                                                min={-1}
                                                placeholder="Auto"
                                                value={subForm.data.custom_overrides[key]}
                                                onChange={(e) =>
                                                    subForm.setData('custom_overrides', {
                                                        ...subForm.data.custom_overrides,
                                                        [key]: e.target.value,
                                                    })
                                                }
                                                className="w-full px-2 py-1.5 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Catatan Internal', 'Internal Notes')}
                                </label>
                                <input
                                    type="text"
                                    value={subForm.data.notes}
                                    onChange={(e) => subForm.setData('notes', e.target.value)}
                                    placeholder={tr('Contoh: Promo partner / perpanjangan manual...', 'e.g. Partner promo / manual renewal...')}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setSubModalDep(null)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={subForm.processing}
                                    className="px-5 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {subForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan Subscription', 'Save Subscription')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
