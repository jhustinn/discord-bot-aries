import React, { useState } from 'react';
import { Link, useForm, usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { SharedPageProps, SubscriptionSummary } from '../../types';
import { useLanguage } from '../../context/LanguageContext';

interface ClientSetup {
    global_departemen_id: string;
    code: string;
    name: string;
    brand_name: string;
    clan_tag: string;
    logo_url?: string | null;
    favicon_url?: string | null;
    primary_color: string;
    timezone: string;
    default_locale: 'id' | 'en';
    support_contact: string;
    footer_text: string;
    can_customize_branding: boolean;
    can_customize_theme: boolean;
}

interface Props {
    botConfig: {
        appUrl: string;
        laravelVersion: string;
        phpVersion: string;
        dbConnection: string;
        dbDatabase: string;
        guildId: string;
        welcomeChannelId: string;
        ticketCategoryId: string;
        closedCategoryId: string;
        verifiedRoleId: string;
        discordConfigured: boolean;
        ocrEngine: string;
    };
    clientSetup?: ClientSetup | null;
    subscriptionSummary?: SubscriptionSummary | null;
}

const COLOR_PRESETS = ['#435ebe', '#2563eb', '#4f46e5', '#7c3aed', '#059669', '#0891b2', '#d97706', '#dc2626'];
const TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC', 'America/New_York', 'Europe/London'];

export default function SettingsIndex({ botConfig, clientSetup, subscriptionSummary }: Props) {
    const { auth } = usePage<SharedPageProps>().props;
    const { t, tr, locale } = useLanguage();
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [logoPreview, setLogoPreview] = useState<string>(clientSetup?.logo_url || '');
    const [faviconPreview, setFaviconPreview] = useState<string>(clientSetup?.favicon_url || '');

    const brandingForm = useForm<{
        brand_name: string;
        clan_tag: string;
        primary_color: string;
        logo: File | null;
        favicon: File | null;
        remove_logo: boolean;
        remove_favicon: boolean;
        timezone: string;
        default_locale: 'id' | 'en';
        support_contact: string;
        footer_text: string;
    }>({
        brand_name: clientSetup?.brand_name || '',
        clan_tag: clientSetup?.clan_tag || '',
        primary_color: clientSetup?.primary_color || '#435ebe',
        logo: null,
        favicon: null,
        remove_logo: false,
        remove_favicon: false,
        timezone: clientSetup?.timezone || 'Asia/Jakarta',
        default_locale: clientSetup?.default_locale || 'id',
        support_contact: clientSetup?.support_contact || '',
        footer_text: clientSetup?.footer_text || '',
    });

    const submitBranding = (e: React.FormEvent) => {
        e.preventDefault();
        brandingForm.post('/settings/branding', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                brandingForm.setData((prev) => ({
                    ...prev,
                    logo: null,
                    favicon: null,
                    remove_logo: false,
                    remove_favicon: false,
                }));
            },
        });
    };

    const copyValue = (key: string, val: string) => {
        navigator.clipboard.writeText(val);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1800);
    };

    const items = [
        { label: tr('URL Aplikasi', 'Application URL'), value: botConfig.appUrl },
        { label: tr('Versi Laravel', 'Laravel Version'), value: `Laravel ${botConfig.laravelVersion} (PHP ${botConfig.phpVersion})` },
        { label: tr('Driver Database', 'Database Driver'), value: `${botConfig.dbConnection} (${botConfig.dbDatabase})` },
        { label: tr('ID Server (Guild) Discord', 'Discord Guild ID'), value: botConfig.guildId },
        { label: tr('ID Channel Welcome', 'Welcome Channel ID'), value: botConfig.welcomeChannelId },
        { label: tr('ID Kategori Tiket', 'Ticket Category ID'), value: botConfig.ticketCategoryId },
        { label: tr('ID Kategori Tiket Tertutup', 'Closed Category ID'), value: botConfig.closedCategoryId },
        { label: tr('ID Role Terverifikasi', 'Verified Role ID'), value: botConfig.verifiedRoleId },
        { label: tr('Mesin OCR', 'OCR Engine'), value: botConfig.ocrEngine },
    ];

    return (
        <AppLayout title={t('nav.settings')}>
            <div className="space-y-6 max-w-5xl">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('settings.title')}</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('settings.subtitle')}</p>
                </div>

                {/* Active Subscription Compact Strip */}
                {subscriptionSummary && (
                    <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-gray-900 dark:text-white">
                                    💎 {tr('Paket Aktif:', 'Active Plan:')} {subscriptionSummary.plan.name}
                                </span>
                                <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                        subscriptionSummary.is_active
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                            : subscriptionSummary.is_grace_period
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                                            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                    }`}
                                >
                                    {subscriptionSummary.status.replace('_', ' ')}
                                </span>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {subscriptionSummary.is_lifetime
                                    ? tr('Lisensi Selamanya (Lifetime)', 'Lifetime License')
                                    : subscriptionSummary.expires_at
                                    ? `${tr('Berakhir pada', 'Expires on')} ${new Date(subscriptionSummary.expires_at).toLocaleDateString(
                                          locale === 'en' ? 'en-US' : 'id-ID'
                                      )}`
                                    : '—'}
                                {subscriptionSummary.usage && (
                                    <>
                                        {' • '}Bots: <strong>{subscriptionSummary.usage.bots}/{subscriptionSummary.limits.max_bots < 0 ? '∞' : subscriptionSummary.limits.max_bots}</strong>
                                        {' • '}Servers: <strong>{subscriptionSummary.usage.servers}/{subscriptionSummary.limits.max_servers < 0 ? '∞' : subscriptionSummary.limits.max_servers}</strong>
                                        {' • '}{tr('Admin', 'Users')}: <strong>{subscriptionSummary.usage.users}/{subscriptionSummary.limits.max_users < 0 ? '∞' : subscriptionSummary.limits.max_users}</strong>
                                    </>
                                )}
                            </p>
                        </div>
                        <Link
                            href="/billing"
                            className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shrink-0"
                        >
                            {tr('Kelola Paket & Billing →', 'Manage Plan & Billing →')}
                        </Link>
                    </div>
                )}

                {/* White-Label Client Branding & System Setup */}
                {clientSetup && (
                    <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                    🎨 {tr('Branding & Setup Sistem Client', 'Client Branding & System Setup')}
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    {tr(
                                        'Kustomisasi logo sistem, nama panel, tag clan, zona waktu, dan tampilan white-label untuk departemen Anda.',
                                        'Customize your system logo, panel name, clan tag, timezone, and white-label appearance.'
                                    )}
                                </p>
                            </div>
                            {!clientSetup.can_customize_branding && (
                                <Link
                                    href="/billing"
                                    className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 text-xs font-semibold hover:underline"
                                >
                                    🔒 {tr('Upgrade ke Pro untuk Custom Branding →', 'Upgrade to Pro for Custom Branding →')}
                                </Link>
                            )}
                        </div>

                        {clientSetup.can_customize_branding ? (
                            <form onSubmit={submitBranding} className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Nama Panel / Brand', 'Panel / Brand Name')}
                                        </label>
                                        <input
                                            type="text"
                                            value={brandingForm.data.brand_name}
                                            onChange={(e) => brandingForm.setData('brand_name', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Tag Clan Default', 'Default Clan Tag')}
                                        </label>
                                        <input
                                            type="text"
                                            value={brandingForm.data.clan_tag}
                                            onChange={(e) => brandingForm.setData('clan_tag', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Zona Waktu', 'Timezone')}
                                        </label>
                                        <select
                                            value={brandingForm.data.timezone}
                                            onChange={(e) => brandingForm.setData('timezone', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        >
                                            {TIMEZONES.map((tz) => (
                                                <option key={tz} value={tz}>
                                                    {tz}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Logo */}
                                    <div className="p-3.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-2">
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                            {tr('Logo Sistem (Sidebar & Login)', 'System Logo (Sidebar & Login)')}
                                        </label>
                                        <div className="flex items-center gap-3">
                                            {logoPreview ? (
                                                <img
                                                    src={logoPreview}
                                                    alt="System Logo"
                                                    className="w-12 h-12 rounded-lg object-cover border border-gray-300 dark:border-gray-600 shrink-0"
                                                />
                                            ) : (
                                                <div
                                                    className="w-12 h-12 rounded-lg text-white font-bold flex items-center justify-center text-xs shrink-0"
                                                    style={{ backgroundColor: brandingForm.data.primary_color }}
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
                                                        brandingForm.setData((prev) => ({ ...prev, logo: f, remove_logo: false }));
                                                        if (f) setLogoPreview(URL.createObjectURL(f));
                                                    }}
                                                    className="w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#435ebe]/15 file:text-[#435ebe]"
                                                />
                                                {logoPreview && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setLogoPreview('');
                                                            brandingForm.setData((prev) => ({ ...prev, logo: null, remove_logo: true }));
                                                        }}
                                                        className="text-[11px] text-red-500 hover:underline mt-1"
                                                    >
                                                        {tr('Hapus logo', 'Remove logo')}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Favicon & Accent Color (Enterprise / custom_theme_color) */}
                                    <div className="p-3.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                                {tr('Favicon & Warna Tema', 'Favicon & Theme Color')}
                                            </label>
                                            {!clientSetup.can_customize_theme && (
                                                <span className="text-[10px] font-bold text-amber-600">Enterprise</span>
                                            )}
                                        </div>
                                        {clientSetup.can_customize_theme ? (
                                            <div className="space-y-2.5">
                                                <div className="flex items-center gap-3">
                                                    {faviconPreview ? (
                                                        <img
                                                            src={faviconPreview}
                                                            alt="Favicon"
                                                            className="w-8 h-8 rounded object-cover border border-gray-300 dark:border-gray-600 shrink-0"
                                                        />
                                                    ) : (
                                                        <div className="w-8 h-8 rounded bg-gray-200 dark:bg-gray-700 text-gray-500 flex items-center justify-center text-[10px] shrink-0">
                                                            ICO
                                                        </div>
                                                    )}
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
                                                        onChange={(e) => {
                                                            const f = e.target.files?.[0] || null;
                                                            brandingForm.setData((prev) => ({ ...prev, favicon: f, remove_favicon: false }));
                                                            if (f) setFaviconPreview(URL.createObjectURL(f));
                                                        }}
                                                        className="w-full text-xs text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#435ebe]/15 file:text-[#435ebe]"
                                                    />
                                                </div>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <input
                                                        type="color"
                                                        value={brandingForm.data.primary_color}
                                                        onChange={(e) => brandingForm.setData('primary_color', e.target.value)}
                                                        className="w-7 h-7 rounded border border-gray-300 dark:border-gray-700 cursor-pointer"
                                                    />
                                                    {COLOR_PRESETS.map((c) => (
                                                        <button
                                                            key={c}
                                                            type="button"
                                                            onClick={() => brandingForm.setData('primary_color', c)}
                                                            className={`w-5 h-5 rounded-full border-2 ${
                                                                brandingForm.data.primary_color === c
                                                                    ? 'border-gray-900 dark:border-white scale-110'
                                                                    : 'border-transparent'
                                                            }`}
                                                            style={{ backgroundColor: c }}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                {tr(
                                                    'Custom Favicon & Warna Tema tersedia di paket Enterprise Unlimited.',
                                                    'Custom Favicon & Accent Theme Color are available on Enterprise Unlimited.'
                                                )}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Kontak Support / Link Discord', 'Support Contact / Discord Link')}
                                        </label>
                                        <input
                                            type="text"
                                            value={brandingForm.data.support_contact}
                                            onChange={(e) => brandingForm.setData('support_contact', e.target.value)}
                                            placeholder="discord.gg/..."
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Teks Footer', 'Footer Text')}
                                        </label>
                                        <input
                                            type="text"
                                            value={brandingForm.data.footer_text}
                                            onChange={(e) => brandingForm.setData('footer_text', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={brandingForm.processing}
                                        className="px-5 py-2.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                                    >
                                        {brandingForm.processing
                                            ? tr('Menyimpan...', 'Saving...')
                                            : `💾 ${tr('Simpan Branding & Setup', 'Save Branding & Setup')}`}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {tr(
                                    'Paket saat ini belum mendukung upload logo & custom branding. Upgrade ke paket Pro atau Enterprise di halaman Billing.',
                                    'Your current plan does not include custom logo & branding. Upgrade to Pro or Enterprise on the Billing page.'
                                )}
                            </p>
                        )}
                    </div>
                )}

                <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                        {t('settings.authenticatedAdmin')}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                            <p className="text-xs text-gray-500">{t('settings.name')}</p>
                            <p className="font-semibold text-gray-900 dark:text-white">{auth.user?.name}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">{t('settings.email')}</p>
                            <p className="font-semibold text-gray-900 dark:text-white">{auth.user?.email}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">{t('settings.sessionSecurity')}</p>
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400">
                                Laravel Session + CSRF
                            </span>
                        </div>
                    </div>
                </div>

                <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                            {t('settings.envAndBotConfig')}
                        </h3>
                        <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                botConfig.discordConfigured
                                    ? 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400'
                                    : 'bg-error-50 text-error-700'
                            }`}
                        >
                            {botConfig.discordConfigured
                                ? t('settings.tokenConfigured')
                                : t('settings.tokenMissing')}
                        </span>
                    </div>

                    <div className="divide-y divide-gray-200 dark:divide-gray-800">
                        {items.map((item) => (
                            <div key={item.label} className="py-3 flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">{item.label}</p>
                                    <p className="font-mono text-sm text-gray-900 dark:text-white mt-0.5">{item.value}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => copyValue(item.label, item.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                    {copiedKey === item.label ? t('common.copied') : t('common.copy')}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
