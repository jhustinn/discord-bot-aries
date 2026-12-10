import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';
import { SubscriptionSummary } from '../../types';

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
    features: string[];
}

interface GatewayOption {
    code: 'lemonsqueezy' | 'midtrans' | 'sandbox' | 'manual';
    name: string;
    currency: 'USD' | 'IDR';
    badge: string;
    methods: string;
    configured: boolean;
    is_test_mode: boolean;
    instructions?: string | null;
}

interface InvoiceRow {
    id: string;
    invoice_number: string;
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
    subscription: SubscriptionSummary | null;
    plans: PlanItem[];
    invoices: InvoiceRow[];
    gateways: GatewayOption[];
    defaultGateway: string;
    manualInstructions?: string | null;
    featureCatalog: Record<string, { label_id: string; label_en: string; desc_id: string; desc_en: string }>;
    paidNotice?: string | null;
}

export default function BillingIndex({
    subscription,
    plans,
    invoices,
    gateways,
    defaultGateway,
    manualInstructions,
    featureCatalog,
    paidNotice,
}: Props) {
    const { tr, locale } = useLanguage();
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const [selectedGateway, setSelectedGateway] = useState<string>(
        gateways.find((g) => g.code === defaultGateway)?.code || gateways[0]?.code || 'sandbox'
    );
    const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

    const activeGateway = gateways.find((g) => g.code === selectedGateway);
    const useIdr = activeGateway?.currency === 'IDR';

    const handleCheckout = (plan: PlanItem) => {
        setBusyPlanId(plan.id);
        router.post(
            '/billing/checkout',
            {
                plan_id: plan.id,
                billing_cycle: billingCycle,
                gateway: selectedGateway,
            },
            {
                preserveScroll: true,
                onFinish: () => setBusyPlanId(null),
            }
        );
    };

    const fmtMoney = (amount: number, currency: string) =>
        currency === 'IDR'
            ? `Rp ${Number(amount || 0).toLocaleString('id-ID')}`
            : `$${Number(amount || 0).toFixed(2)}`;

    const fmtLimit = (v: number) => (v < 0 ? '∞ Unlimited' : String(v));

    const quotaItems = subscription
        ? [
              { label: 'Discord Bots', used: subscription.usage?.bots ?? 0, limit: subscription.limits.max_bots },
              { label: 'Discord Servers', used: subscription.usage?.servers ?? 0, limit: subscription.limits.max_servers },
              { label: tr('Admin Web', 'Web Users'), used: subscription.usage?.users ?? 0, limit: subscription.limits.max_users },
              { label: tr('Member Clan', 'Clan Members'), used: subscription.usage?.clan_members ?? 0, limit: subscription.limits.max_clan_members },
              { label: 'Custom Commands', used: subscription.usage?.custom_commands ?? 0, limit: subscription.limits.max_custom_commands },
          ]
        : [];

    return (
        <AppLayout title={tr('Billing & Paket Langganan', 'Billing & Subscription')}>
            <div className="space-y-6">
                {/* Paid Notice */}
                {paidNotice && (
                    <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5">
                        <span className="text-lg">✅</span>
                        <span>
                            {tr(
                                `Terima kasih! Pembayaran untuk invoice ${paidNotice} telah diterima dan langganan Anda diperbarui.`,
                                `Thank you! Payment for invoice ${paidNotice} has been received and your subscription is updated.`
                            )}
                        </span>
                    </div>
                )}

                {/* Active Subscription & Quota Card */}
                {subscription && (
                    <div className="rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                                        💎 {subscription.plan.name}
                                    </h2>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                                            subscription.is_active
                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                                : subscription.is_grace_period
                                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                                                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                        }`}
                                    >
                                        {subscription.status.replace('_', ' ')}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                    {subscription.is_lifetime
                                        ? tr('Masa aktif selamanya (Lifetime License).', 'Lifetime license — never expires.')
                                        : subscription.expires_at
                                        ? `${tr('Berlaku sampai', 'Valid until')}: ${new Date(subscription.expires_at).toLocaleDateString(
                                              locale === 'en' ? 'en-US' : 'id-ID',
                                              { day: 'numeric', month: 'long', year: 'numeric' }
                                          )} • ${tr('Masa tenggang', 'Grace period')}: ${subscription.plan.grace_days} ${tr('hari', 'days')}`
                                        : '—'}
                                </p>
                            </div>
                        </div>

                        {/* Quota Progress Bars */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {quotaItems.map((q) => {
                                const isUnlimited = q.limit < 0;
                                const pct = isUnlimited ? 20 : q.limit > 0 ? Math.min(100, Math.round((q.used / q.limit) * 100)) : 100;
                                const nearMax = !isUnlimited && pct >= 85;
                                return (
                                    <div key={q.label} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                                        <div className="flex items-center justify-between text-xs mb-1.5">
                                            <span className="text-gray-500 dark:text-gray-400 font-medium">{q.label}</span>
                                            <span className={`font-bold ${nearMax ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>
                                                {q.used} / {isUnlimited ? '∞' : q.limit}
                                            </span>
                                        </div>
                                        <div className="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all ${
                                                    isUnlimited ? 'bg-emerald-500' : nearMax ? 'bg-red-500' : 'bg-[#435ebe]'
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Gateway Selector + Billing Cycle Switch */}
                <div className="rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                💳 {tr('Pilih Metode Pembayaran & Siklus', 'Choose Payment Method & Billing Cycle')}
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {tr(
                                    'Pembayaran melalui Lemon Squeezy (Global) atau Midtrans (Indonesia) otomatis mengaktifkan paket begitu lunas.',
                                    'Payments via Lemon Squeezy (Global) or Midtrans (Indonesia) automatically activate your plan upon settlement.'
                                )}
                            </p>
                        </div>

                        {/* Monthly / Yearly Toggle */}
                        <div className="inline-flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                            <button
                                type="button"
                                onClick={() => setBillingCycle('monthly')}
                                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                    billingCycle === 'monthly'
                                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500'
                                }`}
                            >
                                {tr('Bulanan', 'Monthly')}
                            </button>
                            <button
                                type="button"
                                onClick={() => setBillingCycle('yearly')}
                                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                    billingCycle === 'yearly'
                                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500'
                                }`}
                            >
                                {tr('Tahunan (Hemat ~17%)', 'Yearly (Save ~17%)')}
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {gateways.map((gw) => {
                            const selected = gw.code === selectedGateway;
                            return (
                                <button
                                    key={gw.code}
                                    type="button"
                                    onClick={() => setSelectedGateway(gw.code)}
                                    className={`p-3.5 rounded-lg border text-left transition-all ${
                                        selected
                                            ? 'border-[#435ebe] bg-[#435ebe]/10 ring-2 ring-[#435ebe]/15'
                                            : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-gray-900 dark:text-white">{gw.name}</span>
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                                            {gw.currency}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{gw.methods}</p>
                                    {!gw.configured && (
                                        <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                                            ⚠ {tr('API Key belum diatur Super Admin', 'API key not set by Super Admin')}
                                        </p>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {selectedGateway === 'manual' && manualInstructions && (
                        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200">
                            <strong>🏦 {tr('Instruksi Transfer Manual:', 'Manual Transfer Instructions:')}</strong> {manualInstructions}
                        </div>
                    )}
                </div>

                {/* Pricing Plans Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {plans.map((p) => {
                        const isCurrent = subscription?.plan?.id === p.id;
                        const price = useIdr
                            ? billingCycle === 'yearly'
                                ? p.price_yearly_idr
                                : p.price_monthly_idr
                            : billingCycle === 'yearly'
                            ? p.price_yearly_usd
                            : p.price_monthly_usd;
                        const currency = useIdr ? 'IDR' : 'USD';

                        return (
                            <div
                                key={p.id}
                                className={`rounded-lg border p-6 bg-white dark:bg-gray-900 flex flex-col justify-between gap-5 ${
                                    isCurrent
                                        ? 'border-emerald-500 ring-2 ring-emerald-500/15'
                                        : p.badge_text === 'Popular'
                                        ? 'border-[#435ebe] ring-2 ring-[#435ebe]/15'
                                        : 'border-gray-200 dark:border-gray-800'
                                }`}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{p.name}</h3>
                                        {isCurrent ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                                                {tr('PAKET SAAT INI', 'CURRENT PLAN')}
                                            </span>
                                        ) : p.badge_text ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300">
                                                {p.badge_text}
                                            </span>
                                        ) : null}
                                    </div>

                                    <p className="text-xs text-gray-500 dark:text-gray-400">{p.description}</p>

                                    <div className="pt-1">
                                        <div className="text-3xl font-extrabold text-gray-900 dark:text-white">
                                            {price <= 0 ? tr('Gratis', 'Free') : fmtMoney(price, currency)}
                                            {price > 0 && (
                                                <span className="text-xs font-normal text-gray-500 ml-1">
                                                    /{billingCycle === 'yearly' ? tr('tahun', 'year') : tr('bulan', 'month')}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-gray-400 mt-1">
                                            {tr(`Termasuk masa tenggang ${p.grace_days} hari`, `Includes ${p.grace_days}-day grace period`)}
                                        </p>
                                    </div>

                                    <ul className="space-y-2 text-xs text-gray-700 dark:text-gray-300 border-t border-gray-100 dark:border-gray-800 pt-4">
                                        <li className="flex justify-between">
                                            <span>🤖 Discord Bots</span>
                                            <strong>{fmtLimit(p.max_bots)}</strong>
                                        </li>
                                        <li className="flex justify-between">
                                            <span>🏰 Discord Servers</span>
                                            <strong>{fmtLimit(p.max_servers)}</strong>
                                        </li>
                                        <li className="flex justify-between">
                                            <span>👤 {tr('Admin Web', 'Web Admins')}</span>
                                            <strong>{fmtLimit(p.max_users)}</strong>
                                        </li>
                                        <li className="flex justify-between">
                                            <span>🛡️ {tr('Member Clan', 'Clan Members')}</span>
                                            <strong>{fmtLimit(p.max_clan_members)}</strong>
                                        </li>
                                        <li className="flex justify-between">
                                            <span>⚡ Custom Commands</span>
                                            <strong>{fmtLimit(p.max_custom_commands)}</strong>
                                        </li>
                                    </ul>

                                    <div className="space-y-1.5 border-t border-gray-100 dark:border-gray-800 pt-3">
                                        {Object.entries(featureCatalog).map(([fk, meta]) => {
                                            const included = p.features.includes(fk);
                                            return (
                                                <div
                                                    key={fk}
                                                    className={`flex items-center gap-2 text-xs ${
                                                        included ? 'text-gray-800 dark:text-gray-200' : 'text-gray-400 dark:text-gray-600 line-through'
                                                    }`}
                                                >
                                                    <span>{included ? '✅' : '—'}</span>
                                                    <span>{locale === 'en' ? meta.label_en : meta.label_id}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    disabled={busyPlanId !== null || (activeGateway && !activeGateway.configured)}
                                    onClick={() => handleCheckout(p)}
                                    className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
                                        isCurrent
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            : 'bg-[#435ebe] hover:bg-[#3a51a8] text-white'
                                    }`}
                                >
                                    {busyPlanId === p.id
                                        ? `⏳ ${tr('Memproses Checkout...', 'Processing Checkout...')}`
                                        : isCurrent
                                        ? tr('Perpanjang Paket Ini', 'Renew Current Plan')
                                        : tr(`Pilih ${p.name}`, `Choose ${p.name}`)}
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Invoice History Table */}
                <DataTable
                    title={`🧾 ${tr('Riwayat Invoice & Pembayaran', 'Invoice & Payment History')}`}
                    data={invoices}
                    rowKey={(inv) => inv.id}
                    defaultPerPage={10}
                    perPageOptions={[5, 10, 25]}
                    searchPlaceholder={tr('Cari nomor invoice, paket, atau status...', 'Search invoice number, plan, or status...')}
                    searchableText={(inv) => `${inv.invoice_number} ${inv.plan_name} ${inv.gateway} ${inv.status}`}
                    emptyMessage={tr('Belum ada riwayat invoice.', 'No invoice history yet.')}
                    columns={[
                        {
                            key: 'invoice_number',
                            header: 'Invoice',
                            sortable: true,
                            render: (inv) => (
                                <span className="font-mono text-xs font-bold text-gray-900 dark:text-white">{inv.invoice_number}</span>
                            ),
                        },
                        {
                            key: 'plan',
                            header: tr('Paket', 'Plan'),
                            render: (inv) => (
                                <span className="text-xs text-gray-700 dark:text-gray-300">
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
                            key: 'created_at',
                            header: tr('Tanggal', 'Date'),
                            sortable: true,
                            render: (inv) => (
                                <span className="text-xs text-gray-500">
                                    {inv.created_at ? new Date(inv.created_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID') : '-'}
                                </span>
                            ),
                        },
                        {
                            key: 'action',
                            header: tr('Aksi', 'Action'),
                            align: 'right',
                            render: (inv) =>
                                inv.status === 'pending' && inv.checkout_url ? (
                                    <a
                                        href={inv.checkout_url}
                                        className="px-3 py-1 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold"
                                    >
                                        {tr('Bayar →', 'Pay Now →')}
                                    </a>
                                ) : (
                                    <span className="text-xs text-gray-400">—</span>
                                ),
                        },
                    ]}
                />
            </div>
        </AppLayout>
    );
}
