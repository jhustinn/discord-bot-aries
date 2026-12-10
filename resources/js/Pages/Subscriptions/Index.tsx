import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';

interface PlanItem {
    id: string;
    code: string;
    name: string;
    description?: string | null;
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
    allowed_menus: string[];
    features: string[];
    lemonsqueezy_variant_monthly?: string | null;
    lemonsqueezy_variant_yearly?: string | null;
    is_active: boolean;
    is_default: boolean;
    sort_order: number;
    subscribers_count: number;
}

interface PaymentSettings {
    default_gateway: 'lemonsqueezy' | 'midtrans' | 'sandbox' | 'manual';
    lemonsqueezy_enabled: boolean;
    lemonsqueezy_test_mode: boolean;
    lemonsqueezy_store_id: string;
    has_lemonsqueezy_api_key: boolean;
    lemonsqueezy_api_key_preview?: string | null;
    has_lemonsqueezy_webhook_secret: boolean;
    lemonsqueezy_webhook_secret_preview?: string | null;
    midtrans_enabled: boolean;
    midtrans_is_production: boolean;
    midtrans_merchant_id: string;
    midtrans_client_key: string;
    has_midtrans_server_key: boolean;
    midtrans_server_key_preview?: string | null;
    sandbox_enabled: boolean;
    manual_enabled: boolean;
    manual_instructions: string;
    default_grace_days: number;
    webhook_urls: {
        lemonsqueezy: string;
        midtrans: string;
    };
}

interface InvoiceRow {
    id: string;
    invoice_number: string;
    departemen_name: string;
    departemen_code: string;
    plan_name: string;
    billing_cycle: string;
    gateway: string;
    currency: string;
    amount: number;
    status: string;
    checkout_url?: string | null;
    paid_at?: string | null;
    created_at?: string | null;
}

interface Props {
    plans: PlanItem[];
    paymentSettings: PaymentSettings;
    invoices: InvoiceRow[];
    featureCatalog: Record<string, { label_id: string; label_en: string; desc_id: string; desc_en: string }>;
    menuCatalog: Record<string, { label: string; group: string }>;
}

