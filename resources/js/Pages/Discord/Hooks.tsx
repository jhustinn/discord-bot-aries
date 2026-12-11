import React, { useMemo, useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';

interface ServerItem {
    id: string;
    name: string;
    icon?: string | null;
    is_default: boolean;
}

interface ChannelItem {
    id: string;
    name: string;
    type: number;
}

interface RoleItem {
    id: string;
    name: string;
    color: string;
}

interface HookItem {
    id: string;
    name: string;
    discord_guilds_id?: string | null;
    event_type: string;
    action_type: string;
    channel_id?: string | null;
    role_id?: string | null;
    webhook_url?: string | null;
    has_webhook_secret: boolean;
    webhook_secret_preview?: string | null;
    filter_config?: {
        keywords?: string[];
        match_mode?: 'contains' | 'exact' | 'starts_with';
    };
    message_template: string;
    embed_config?: {
        title?: string;
        color?: string;
        footer?: string;
        image_url?: string;
        thumbnail_mode?: 'user_avatar' | 'server_icon' | 'custom' | 'none';
        thumbnail_url?: string;
        mention_user?: boolean;
    };
    is_enabled: boolean;
    trigger_count: number;
    last_triggered_at?: string | null;
    last_error?: string | null;
    created_at?: string | null;
}

interface HookLogItem {
    id: string;
    hook_id: string;
    hook_name: string;
    event_type: string;
    action_type: string;
    status: 'success' | 'failed' | 'skipped';
    http_status?: number | null;
    target?: string | null;
    summary?: string | null;
    duration_ms?: number | null;
    created_at?: string | null;
}

interface CatalogMeta {
    icon: string;
    label_id: string;
    label_en: string;
    desc_id: string;
    desc_en: string;
}

interface Props {
    hooks: HookItem[];
    logs: HookLogItem[];
    servers: ServerItem[];
    activeGuildId?: string | null;
    channels?: ChannelItem[];
    roles?: RoleItem[];
    eventCatalog: Record<string, CatalogMeta>;
    actionCatalog: Record<string, CatalogMeta>;
    hasFeature: boolean;
    discordConfigured: boolean;
    botDaemonState?: {
        running: boolean;
        needs_restart: boolean;
        supports_hooks: boolean;
        pid?: number | null;
    };
}

const TEMPLATE_VARS = [
    '{user}',
    '{display_name}',
    '{username}',
    '{server}',
    '{member_count}',
    '{clan}',
    '{channel}',
    '{message}',
    '{ticket_id}',
    '{player_name}',
    '{timestamp}',
];

export default function DiscordHooks({
    hooks,
    logs,
    servers,
    activeGuildId,
    channels,
    roles,
    eventCatalog,
    actionCatalog,
    hasFeature,
    botDaemonState,
}: Props) {
    const { tr, locale } = useLanguage();
    const [activeTab, setActiveTab] = useState<'hooks' | 'logs'>('hooks');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<HookItem | null>(null);
    const [testingId, setTestingId] = useState<string | null>(null);
    const [restartingBot, setRestartingBot] = useState(false);
    const [keywordsInput, setKeywordsInput] = useState('');

    const handleRestartBot = () => {
        setRestartingBot(true);
        router.post('/discord/hooks/restart-bot', {}, {
            preserveScroll: true,
            onFinish: () => {
                setRestartingBot(false);
                setTimeout(() => router.reload({ only: ['botDaemonState'] }), 4500);
            },
        });
    };

    const form = useForm({
        name: '',
        discord_guilds_id: activeGuildId || '',
        event_type: 'member_join',
        action_type: 'send_embed',
        channel_id: '',
        role_id: '',
        webhook_url: '',
        webhook_secret: '',
        clear_webhook_secret: false,
        message_template: '',
        filter_config: {
            keywords: [] as string[],
            match_mode: 'contains' as 'contains' | 'exact' | 'starts_with',
        },
        embed_config: {
            title: '',
            color: '#435ebe',
            footer: '',
            image_url: '',
            thumbnail_mode: 'user_avatar' as 'user_avatar' | 'server_icon' | 'custom' | 'none',
            thumbnail_url: '',
            mention_user: true,
        },
        is_enabled: true,
    });

    const serverOptions = useMemo<CustomSelectOption<string>[]>(
        () => [
            {
                value: '',
                label: tr('Semua Server Aktif', 'All Active Servers'),
                icon: '🌐',
            },
            ...servers.map((s) => ({
                value: s.id,
                label: s.name,
                subtitle: s.id,
                image: s.icon || null,
                icon: !s.icon ? '🏰' : undefined,
                badge: s.is_default ? 'DEFAULT' : undefined,
            })),
        ],
        [servers, locale]
    );

    const serverFilterOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            servers.map((s) => ({
                value: s.id,
                label: s.name,
                subtitle: s.id,
                image: s.icon || null,
                icon: !s.icon ? '🏰' : undefined,
            })),
        [servers]
    );

    const channelOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            (channels || []).map((c) => ({
                value: c.id,
                label: `#${c.name}`,
                subtitle: c.id,
                icon: c.type === 5 ? '📢' : '💬',
            })),
        [channels]
    );

    const roleOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            (roles || []).map((r) => ({
                value: r.id,
                label: `@${r.name}`,
                subtitle: r.id,
                color: r.color || '#5865F2',
            })),
        [roles]
    );

    const eventOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            Object.entries(eventCatalog).map(([key, meta]) => ({
                value: key,
                label: locale === 'en' ? meta.label_en : meta.label_id,
                subtitle: locale === 'en' ? meta.desc_en : meta.desc_id,
                icon: meta.icon,
            })),
        [eventCatalog, locale]
    );

    const actionOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            Object.entries(actionCatalog).map(([key, meta]) => ({
                value: key,
                label: locale === 'en' ? meta.label_en : meta.label_id,
                subtitle: locale === 'en' ? meta.desc_en : meta.desc_id,
                icon: meta.icon,
            })),
        [actionCatalog, locale]
    );

    const selectServerContext = (guildId: string) => {
        router.get('/discord/hooks', { guild_id: guildId }, { preserveState: true, preserveScroll: true });
    };

    const openFromPreset = (preset: 'welcome' | 'farewell' | 'autorole' | 'keyword' | 'webhook') => {
        setEditing(null);
        const defaultChannel = channels?.[0]?.id || '';
        const defaultRole = roles?.[0]?.id || '';

        if (preset === 'welcome') {
            setKeywordsInput('');
            form.setData({
                name: tr('Welcome Member Baru', 'Welcome New Member'),
                discord_guilds_id: activeGuildId || '',
                event_type: 'member_join',
                action_type: 'send_embed',
                channel_id: defaultChannel,
                role_id: '',
                webhook_url: '',
                webhook_secret: '',
                clear_webhook_secret: false,
                message_template: tr(
                    'Halo {user}! Selamat datang di **{server}**! 🎉\nKamu adalah member ke-**{member_count}**. Silakan cek channel peraturan & verifikasi untuk bergabung dengan clan **{clan}**.',
                    'Hey {user}! Welcome to **{server}**! 🎉\nYou are member **#{member_count}**. Please check the rules & verification channel to join **{clan}**.'
                ),
                filter_config: { keywords: [], match_mode: 'contains' },
                embed_config: {
                    title: tr('👋 Selamat Datang, {display_name}!', '👋 Welcome, {display_name}!'),
                    color: '#435ebe',
                    footer: '{server} • Powered by {clan}',
                    image_url: '',
                    thumbnail_mode: 'user_avatar',
                    thumbnail_url: '',
                    mention_user: true,
                },
                is_enabled: true,
            });
        } else if (preset === 'farewell') {
            setKeywordsInput('');
            form.setData({
                name: tr('Log Member Keluar (Farewell)', 'Member Farewell Log'),
                discord_guilds_id: activeGuildId || '',
                event_type: 'member_leave',
                action_type: 'send_embed',
                channel_id: defaultChannel,
                role_id: '',
                webhook_url: '',
                webhook_secret: '',
                clear_webhook_secret: false,
                message_template: tr(
                    '**{display_name}** (`{username}`) telah meninggalkan **{server}**. Sisa member: **{member_count}**.',
                    '**{display_name}** (`{username}`) has left **{server}**. Remaining members: **{member_count}**.'
                ),
                filter_config: { keywords: [], match_mode: 'contains' },
                embed_config: {
                    title: tr('🚪 Member Keluar Server', '🚪 Member Left Server'),
                    color: '#ef4444',
                    footer: 'ID: {user_id} • {timestamp}',
                    image_url: '',
                    thumbnail_mode: 'user_avatar',
                    thumbnail_url: '',
                    mention_user: false,
                },
                is_enabled: true,
            });
        } else if (preset === 'autorole') {
            setKeywordsInput('');
            form.setData({
                name: tr('Auto-Role Member Baru', 'Auto-Role New Member'),
                discord_guilds_id: activeGuildId || '',
                event_type: 'member_join',
                action_type: 'assign_role',
                channel_id: '',
                role_id: defaultRole,
                webhook_url: '',
                webhook_secret: '',
                clear_webhook_secret: false,
                message_template: '',
                filter_config: { keywords: [], match_mode: 'contains' },
                embed_config: {
                    title: '',
                    color: '#10b981',
                    footer: '',
                    image_url: '',
                    thumbnail_mode: 'user_avatar',
                    thumbnail_url: '',
                    mention_user: false,
                },
                is_enabled: true,
            });
        } else if (preset === 'keyword') {
            setKeywordsInput('halo, hi, rules, daftar');
            form.setData({
                name: tr('Auto-Reply Sapaan & Rules', 'Greeting & Rules Auto-Reply'),
                discord_guilds_id: activeGuildId || '',
                event_type: 'message_keyword',
                action_type: 'send_message',
                channel_id: '',
                role_id: '',
                webhook_url: '',
                webhook_secret: '',
                clear_webhook_secret: false,
                message_template: tr(
                    'Halo {user}! 👋 Butuh bantuan daftar clan **{clan}**? Silakan buka tiket di channel verifikasi ya!',
                    'Hi {user}! 👋 Need help joining **{clan}**? Please open a verification ticket!'
                ),
                filter_config: { keywords: ['halo', 'hi', 'rules', 'daftar'], match_mode: 'contains' },
                embed_config: {
                    title: '',
                    color: '#435ebe',
                    footer: '',
                    image_url: '',
                    thumbnail_mode: 'user_avatar',
                    thumbnail_url: '',
                    mention_user: false,
                },
                is_enabled: true,
            });
        } else {
            setKeywordsInput('');
            form.setData({
                name: tr('Outgoing Webhook (n8n / Zapier / API)', 'Outgoing Webhook (n8n / Zapier / API)'),
                discord_guilds_id: activeGuildId || '',
                event_type: 'member_join',
                action_type: 'http_webhook',
                channel_id: '',
                role_id: '',
                webhook_url: '',
                webhook_secret: '',
                clear_webhook_secret: false,
                message_template: '{display_name} ({username}) joined {server} (#{member_count})',
                filter_config: { keywords: [], match_mode: 'contains' },
                embed_config: {
                    title: '',
                    color: '#435ebe',
                    footer: '',
                    image_url: '',
                    thumbnail_mode: 'none',
                    thumbnail_url: '',
                    mention_user: false,
                },
                is_enabled: true,
            });
        }
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (h: HookItem) => {
        setEditing(h);
        const kws = h.filter_config?.keywords || [];
        setKeywordsInput(kws.join(', '));
        form.setData({
            name: h.name,
            discord_guilds_id: h.discord_guilds_id || '',
            event_type: h.event_type,
            action_type: h.action_type,
            channel_id: h.channel_id || '',
            role_id: h.role_id || '',
            webhook_url: h.webhook_url || '',
            webhook_secret: '',
            clear_webhook_secret: false,
            message_template: h.message_template || '',
            filter_config: {
                keywords: kws,
                match_mode: h.filter_config?.match_mode || 'contains',
            },
            embed_config: {
                title: h.embed_config?.title || '',
                color: h.embed_config?.color || '#435ebe',
                footer: h.embed_config?.footer || '',
                image_url: h.embed_config?.image_url || '',
                thumbnail_mode: h.embed_config?.thumbnail_mode || 'user_avatar',
                thumbnail_url: h.embed_config?.thumbnail_url || '',
                mention_user: h.embed_config?.mention_user ?? true,
            },
            is_enabled: h.is_enabled,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const submitHook = (e: React.FormEvent) => {
        e.preventDefault();
        const parsedKeywords = keywordsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

        form.transform((data) => ({
            ...data,
            filter_config: {
                ...data.filter_config,
                keywords: parsedKeywords,
            },
        }));

        if (editing) {
            form.put(`/discord/hooks/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/discord/hooks', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleToggle = (h: HookItem) => {
        router.post(`/discord/hooks/${h.id}/toggle`, {}, { preserveScroll: true });
    };

    const handleTest = (h: HookItem) => {
        setTestingId(h.id);
        router.post(
            `/discord/hooks/${h.id}/test`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setTestingId(null),
            }
        );
    };

    const handleDelete = (h: HookItem) => {
        if (!confirm(tr(`Hapus Event Hook "${h.name}"?`, `Delete Event Hook "${h.name}"?`))) return;
        router.delete(`/discord/hooks/${h.id}`, { preserveScroll: true });
    };

    const handleClearLogs = () => {
        if (!confirm(tr('Bersihkan seluruh riwayat log eksekusi hook?', 'Clear all hook execution logs?'))) return;
        router.delete('/discord/hooks/logs/clear', { preserveScroll: true });
    };

    const insertVar = (v: string) => {
        form.setData('message_template', `${form.data.message_template}${form.data.message_template ? ' ' : ''}${v}`);
    };

    const renderPreviewText = (tpl: string) =>
        (tpl || '')
            .replace(/\{user\}/g, '@CommanderDemo')
            .replace(/\{display_name\}/g, 'Commander Demo')
            .replace(/\{username\}/g, 'commanderdemo')
            .replace(/\{server\}/g, servers.find((s) => s.id === (form.data.discord_guilds_id || activeGuildId))?.name || 'ARIES Server')
            .replace(/\{member_count\}/g, '128')
            .replace(/\{clan\}/g, 'ARIES')
            .replace(/\{channel\}/g, '#welcome')
            .replace(/\{timestamp\}/g, new Date().toLocaleTimeString());

    const activeHooksCount = hooks.filter((h) => h.is_enabled).length;
    const totalTriggers = hooks.reduce((acc, h) => acc + h.trigger_count, 0);
    const failedLogsCount = logs.filter((l) => l.status === 'failed').length;

    return (
        <AppLayout title={tr('Event Hooks & Webhook', 'Event Hooks & Webhooks')}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            ⚡ {tr('Event Hooks, Welcome Bot & Webhooks', 'Event Hooks, Welcome Bot & Webhooks')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {tr(
                                'Otomasi sambutan member baru (Welcome/Farewell), Auto-Role, Auto-Reply Keyword, Audit Log, dan Outgoing HTTP Webhook (HMAC-SHA256).',
                                'Automate member greetings (Welcome/Farewell), Auto-Role, Keyword Auto-Reply, Audit Logs, and Outgoing HTTP Webhooks (HMAC-SHA256).'
                            )}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {servers.length > 0 && (
                            <div className="w-56">
                                <CustomSelect
                                    options={serverFilterOptions}
                                    value={activeGuildId || servers[0]?.id || ''}
                                    onChange={(val: string) => selectServerContext(val)}
                                    placeholder={tr('Pilih Server...', 'Select Server...')}
                                    size="sm"
                                    searchable={servers.length > 4}
                                />
                            </div>
                        )}
                        {hasFeature ? (
                            <button
                                type="button"
                                onClick={() => openFromPreset('welcome')}
                                className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-semibold shadow-sm"
                            >
                                + {tr('Buat Event Hook', 'Create Event Hook')}
                            </button>
                        ) : (
                            <Link
                                href="/billing"
                                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow-sm"
                            >
                                🔒 {tr('Upgrade ke Pro', 'Upgrade to Pro')}
                            </Link>
                        )}
                    </div>
                </div>

                {/* Bot Daemon Status / Stale Code Warning Banner */}
                {botDaemonState && (!botDaemonState.running || botDaemonState.needs_restart) && (
                    <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                        <div className="space-y-0.5">
                            <p className="font-bold">
                                ⚠️{' '}
                                {!botDaemonState.running
                                    ? tr(
                                          'Bot Daemon sedang OFFLINE — Event Hooks real-time belum mendengarkan server Discord!',
                                          'Bot Daemon is OFFLINE — Real-time Event Hooks are not listening yet!'
                                      )
                                    : tr(
                                          `Bot Daemon (PID ${botDaemonState.pid || '-'}) masih menjalankan versi kode lama sebelum update Event Hooks!`,
                                          `Bot Daemon (PID ${botDaemonState.pid || '-'}) is running an older code build before Event Hooks!`
                                      )}
                            </p>
                            <p className="text-[11px] opacity-90">
                                {tr(
                                    'Klik tombol "Restart Bot Sekarang" di samping agar bot langsung memuat listener Event Hooks real-time (dan pastikan "Message Content Intent" & "Server Members Intent" aktif di Discord Developer Portal).',
                                    'Click "Restart Bot Now" so the bot reloads with live Event Hook listeners (and ensure "Message Content Intent" & "Server Members Intent" are enabled in Discord Developer Portal).'
                                )}
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={restartingBot}
                            onClick={handleRestartBot}
                            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0 disabled:opacity-50 shadow-sm"
                        >
                            {restartingBot
                                ? `⏳ ${tr('Me-restart Bot...', 'Restarting Bot...')}`
                                : `🔄 ${tr('Restart Bot Sekarang', 'Restart Bot Now')}`}
                        </button>
                    </div>
                )}

                {/* Feature Lock Notice */}
                {!hasFeature && (
                    <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                        <span>
                            🔒{' '}
                            {tr(
                                'Paket saat ini belum mencakup fitur Welcome Bot & Event Hooks. Upgrade ke paket Pro atau Enterprise di halaman Billing untuk mengaktifkan.',
                                'Your current plan does not include Welcome Bot & Event Hooks. Upgrade to Pro or Enterprise on Billing to unlock.'
                            )}
                        </span>
                        <Link href="/billing" className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold shrink-0">
                            {tr('Lihat Paket →', 'View Plans →')}
                        </Link>
                    </div>
                )}

                {/* Quick-Start 1-Click Presets */}
                {hasFeature && (
                    <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-2.5">
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                            ✨ {tr('Template Cepat 1-Klik:', '1-Click Quick-Start Templates:')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => openFromPreset('welcome')}
                                className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-semibold"
                            >
                                👋 {tr('Welcome Member Embed', 'Welcome Member Embed')}
                            </button>
                            <button
                                type="button"
                                onClick={() => openFromPreset('farewell')}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                            >
                                🚪 {tr('Farewell Log', 'Farewell Log')}
                            </button>
                            <button
                                type="button"
                                onClick={() => openFromPreset('autorole')}
                                className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                            >
                                🏷️ {tr('Auto-Role Member Baru', 'Auto-Role New Member')}
                            </button>
                            <button
                                type="button"
                                onClick={() => openFromPreset('keyword')}
                                className="px-3 py-1.5 rounded-lg border border-sky-200 dark:border-sky-900/50 bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs font-semibold"
                            >
                                💬 {tr('Auto-Reply Keyword', 'Keyword Auto-Reply')}
                            </button>
                            <button
                                type="button"
                                onClick={() => openFromPreset('webhook')}
                                className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 text-amber-800 dark:text-amber-300 text-xs font-semibold"
                            >
                                🔗 {tr('Outgoing HTTP Webhook', 'Outgoing HTTP Webhook')}
                            </button>
                        </div>
                    </div>
                )}

                {/* Compact KPI Row */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500">{tr('Total Hook', 'Total Hooks')}</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{hooks.length}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500">{tr('Hook Aktif', 'Active Hooks')}</p>
                        <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{activeHooksCount}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500">{tr('Total Eksekusi', 'Total Executions')}</p>
                        <p className="text-2xl font-bold text-[#435ebe] dark:text-blue-400 mt-1">{totalTriggers}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs text-gray-500">{tr('Log Gagal Terbaru', 'Recent Failed Logs')}</p>
                        <p className={`text-2xl font-bold mt-1 ${failedLogsCount > 0 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>
                            {failedLogsCount}
                        </p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="inline-flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                    <button
                        type="button"
                        onClick={() => setActiveTab('hooks')}
                        className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                            activeTab === 'hooks'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        ⚡ {tr('Daftar Event Hooks', 'Event Hooks')} ({hooks.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('logs')}
                        className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                            activeTab === 'logs'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        📜 {tr('Riwayat Eksekusi & Delivery Log', 'Execution & Delivery Logs')} ({logs.length})
                    </button>
                </div>

                {/* TAB 1: HOOKS TABLE */}
                {activeTab === 'hooks' && (
                    <DataTable
                        data={hooks}
                        rowKey={(h) => h.id}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50]}
                        searchPlaceholder={tr('Cari nama hook, event, aksi, atau URL...', 'Search hook name, event, action, or URL...')}
                        searchableText={(h) => `${h.name} ${h.event_type} ${h.action_type} ${h.webhook_url || ''} ${h.message_template}`}
                        emptyMessage={tr(
                            'Belum ada Event Hook. Klik salah satu Template Cepat 1-Klik di atas (mis. "Welcome Member Embed") untuk memulai!',
                            'No Event Hooks yet. Click a 1-Click Quick-Start Template above (e.g. "Welcome Member Embed") to get started!'
                        )}
                        columns={[
                            {
                                key: 'name',
                                header: tr('Nama Hook & Event', 'Hook Name & Event'),
                                sortable: true,
                                render: (h) => {
                                    const ev = eventCatalog[h.event_type];
                                    const srv = servers.find((s) => s.id === h.discord_guilds_id);
                                    return (
                                        <div>
                                            <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                                <span>{ev?.icon || '⚡'}</span>
                                                <span>{h.name}</span>
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                {locale === 'en' ? ev?.label_en || h.event_type : ev?.label_id || h.event_type}
                                                {' • '}
                                                <span className="font-medium text-gray-600 dark:text-gray-300">
                                                    {srv ? `🏰 ${srv.name}` : `🌐 ${tr('Semua Server', 'All Servers')}`}
                                                </span>
                                            </p>
                                            {h.event_type === 'message_keyword' && (
                                                <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
                                                    🔑 {tr('Kata kunci', 'Keywords')}:{' '}
                                                    {h.filter_config?.keywords && h.filter_config.keywords.length > 0 ? (
                                                        <span className="font-mono">
                                                            {h.filter_config.keywords.join(', ')} ({h.filter_config.match_mode || 'contains'})
                                                        </span>
                                                    ) : (
                                                        <span className="text-red-500 font-semibold">
                                                            {tr('KOSONG — isi kata kunci agar hook bisa terpicu!', 'EMPTY — add keywords so this hook can trigger!')}
                                                        </span>
                                                    )}
                                                </p>
                                            )}
                                            {h.last_error && (
                                                <p className="text-[11px] text-red-500 mt-0.5 truncate max-w-md" title={h.last_error}>
                                                    ⚠ {h.last_error}
                                                </p>
                                            )}
                                        </div>
                                    );
                                },
                            },
                            {
                                key: 'action',
                                header: tr('Aksi & Target', 'Action & Target'),
                                render: (h) => {
                                    const act = actionCatalog[h.action_type];
                                    const ch = channels?.find((c) => c.id === h.channel_id);
                                    const rl = roles?.find((r) => r.id === h.role_id);
                                    return (
                                        <div className="text-xs">
                                            <p className="font-semibold text-gray-800 dark:text-gray-200">
                                                {act?.icon} {locale === 'en' ? act?.label_en || h.action_type : act?.label_id || h.action_type}
                                            </p>
                                            <p className="text-[11px] font-mono text-gray-400 truncate max-w-xs mt-0.5">
                                                {h.action_type === 'http_webhook'
                                                    ? h.webhook_url || '—'
                                                    : h.action_type === 'assign_role'
                                                    ? rl
                                                        ? `@${rl.name}`
                                                        : h.role_id || '—'
                                                    : h.action_type === 'send_dm'
                                                    ? 'Direct Message (DM)'
                                                    : ch
                                                    ? `#${ch.name}`
                                                    : h.channel_id
                                                    ? `#${h.channel_id}`
                                                    : tr('Channel asal pesan', 'Trigger channel')}
                                            </p>
                                        </div>
                                    );
                                },
                            },
                            {
                                key: 'trigger_count',
                                header: tr('Terpicu', 'Triggers'),
                                sortable: true,
                                render: (h) => (
                                    <div className="text-xs">
                                        <p className="font-bold text-gray-900 dark:text-white">{h.trigger_count}x</p>
                                        <p className="text-[11px] text-gray-400">
                                            {h.last_triggered_at
                                                ? new Date(h.last_triggered_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID')
                                                : tr('Belum pernah', 'Never')}
                                        </p>
                                    </div>
                                ),
                            },
                            {
                                key: 'is_enabled',
                                header: 'Status',
                                sortable: true,
                                sortValue: (h) => (h.is_enabled ? 1 : 0),
                                render: (h) => (
                                    <button
                                        type="button"
                                        onClick={() => handleToggle(h)}
                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                                            h.is_enabled
                                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400'
                                                : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
                                        }`}
                                    >
                                        {h.is_enabled ? `● ${tr('Aktif', 'Active')}` : `○ ${tr('Nonaktif', 'Paused')}`}
                                    </button>
                                ),
                            },
                            {
                                key: 'actions',
                                header: tr('Aksi', 'Actions'),
                                align: 'right',
                                render: (h) => (
                                    <div className="inline-flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={testingId === h.id}
                                            onClick={() => handleTest(h)}
                                            className="px-2.5 py-1.5 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe]/20 text-[#435ebe] dark:text-blue-300 text-xs font-semibold disabled:opacity-50"
                                            title={tr('Jalankan tes simulasi langsung', 'Fire a live test right now')}
                                        >
                                            {testingId === h.id ? '⏳...' : `🧪 ${tr('Test', 'Test')}`}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEdit(h)}
                                            className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200"
                                        >
                                            {tr('Ubah', 'Edit')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(h)}
                                            className="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs"
                                        >
                                            🗑️
                                        </button>
                                    </div>
                                ),
                            },
                        ]}
                    />
                )}

                {/* TAB 2: EXECUTION LOGS TABLE */}
                {activeTab === 'logs' && (
                    <DataTable
                        data={logs}
                        rowKey={(l) => l.id}
                        defaultPerPage={15}
                        perPageOptions={[10, 15, 25, 50]}
                        searchPlaceholder={tr('Cari nama hook, event, target, atau hasil...', 'Search hook name, event, target, or summary...')}
                        searchableText={(l) => `${l.hook_name} ${l.event_type} ${l.action_type} ${l.target || ''} ${l.summary || ''} ${l.status}`}
                        emptyMessage={tr('Belum ada log eksekusi Event Hook.', 'No Event Hook execution logs yet.')}
                        toolbarRight={
                            logs.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={handleClearLogs}
                                    className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold"
                                >
                                    🗑️ {tr('Bersihkan Log', 'Clear Logs')}
                                </button>
                            ) : null
                        }
                        columns={[
                            {
                                key: 'created_at',
                                header: tr('Waktu', 'Time'),
                                sortable: true,
                                render: (l) => (
                                    <span className="text-xs text-gray-500 whitespace-nowrap">
                                        {l.created_at ? new Date(l.created_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID') : '-'}
                                    </span>
                                ),
                            },
                            {
                                key: 'hook_name',
                                header: 'Hook / Event',
                                render: (l) => (
                                    <div>
                                        <p className="text-xs font-bold text-gray-900 dark:text-white">{l.hook_name}</p>
                                        <p className="text-[11px] font-mono text-gray-400">
                                            {l.event_type} → {l.action_type}
                                        </p>
                                    </div>
                                ),
                            },
                            {
                                key: 'status',
                                header: 'Status',
                                sortable: true,
                                render: (l) => (
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                l.status === 'success'
                                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                                    : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                            }`}
                                        >
                                            {l.status}
                                        </span>
                                        {l.http_status && (
                                            <span className="text-[10px] font-mono text-gray-500">HTTP {l.http_status}</span>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                key: 'summary',
                                header: tr('Ringkasan & Target', 'Summary & Target'),
                                render: (l) => (
                                    <div className="max-w-md">
                                        <p className="text-xs text-gray-800 dark:text-gray-200 break-words">{l.summary}</p>
                                        {l.target && <p className="text-[11px] font-mono text-gray-400 truncate">{l.target}</p>}
                                    </div>
                                ),
                            },
                            {
                                key: 'duration_ms',
                                header: tr('Durasi', 'Latency'),
                                align: 'right',
                                render: (l) => (
                                    <span className="font-mono text-xs text-gray-500">
                                        {l.duration_ms !== null && l.duration_ms !== undefined ? `${l.duration_ms}ms` : '—'}
                                    </span>
                                ),
                            },
                        ]}
                    />
                )}
            </div>

            {/* ═════════ CREATE / EDIT EVENT HOOK MODAL ═════════ */}
            {modalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
                    onClick={() => setModalOpen(false)}
                >
                    <div
                        className="w-full max-w-3xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                {editing
                                    ? `✏️ ${tr('Edit Event Hook', 'Edit Event Hook')}: ${editing.name}`
                                    : `⚡ ${tr('Buat Event Hook / Webhook Baru', 'Create Event Hook / Webhook')}`}
                            </h2>
                            <button type="button" onClick={() => setModalOpen(false)} className="text-gray-400">
                                ✕
                            </button>
                        </div>

                        <form onSubmit={submitHook} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Hook *', 'Hook Name *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.name}
                                        onChange={(e) => form.setData('name', e.target.value)}
                                        placeholder={tr('Contoh: Welcome Member Baru', 'e.g. Welcome New Member')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <CustomSelect
                                        label={tr('Cakupan Server Discord', 'Target Discord Server')}
                                        options={serverOptions}
                                        value={form.data.discord_guilds_id}
                                        onChange={(val: string) => form.setData('discord_guilds_id', val)}
                                        size="md"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <CustomSelect
                                    label={tr('1. Ketika Event Ini Terjadi (Trigger) *', '1. When This Event Fires (Trigger) *')}
                                    options={eventOptions}
                                    value={form.data.event_type}
                                    onChange={(val: string) => form.setData('event_type', val)}
                                    searchable
                                    size="md"
                                />
                                <CustomSelect
                                    label={tr('2. Jalankan Aksi Ini (Action) *', '2. Execute This Action *')}
                                    options={actionOptions}
                                    value={form.data.action_type}
                                    onChange={(val: string) => form.setData('action_type', val)}
                                    searchable
                                    size="md"
                                />
                            </div>

                            {/* Keyword Filter (for message_keyword) */}
                            {form.data.event_type === 'message_keyword' && (
                                <div className="p-3.5 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50 grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="sm:col-span-2">
                                        <label className="block text-xs font-semibold text-sky-900 dark:text-sky-200 mb-1">
                                            💬 {tr('Kata Kunci Pemicu (pisahkan koma) *', 'Trigger Keywords (comma-separated) *')}
                                        </label>
                                        <input
                                            type="text"
                                            value={keywordsInput}
                                            onChange={(e) => setKeywordsInput(e.target.value)}
                                            placeholder="halo, hi, rules, daftar"
                                            className="w-full px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-sky-900 dark:text-sky-200 mb-1">
                                            {tr('Mode Pencocokan', 'Match Mode')}
                                        </label>
                                        <select
                                            value={form.data.filter_config.match_mode}
                                            onChange={(e) =>
                                                form.setData('filter_config', {
                                                    ...form.data.filter_config,
                                                    match_mode: e.target.value as any,
                                                })
                                            }
                                            className="w-full px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
                                        >
                                            <option value="contains">{tr('Mengandung kata (Contains)', 'Contains')}</option>
                                            <option value="exact">{tr('Sama persis (Exact)', 'Exact Match')}</option>
                                            <option value="starts_with">{tr('Diawali kata (Starts With)', 'Starts With')}</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Action Target Controls */}
                            {(form.data.action_type === 'send_embed' || form.data.action_type === 'send_message') && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <CustomSelect
                                        label={tr('Channel Target Discord', 'Target Discord Channel')}
                                        options={channelOptions}
                                        value={form.data.channel_id}
                                        onChange={(val: string) => form.setData('channel_id', val)}
                                        placeholder={
                                            form.data.event_type === 'message_keyword'
                                                ? tr('Kosongkan = balas di channel asal pesan', 'Empty = reply in originating channel')
                                                : tr('Pilih channel teks...', 'Select text channel...')
                                        }
                                        searchable
                                        clearable
                                    />
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            {tr('Atau Isi Channel ID Manual', 'Or Enter Channel ID Manually')}
                                        </label>
                                        <input
                                            type="text"
                                            value={form.data.channel_id}
                                            onChange={(e) => form.setData('channel_id', e.target.value)}
                                            placeholder="123456789012345678"
                                            className="w-full px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                        />
                                    </div>
                                </div>
                            )}

                            {form.data.action_type === 'assign_role' && (
                                <CustomSelect
                                    label={tr('Role Discord yang Diberikan Otomatis *', 'Discord Role to Auto-Assign *')}
                                    options={roleOptions}
                                    value={form.data.role_id}
                                    onChange={(val: string) => form.setData('role_id', val)}
                                    placeholder={tr('Pilih role Discord...', 'Select Discord role...')}
                                    searchable
                                />
                            )}

                            {form.data.action_type === 'http_webhook' && (
                                <div className="p-4 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 space-y-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            🔗 {tr('Outgoing Webhook Endpoint URL *', 'Outgoing Webhook Endpoint URL *')}
                                        </label>
                                        <input
                                            type="url"
                                            required
                                            value={form.data.webhook_url}
                                            onChange={(e) => form.setData('webhook_url', e.target.value)}
                                            placeholder="https://n8n.domain.com/webhook/... atau https://discord.com/api/webhooks/..."
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            🔐 {tr('HMAC-SHA256 Signing Secret (Opsional — header X-ARIES-Signature)', 'HMAC-SHA256 Signing Secret (Optional — X-ARIES-Signature header)')}
                                            {editing?.has_webhook_secret && (
                                                <span className="ml-1.5 text-emerald-600">({editing.webhook_secret_preview})</span>
                                            )}
                                        </label>
                                        <input
                                            type="password"
                                            value={form.data.webhook_secret}
                                            onChange={(e) => form.setData('webhook_secret', e.target.value)}
                                            placeholder={
                                                editing?.has_webhook_secret
                                                    ? tr('Kosongkan jika tidak ganti secret', 'Leave blank to keep existing secret')
                                                    : 'whsec_...'
                                            }
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Rich Embed Config + Live Preview */}
                            {form.data.action_type === 'send_embed' && (
                                <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                {tr('Judul Embed', 'Embed Title')}
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.embed_config.title}
                                                onChange={(e) =>
                                                    form.setData('embed_config', { ...form.data.embed_config, title: e.target.value })
                                                }
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                {tr('Warna Garis Embed', 'Embed Accent Color')}
                                            </label>
                                            <input
                                                type="color"
                                                value={form.data.embed_config.color}
                                                onChange={(e) =>
                                                    form.setData('embed_config', { ...form.data.embed_config, color: e.target.value })
                                                }
                                                className="w-full h-9 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 p-1 cursor-pointer"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                Thumbnail
                                            </label>
                                            <select
                                                value={form.data.embed_config.thumbnail_mode}
                                                onChange={(e) =>
                                                    form.setData('embed_config', {
                                                        ...form.data.embed_config,
                                                        thumbnail_mode: e.target.value as any,
                                                    })
                                                }
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            >
                                                <option value="user_avatar">👤 {tr('Avatar Member', 'Member Avatar')}</option>
                                                <option value="server_icon">🏰 {tr('Ikon Server', 'Server Icon')}</option>
                                                <option value="custom">🖼️ Custom URL</option>
                                                <option value="none">{tr('Tanpa Thumbnail', 'None')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                Footer
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.embed_config.footer}
                                                onChange={(e) =>
                                                    form.setData('embed_config', { ...form.data.embed_config, footer: e.target.value })
                                                }
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                {tr('Banner Image URL (opsional)', 'Banner Image URL (optional)')}
                                            </label>
                                            <input
                                                type="url"
                                                value={form.data.embed_config.image_url}
                                                onChange={(e) =>
                                                    form.setData('embed_config', { ...form.data.embed_config, image_url: e.target.value })
                                                }
                                                placeholder="https://..."
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                            />
                                        </div>
                                    </div>

                                    <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={form.data.embed_config.mention_user}
                                            onChange={(e) =>
                                                form.setData('embed_config', { ...form.data.embed_config, mention_user: e.target.checked })
                                            }
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        {tr('Tag / mention {user} di atas embed supaya member mendapat notifikasi', 'Mention {user} above the embed so the member gets pinged')}
                                    </label>
                                </div>
                            )}

                            {/* Message Template + Clickable Variables */}
                            {form.data.action_type !== 'assign_role' && (
                                <div className="space-y-2">
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        {tr('Template Pesan / Deskripsi Embed', 'Message / Embed Description Template')}
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={form.data.message_template}
                                        onChange={(e) => form.setData('message_template', e.target.value)}
                                        placeholder={tr('Halo {user}! Selamat datang di {server}...', 'Hey {user}! Welcome to {server}...')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                    />
                                    <div className="flex flex-wrap items-center gap-1">
                                        <span className="text-[10px] text-gray-400 mr-1">{tr('Klik untuk sisipkan:', 'Click to insert:')}</span>
                                        {TEMPLATE_VARS.map((v) => (
                                            <button
                                                key={v}
                                                type="button"
                                                onClick={() => insertVar(v)}
                                                className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-[#435ebe]/15 hover:text-[#435ebe] text-[10px] font-mono text-gray-600 dark:text-gray-300"
                                            >
                                                {v}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Live Discord Embed Preview */}
                            {form.data.action_type === 'send_embed' && (
                                <div className="p-4 rounded-lg bg-[#313338] text-gray-100 space-y-2">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                        👀 {tr('Live Preview di Discord', 'Live Discord Preview')}
                                    </p>
                                    {form.data.embed_config.mention_user && (
                                        <p className="text-xs text-[#c9cdfb] font-medium">@CommanderDemo</p>
                                    )}
                                    <div
                                        className="rounded bg-[#2b2d31] p-3.5 border-l-4 flex items-start justify-between gap-3"
                                        style={{ borderLeftColor: form.data.embed_config.color || '#435ebe' }}
                                    >
                                        <div className="space-y-1 min-w-0 flex-1">
                                            <p className="text-sm font-bold text-white">
                                                {renderPreviewText(form.data.embed_config.title || form.data.name)}
                                            </p>
                                            <p className="text-xs text-gray-300 whitespace-pre-wrap leading-relaxed">
                                                {renderPreviewText(form.data.message_template)}
                                            </p>
                                            {form.data.embed_config.footer && (
                                                <p className="text-[10px] text-gray-400 pt-1">
                                                    {renderPreviewText(form.data.embed_config.footer)}
                                                </p>
                                            )}
                                        </div>
                                        {form.data.embed_config.thumbnail_mode !== 'none' && (
                                            <div className="w-12 h-12 rounded-full bg-[#5865F2] flex items-center justify-center text-lg shrink-0">
                                                👤
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.data.is_enabled}
                                    onChange={(e) => form.setData('is_enabled', e.target.checked)}
                                    className="rounded border-gray-300 text-[#435ebe]"
                                />
                                {tr('Hook Aktif (langsung dengarkan event secara real-time)', 'Hook Enabled (listen to events in real time)')}
                            </label>

                            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="px-5 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {form.processing
                                        ? tr('Menyimpan...', 'Saving...')
                                        : editing
                                        ? tr('Simpan Perubahan', 'Save Changes')
                                        : tr('Simpan & Aktifkan Hook', 'Save & Enable Hook')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