export default function SubscriptionsIndex({
    plans,
    paymentSettings,
    invoices,
    featureCatalog,
    menuCatalog,
}: Props) {
    const { tr, locale } = useLanguage();
    const [activeTab, setActiveTab] = useState<'plans' | 'gateways' | 'invoices'>('plans');
    const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
    const [planModal, setPlanModal] = useState(false);
    const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);

    const planForm = useForm({
        code: '',
        name: '',
        description: '',
        badge_text: '',
        price_monthly_usd: 15,
        price_yearly_usd: 149,
        price_monthly_idr: 199000,
        price_yearly_idr: 1990000,
        trial_days: 14,
        grace_days: 5,
        max_bots: 3,
        max_servers: 5,
        max_users: 15,
        max_clan_members: 300,
        max_custom_commands: 30,
        allowed_menus: Object.keys(menuCatalog),
        features: [] as string[],
        lemonsqueezy_variant_monthly: '',
        lemonsqueezy_variant_yearly: '',
        is_active: true,
        is_default: false,
        sort_order: plans.length + 1,
    });

    const payForm = useForm({
        default_gateway: paymentSettings.default_gateway,
        lemonsqueezy_enabled: paymentSettings.lemonsqueezy_enabled,
        lemonsqueezy_test_mode: paymentSettings.lemonsqueezy_test_mode,
        lemonsqueezy_store_id: paymentSettings.lemonsqueezy_store_id,
        lemonsqueezy_api_key: '',
        lemonsqueezy_webhook_secret: '',
        midtrans_enabled: paymentSettings.midtrans_enabled,
        midtrans_is_production: paymentSettings.midtrans_is_production,
        midtrans_merchant_id: paymentSettings.midtrans_merchant_id,
        midtrans_client_key: paymentSettings.midtrans_client_key,
        midtrans_server_key: '',
        sandbox_enabled: paymentSettings.sandbox_enabled,
        manual_enabled: paymentSettings.manual_enabled,
        manual_instructions: paymentSettings.manual_instructions,
        default_grace_days: paymentSettings.default_grace_days,
    });

    const copyText = (key: string, value: string) => {
        navigator.clipboard.writeText(value);
        setCopiedUrl(key);
        setTimeout(() => setCopiedUrl(null), 1800);
    };

    const openCreatePlan = () => {
        setEditingPlan(null);
        planForm.setData({
            code: '',
            name: '',
            description: '',
            badge_text: '',
            price_monthly_usd: 15,
            price_yearly_usd: 149,
            price_monthly_idr: 199000,
            price_yearly_idr: 1990000,
            trial_days: 14,
            grace_days: 5,
            max_bots: 2,
            max_servers: 3,
            max_users: 10,
            max_clan_members: 200,
            max_custom_commands: 20,
            allowed_menus: Object.keys(menuCatalog),
            features: ['custom_branding', 'channel_moderation'],
            lemonsqueezy_variant_monthly: '',
            lemonsqueezy_variant_yearly: '',
            is_active: true,
            is_default: false,
            sort_order: plans.length + 1,
        });
        planForm.clearErrors();
        setPlanModal(true);
    };

    const openEditPlan = (p: PlanItem) => {
        setEditingPlan(p);
        planForm.setData({
            code: p.code,
            name: p.name,
            description: p.description || '',
            badge_text: p.badge_text || '',
            price_monthly_usd: p.price_monthly_usd,
            price_yearly_usd: p.price_yearly_usd,
            price_monthly_idr: p.price_monthly_idr,
            price_yearly_idr: p.price_yearly_idr,
            trial_days: p.trial_days,
            grace_days: p.grace_days,
            max_bots: p.max_bots,
            max_servers: p.max_servers,
            max_users: p.max_users,
            max_clan_members: p.max_clan_members,
            max_custom_commands: p.max_custom_commands,
            allowed_menus: p.allowed_menus || Object.keys(menuCatalog),
            features: p.features || [],
            lemonsqueezy_variant_monthly: p.lemonsqueezy_variant_monthly || '',
            lemonsqueezy_variant_yearly: p.lemonsqueezy_variant_yearly || '',
            is_active: p.is_active,
            is_default: p.is_default,
            sort_order: p.sort_order,
        });
        planForm.clearErrors();
        setPlanModal(true);
    };

    const submitPlan = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingPlan) {
            planForm.put(`/subscriptions/plans/${editingPlan.id}`, {
                preserveScroll: true,
                onSuccess: () => setPlanModal(false),
            });
        } else {
            planForm.post('/subscriptions/plans', {
                preserveScroll: true,
                onSuccess: () => setPlanModal(false),
            });
        }
    };

    const deletePlan = (p: PlanItem) => {
        if (!confirm(tr(`Hapus paket "${p.name}"?`, `Delete plan "${p.name}"?`))) return;
        router.delete(`/subscriptions/plans/${p.id}`, { preserveScroll: true });
    };

    const toggleArrayItem = (field: 'features' | 'allowed_menus', item: string) => {
        const cur = planForm.data[field];
        const next = cur.includes(item) ? cur.filter((x) => x !== item) : [...cur, item];
        planForm.setData(field, next);
    };

    const submitPaymentSettings = (e: React.FormEvent) => {
        e.preventDefault();
        payForm.post('/subscriptions/payment-settings', {
            preserveScroll: true,
            onSuccess: () => {
                payForm.setData((prev) => ({
                    ...prev,
                    lemonsqueezy_api_key: '',
                    lemonsqueezy_webhook_secret: '',
                    midtrans_server_key: '',
                }));
            },
        });
    };

    const approveInvoice = (inv: InvoiceRow) => {
        if (
            !confirm(
                tr(
                    `Setujui pembayaran invoice ${inv.invoice_number} dan aktifkan paket ${inv.plan_name} untuk ${inv.departemen_name}?`,
                    `Approve invoice ${inv.invoice_number} and activate ${inv.plan_name} for ${inv.departemen_name}?`
                )
            )
        )
            return;
        router.post(`/subscriptions/invoices/${inv.id}/approve`, {}, { preserveScroll: true });
    };

    const cancelInvoice = (inv: InvoiceRow) => {
        if (!confirm(tr(`Batalkan invoice ${inv.invoice_number}?`, `Cancel invoice ${inv.invoice_number}?`))) return;
        router.post(`/subscriptions/invoices/${inv.id}/cancel`, {}, { preserveScroll: true });
    };

    const fmtMoney = (amount: number, currency: string) => {
        if (currency === 'IDR') {
            return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
        }
        return `$${Number(amount || 0).toFixed(2)}`;
    };

    const fmtLimit = (v: number) => (v < 0 ? '∞ Unlimited' : String(v));

    return (
        <AppLayout title={tr('Paket & Payment Gateway', 'Plans & Payment Gateways')}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            💎 {tr('Paket Subscription & Payment Gateway', 'Subscription Plans & Payment Gateways')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {tr(
                                'Atur tier paket SaaS, kuota & hak fitur per paket, konfigurasi Lemon Squeezy (Global) / Midtrans (Lokal), dan kelola semua invoice client.',
                                'Configure SaaS tiers, per-plan quotas & feature flags, Lemon Squeezy (Global) / Midtrans (Local) payment gateways, and manage all client invoices.'
                            )}
                        </p>
                    </div>
                    {activeTab === 'plans' && (
                        <button
                            type="button"
                            onClick={openCreatePlan}
                            className="px-4 py-2.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-semibold shadow-sm"
                        >
                            + {tr('Buat Paket Baru', 'Create New Plan')}
                        </button>
                    )}
                </div>

                {/* Segmented Tabs */}
                <div className="inline-flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                    {[
                        { key: 'plans', label: `📦 ${tr('Paket Subscription', 'Subscription Plans')} (${plans.length})` },
                        { key: 'gateways', label: `💳 ${tr('Payment Gateways & Webhook', 'Payment Gateways & Webhooks')}` },
                        { key: 'invoices', label: `🧾 ${tr('Semua Invoice Client', 'All Client Invoices')} (${invoices.length})` },
                    ].map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveTab(tab.key as any)}
                            className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                                activeTab === tab.key
                                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* ═════════ TAB 1: PLANS GRID ═════════ */}
                {activeTab === 'plans' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {plans.map((p) => (
                            <div
                                key={p.id}
                                className={`rounded-lg border p-5 bg-white dark:bg-gray-900 flex flex-col justify-between gap-4 ${
                                    p.badge_text === 'Popular'
                                        ? 'border-[#435ebe] ring-2 ring-[#435ebe]/15'
                                        : 'border-gray-200 dark:border-gray-800'
                                }`}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="text-lg font-bold text-gray-900 dark:text-white">{p.name}</h3>
                                                {p.badge_text && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300">
                                                        {p.badge_text}
                                                    </span>
                                                )}
                                                {p.is_default && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-500">
                                                        DEFAULT
                                                    </span>
                                                )}
                                            </div>
                                            <p className="font-mono text-xs text-gray-400 mt-0.5">{p.code}</p>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                                            {p.subscribers_count} {tr('client', 'clients')}
                                        </span>
                                    </div>

                                    <p className="text-xs text-gray-500 dark:text-gray-400">{p.description}</p>

                                    {/* Pricing */}
                                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 space-y-1">
                                        <div className="flex items-baseline justify-between">
                                            <span className="text-xl font-bold text-gray-900 dark:text-white">
                                                ${p.price_monthly_usd}
                                                <span className="text-xs font-normal text-gray-500">/{tr('bln', 'mo')}</span>
                                            </span>
                                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                                ${p.price_yearly_usd}/{tr('thn', 'yr')}
                                            </span>
                                        </div>
                                        <div className="flex items-baseline justify-between text-xs text-gray-500 dark:text-gray-400">
                                            <span>Rp {p.price_monthly_idr.toLocaleString('id-ID')}/{tr('bln', 'mo')}</span>
                                            <span>Rp {p.price_yearly_idr.toLocaleString('id-ID')}/{tr('thn', 'yr')}</span>
                                        </div>
                                    </div>

                                    {/* Quotas */}
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">Bots</span>
                                            <strong className="text-gray-900 dark:text-white">{fmtLimit(p.max_bots)}</strong>
                                        </div>
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">Servers</span>
                                            <strong className="text-gray-900 dark:text-white">{fmtLimit(p.max_servers)}</strong>
                                        </div>
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">{tr('Admin', 'Users')}</span>
                                            <strong className="text-gray-900 dark:text-white">{fmtLimit(p.max_users)}</strong>
                                        </div>
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">{tr('Member', 'Members')}</span>
                                            <strong className="text-gray-900 dark:text-white">{fmtLimit(p.max_clan_members)}</strong>
                                        </div>
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">Commands</span>
                                            <strong className="text-gray-900 dark:text-white">{fmtLimit(p.max_custom_commands)}</strong>
                                        </div>
                                        <div className="px-2.5 py-1.5 rounded bg-gray-50 dark:bg-gray-800/50 flex justify-between">
                                            <span className="text-gray-500">{tr('Tenggang', 'Grace')}</span>
                                            <strong className="text-gray-900 dark:text-white">{p.grace_days}d</strong>
                                        </div>
                                    </div>

                                    {/* Features */}
                                    <div className="space-y-1">
                                        <p className="text-[11px] font-bold uppercase text-gray-400">
                                            {tr('Fitur Aktif', 'Included Features')} ({p.features.length})
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {p.features.length === 0 ? (
                                                <span className="text-xs text-gray-400 italic">{tr('Fitur dasar saja', 'Core features only')}</span>
                                            ) : (
                                                p.features.map((fk) => (
                                                    <span
                                                        key={fk}
                                                        className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium"
                                                    >
                                                        ✓ {locale === 'en' ? featureCatalog[fk]?.label_en || fk : featureCatalog[fk]?.label_id || fk}
                                                    </span>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                    <button
                                        type="button"
                                        onClick={() => openEditPlan(p)}
                                        className="flex-1 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200"
                                    >
                                        ✏️ {tr('Edit Paket & Fitur', 'Edit Plan & Features')}
                                    </button>
                                    {!p.is_default && (
                                        <button
                                            type="button"
                                            onClick={() => deletePlan(p)}
                                            className="px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-medium"
                                        >
                                            🗑️
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* ═════════ TAB 2: PAYMENT GATEWAYS CONFIG ═════════ */}
                {activeTab === 'gateways' && (
                    <form onSubmit={submitPaymentSettings} className="space-y-6 max-w-5xl">
                        {/* Global Defaults */}
                        <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Gateway Default', 'Default Gateway')}
                                </label>
                                <select
                                    value={payForm.data.default_gateway}
                                    onChange={(e) => payForm.setData('default_gateway', e.target.value as any)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                >
                                    <option value="lemonsqueezy">🍋 Lemon Squeezy (Global)</option>
                                    <option value="midtrans">🇮🇩 Midtrans Snap (Indonesia)</option>
                                    <option value="sandbox">🧪 Built-in Sandbox Simulator</option>
                                    <option value="manual">🏦 Manual Transfer</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Masa Tenggang Default (Hari)', 'Default Grace Period (Days)')}
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    max={60}
                                    value={payForm.data.default_grace_days}
                                    onChange={(e) => payForm.setData('default_grace_days', Number(e.target.value))}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                            <div className="flex flex-col justify-center gap-2 pt-2">
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={payForm.data.sandbox_enabled}
                                        onChange={(e) => payForm.setData('sandbox_enabled', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    🧪 {tr('Aktifkan Sandbox Simulator (Test 1-Klik)', 'Enable Built-in Sandbox Simulator')}
                                </label>
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={payForm.data.manual_enabled}
                                        onChange={(e) => payForm.setData('manual_enabled', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    🏦 {tr('Aktifkan Manual Transfer / Invoice', 'Enable Manual Transfer / Invoice')}
                                </label>
                            </div>
                        </div>

                        {/* Lemon Squeezy (Global) */}
                        <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        🍋 Lemon Squeezy <span className="px-2 py-0.5 text-[10px] rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">GLOBAL • Cards / PayPal / Apple Pay</span>
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {tr(
                                            'Merchant of Record global (mendukung pendaftaran perorangan dari Indonesia & pajak VAT otomatis).',
                                            'Global Merchant of Record (cards, PayPal, Apple/Google Pay, automated global tax).'
                                        )}
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={payForm.data.lemonsqueezy_test_mode}
                                            onChange={(e) => payForm.setData('lemonsqueezy_test_mode', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        Test Mode
                                    </label>
                                    <label className="flex items-center gap-2 text-xs font-semibold text-[#435ebe] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={payForm.data.lemonsqueezy_enabled}
                                            onChange={(e) => payForm.setData('lemonsqueezy_enabled', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        {tr('Aktifkan', 'Enabled')}
                                    </label>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Store ID
                                    </label>
                                    <input
                                        type="text"
                                        value={payForm.data.lemonsqueezy_store_id}
                                        onChange={(e) => payForm.setData('lemonsqueezy_store_id', e.target.value)}
                                        placeholder="123456"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        API Key{' '}
                                        {paymentSettings.has_lemonsqueezy_api_key && (
                                            <span className="text-emerald-600">({paymentSettings.lemonsqueezy_api_key_preview})</span>
                                        )}
                                    </label>
                                    <input
                                        type="password"
                                        value={payForm.data.lemonsqueezy_api_key}
                                        onChange={(e) => payForm.setData('lemonsqueezy_api_key', e.target.value)}
                                        placeholder={
                                            paymentSettings.has_lemonsqueezy_api_key
                                                ? tr('Kosongkan jika tidak ganti', 'Leave blank to keep existing')
                                                : 'eyJ0eXAiOiJKV1Qi...'
                                        }
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Webhook Signing Secret{' '}
                                        {paymentSettings.has_lemonsqueezy_webhook_secret && (
                                            <span className="text-emerald-600">({paymentSettings.lemonsqueezy_webhook_secret_preview})</span>
                                        )}
                                    </label>
                                    <input
                                        type="password"
                                        value={payForm.data.lemonsqueezy_webhook_secret}
                                        onChange={(e) => payForm.setData('lemonsqueezy_webhook_secret', e.target.value)}
                                        placeholder={
                                            paymentSettings.has_lemonsqueezy_webhook_secret
                                                ? tr('Kosongkan jika tidak ganti', 'Leave blank to keep existing')
                                                : 'whsec_...'
                                        }
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                    <span className="font-semibold text-gray-600 dark:text-gray-300">Webhook Endpoint URL: </span>
                                    <code className="font-mono text-[#435ebe] dark:text-blue-400 break-all">
                                        {paymentSettings.webhook_urls.lemonsqueezy}
                                    </code>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => copyText('ls', paymentSettings.webhook_urls.lemonsqueezy)}
                                    className="px-2.5 py-1 rounded bg-[#435ebe] text-white text-[11px] font-semibold shrink-0"
                                >
                                    {copiedUrl === 'ls' ? '✓ Copied' : tr('Salin URL', 'Copy URL')}
                                </button>
                            </div>
                        </div>

                        {/* Midtrans Snap (Indonesia) */}
                        <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        🇮🇩 Midtrans Snap <span className="px-2 py-0.5 text-[10px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">INDONESIA • QRIS / VA / GoPay / OVO / DANA</span>
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {tr(
                                            'Payment gateway lokal Indonesia otomatis dengan verifikasi SHA-512 webhook.',
                                            'Indonesian local payment gateway with automatic SHA-512 webhook verification.'
                                        )}
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={payForm.data.midtrans_is_production}
                                            onChange={(e) => payForm.setData('midtrans_is_production', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        Production
                                    </label>
                                    <label className="flex items-center gap-2 text-xs font-semibold text-[#435ebe] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={payForm.data.midtrans_enabled}
                                            onChange={(e) => payForm.setData('midtrans_enabled', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        {tr('Aktifkan', 'Enabled')}
                                    </label>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Merchant ID
                                    </label>
                                    <input
                                        type="text"
                                        value={payForm.data.midtrans_merchant_id}
                                        onChange={(e) => payForm.setData('midtrans_merchant_id', e.target.value)}
                                        placeholder="G123456789"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Client Key
                                    </label>
                                    <input
                                        type="text"
                                        value={payForm.data.midtrans_client_key}
                                        onChange={(e) => payForm.setData('midtrans_client_key', e.target.value)}
                                        placeholder="SB-Mid-client-..."
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Server Key{' '}
                                        {paymentSettings.has_midtrans_server_key && (
                                            <span className="text-emerald-600">({paymentSettings.midtrans_server_key_preview})</span>
                                        )}
                                    </label>
                                    <input
                                        type="password"
                                        value={payForm.data.midtrans_server_key}
                                        onChange={(e) => payForm.setData('midtrans_server_key', e.target.value)}
                                        placeholder={
                                            paymentSettings.has_midtrans_server_key
                                                ? tr('Kosongkan jika tidak ganti', 'Leave blank to keep existing')
                                                : 'SB-Mid-server-...'
                                        }
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                    <span className="font-semibold text-gray-600 dark:text-gray-300">Notification URL: </span>
                                    <code className="font-mono text-[#435ebe] dark:text-blue-400 break-all">
                                        {paymentSettings.webhook_urls.midtrans}
                                    </code>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => copyText('mt', paymentSettings.webhook_urls.midtrans)}
                                    className="px-2.5 py-1 rounded bg-[#435ebe] text-white text-[11px] font-semibold shrink-0"
                                >
                                    {copiedUrl === 'mt' ? '✓ Copied' : tr('Salin URL', 'Copy URL')}
                                </button>
                            </div>
                        </div>

                        {/* Manual Transfer Instructions */}
                        <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3">
                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                🏦 {tr('Instruksi Pembayaran Manual (Transfer Bank / PayPal / Wise)', 'Manual Payment Instructions (Bank Transfer / PayPal / Wise)')}
                            </label>
                            <textarea
                                rows={3}
                                value={payForm.data.manual_instructions}
                                onChange={(e) => payForm.setData('manual_instructions', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                            />
                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={payForm.processing}
                                    className="px-5 py-2.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                                >
                                    {payForm.processing ? tr('Menyimpan...', 'Saving...') : `💾 ${tr('Simpan Pengaturan Payment', 'Save Payment Settings')}`}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* ═════════ TAB 3: ALL INVOICES ═════════ */}
                {activeTab === 'invoices' && (
                    <DataTable
                        data={invoices}
                        rowKey={(inv) => inv.id}
                        defaultPerPage={15}
                        perPageOptions={[10, 15, 25, 50]}
                        searchPlaceholder={tr('Cari nomor invoice, client, paket, atau gateway...', 'Search invoice number, client, plan, or gateway...')}
                        searchableText={(inv) =>
                            `${inv.invoice_number} ${inv.departemen_name} ${inv.departemen_code} ${inv.plan_name} ${inv.gateway} ${inv.status}`
                        }
                        emptyMessage={tr('Belum ada invoice subscription.', 'No subscription invoices yet.')}
                        columns={[
                            {
                                key: 'invoice_number',
                                header: 'Invoice',
                                sortable: true,
                                render: (inv) => (
                                    <div>
                                        <p className="font-mono text-xs font-bold text-gray-900 dark:text-white">{inv.invoice_number}</p>
                                        <p className="text-[11px] text-gray-400">
                                            {inv.created_at ? new Date(inv.created_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID') : '-'}
                                        </p>
                                    </div>
                                ),
                            },
                            {
                                key: 'client',
                                header: tr('Client', 'Client'),
                                sortable: true,
                                sortValue: (inv) => inv.departemen_name,
                                render: (inv) => (
                                    <div>
                                        <p className="text-xs font-semibold text-gray-900 dark:text-white">{inv.departemen_name}</p>
                                        <p className="font-mono text-[11px] text-gray-400">{inv.departemen_code}</p>
                                    </div>
                                ),
                            },
                            {
                                key: 'plan',
                                header: tr('Paket', 'Plan'),
                                render: (inv) => (
                                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                                        {inv.plan_name} ({inv.billing_cycle})
                                    </span>
                                ),
                            },
                            {
                                key: 'gateway',
                                header: 'Gateway',
                                render: (inv) => (
                                    <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[11px] font-mono uppercase text-gray-700 dark:text-gray-300">
                                        {inv.gateway}
                                    </span>
                                ),
                            },
                            {
                                key: 'amount',
                                header: tr('Nominal', 'Amount'),
                                sortable: true,
                                render: (inv) => (
                                    <span className="font-mono text-xs font-bold text-gray-900 dark:text-white">
                                        {fmtMoney(inv.amount, inv.currency)}
                                    </span>
                                ),
                            },
                            {
                                key: 'status',
                                header: 'Status',
                                sortable: true,
                                render: (inv) => (
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                            inv.status === 'paid'
                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                                : inv.status === 'pending'
                                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                                                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                        }`}
                                    >
                                        {inv.status}
                                    </span>
                                ),
                            },
                            {
                                key: 'actions',
                                header: tr('Aksi', 'Actions'),
                                align: 'right',
                                render: (inv) =>
                                    inv.status === 'pending' ? (
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => approveInvoice(inv)}
                                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                            >
                                                ✓ {tr('Approve', 'Approve')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => cancelInvoice(inv)}
                                                className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-900/20"
                                            >
                                                {tr('Batal', 'Cancel')}
                                            </button>
                                        </div>
                                    ) : (
                                        <span className="text-xs text-gray-400">
                                            {inv.paid_at ? `✓ ${new Date(inv.paid_at).toLocaleDateString(locale === 'en' ? 'en-US' : 'id-ID')}` : '—'}
                                        </span>
                                    ),
                            },
                        ]}
                    />
                )}
            </div>

            {/* ═════════ CREATE / EDIT PLAN MODAL ═════════ */}
            {planModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
                    onClick={() => setPlanModal(false)}
                >
                    <div
                        className="w-full max-w-3xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                {editingPlan ? `${tr('Edit Paket', 'Edit Plan')}: ${editingPlan.name}` : tr('Buat Paket Subscription Baru', 'Create New Subscription Plan')}
                            </h2>
                            <button type="button" onClick={() => setPlanModal(false)} className="text-gray-400">
                                ✕
                            </button>
                        </div>

                        <form onSubmit={submitPlan} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Kode Paket *', 'Plan Code *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={planForm.data.code}
                                        onChange={(e) => planForm.setData('code', e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                                        placeholder="pro"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Paket *', 'Plan Name *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={planForm.data.name}
                                        onChange={(e) => planForm.setData('name', e.target.value)}
                                        placeholder="Pro Clan"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Badge (opsional)', 'Badge (optional)')}
                                    </label>
                                    <input
                                        type="text"
                                        value={planForm.data.badge_text}
                                        onChange={(e) => planForm.setData('badge_text', e.target.value)}
                                        placeholder="Popular"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Deskripsi', 'Description')}
                                </label>
                                <textarea
                                    rows={2}
                                    value={planForm.data.description}
                                    onChange={(e) => planForm.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            {/* Pricing Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">USD / {tr('Bln', 'Mo')}</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={planForm.data.price_monthly_usd}
                                        onChange={(e) => planForm.setData('price_monthly_usd', Number(e.target.value))}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">USD / {tr('Thn', 'Yr')}</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={planForm.data.price_yearly_usd}
                                        onChange={(e) => planForm.setData('price_yearly_usd', Number(e.target.value))}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">IDR / {tr('Bln', 'Mo')}</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={planForm.data.price_monthly_idr}
                                        onChange={(e) => planForm.setData('price_monthly_idr', Number(e.target.value))}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">IDR / {tr('Thn', 'Yr')}</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={planForm.data.price_yearly_idr}
                                        onChange={(e) => planForm.setData('price_yearly_idr', Number(e.target.value))}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {/* Quotas (-1 = Unlimited) */}
                            <div className="p-3.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-2">
                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                    📊 {tr('Kuota & Masa Tenggang (-1 = Unlimited)', 'Quotas & Grace Period (-1 = Unlimited)')}
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    {(
                                        [
                                            ['max_bots', 'Max Bots'],
                                            ['max_servers', 'Max Servers'],
                                            ['max_users', tr('Max Admin Web', 'Max Web Users')],
                                            ['max_clan_members', tr('Max Member Clan', 'Max Clan Members')],
                                            ['max_custom_commands', 'Max Custom Cmds'],
                                            ['trial_days', tr('Hari Trial', 'Trial Days')],
                                            ['grace_days', tr('Masa Tenggang (Hari)', 'Grace Days')],
                                            ['sort_order', tr('Urutan', 'Sort Order')],
                                        ] as const
                                    ).map(([key, label]) => (
                                        <div key={key}>
                                            <label className="block text-[11px] font-medium text-gray-500 mb-0.5">{label}</label>
                                            <input
                                                type="number"
                                                min={key === 'trial_days' || key === 'grace_days' || key === 'sort_order' ? 0 : -1}
                                                value={(planForm.data as any)[key]}
                                                onChange={(e) => planForm.setData(key as any, Number(e.target.value))}
                                                className="w-full px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Lemon Squeezy Variant IDs */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        🍋 Lemon Squeezy Variant ID (Monthly)
                                    </label>
                                    <input
                                        type="text"
                                        value={planForm.data.lemonsqueezy_variant_monthly}
                                        onChange={(e) => planForm.setData('lemonsqueezy_variant_monthly', e.target.value)}
                                        placeholder="Opsional (isi saat live Lemon Squeezy)"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        🍋 Lemon Squeezy Variant ID (Yearly)
                                    </label>
                                    <input
                                        type="text"
                                        value={planForm.data.lemonsqueezy_variant_yearly}
                                        onChange={(e) => planForm.setData('lemonsqueezy_variant_yearly', e.target.value)}
                                        placeholder="Opsional (isi saat live Lemon Squeezy)"
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            {/* Feature Flags */}
                            <div className="space-y-2">
                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                    ✨ {tr('Fitur yang Termasuk dalam Paket', 'Included Features')}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {Object.entries(featureCatalog).map(([fk, meta]) => {
                                        const checked = planForm.data.features.includes(fk);
                                        return (
                                            <label
                                                key={fk}
                                                className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-xs ${
                                                    checked
                                                        ? 'border-[#435ebe] bg-[#435ebe]/10'
                                                        : 'border-gray-200 dark:border-gray-700'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleArrayItem('features', fk)}
                                                    className="mt-0.5 rounded border-gray-300 text-[#435ebe]"
                                                />
                                                <div>
                                                    <p className="font-semibold text-gray-900 dark:text-white">
                                                        {locale === 'en' ? meta.label_en : meta.label_id}
                                                    </p>
                                                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                                        {locale === 'en' ? meta.desc_en : meta.desc_id}
                                                    </p>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Allowed Menus */}
                            <div className="space-y-2">
                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                    📂 {tr('Menu Sidebar yang Diizinkan', 'Allowed Sidebar Menus')}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {Object.entries(menuCatalog).map(([mk, meta]) => {
                                        const checked = planForm.data.allowed_menus.includes(mk);
                                        return (
                                            <label
                                                key={mk}
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer text-xs ${
                                                    checked
                                                        ? 'border-[#435ebe] bg-[#435ebe]/10 text-[#435ebe] dark:text-blue-300 font-semibold'
                                                        : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleArrayItem('allowed_menus', mk)}
                                                    className="rounded border-gray-300 text-[#435ebe]"
                                                />
                                                {meta.label}
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center gap-4">
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={planForm.data.is_active}
                                        onChange={(e) => planForm.setData('is_active', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    {tr('Paket Aktif (Tampil di Billing)', 'Plan Active (Visible in Billing)')}
                                </label>
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={planForm.data.is_default}
                                        onChange={(e) => planForm.setData('is_default', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    {tr('Jadikan Paket Default Client Baru', 'Default Plan for New Clients')}
                                </label>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setPlanModal(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={planForm.processing}
                                    className="px-5 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {planForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Simpan Paket', 'Save Plan')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
