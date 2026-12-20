import React, { useMemo, useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import HookFormModal, { HookFormData } from '../../components/discord/HookFormModal';
import CustomEventModal, { CustomEventItem } from '../../components/discord/CustomEventModal';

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
    managed?: boolean;
}

interface MemberItem {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    isBot?: boolean;
}

interface EmojiItem {
    id: string;
    name: string;
    animated: boolean;
    url: string;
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
    is_custom?: boolean;
    trigger_mode?: 'webhook' | 'schedule' | 'manual';
    custom_event_id?: string;
}

interface GuildResourceBundle {
    channels: ChannelItem[];
    voiceChannels: ChannelItem[];
    roles: RoleItem[];
    members?: MemberItem[];
    emojis?: EmojiItem[];
    error?: string | null;
}

interface Props {
    hooks: HookItem[];
    logs: HookLogItem[];
    customEvents?: CustomEventItem[];
    servers: ServerItem[];
    activeGuildId?: string | null;
    guildResources?: Record<string, GuildResourceBundle>;
    channels?: ChannelItem[];
    voiceChannels?: ChannelItem[];
    roles?: RoleItem[];
    discordError?: string | null;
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
    schedulerStatus?: {
        active: boolean;
        last_tick_at?: string | null;
        last_tick_ago_sec?: number | null;
        source?: string | null;
        server_time_wib: string;
        server_date_wib: string;
        server_time_utc: string;
        checked_events: number;
        last_error?: string | null;
    };
}

export default function DiscordHooks({
    hooks,
    logs,
    customEvents = [],
    servers,
    activeGuildId,
    guildResources,
    channels,
    voiceChannels,
    roles,
    discordError = null,
    eventCatalog,
    actionCatalog,
    hasFeature,
    botDaemonState,
    schedulerStatus,
}: Props) {
    const { tr, locale } = useLanguage();
    const [activeTab, setActiveTab] = useState<'hooks' | 'custom_events' | 'logs'>('hooks');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<HookItem | null>(null);
    const [customEventModalOpen, setCustomEventModalOpen] = useState(false);
    const [editingCustomEvent, setEditingCustomEvent] = useState<CustomEventItem | null>(null);
    const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);
    const [triggeringCustomId, setTriggeringCustomId] = useState<string | null>(null);
    const [runningScheduler, setRunningScheduler] = useState(false);
    const [testingId, setTestingId] = useState<string | null>(null);
    const [restartingBot, setRestartingBot] = useState(false);

    const handleRestartBot = () => {
        setRestartingBot(true);
        router.post('/discord/hooks/restart-bot', {}, {
            preserveScroll: true,
            onFinish: () => {
                setRestartingBot(false);
                setTimeout(() => router.reload({ only: ['botDaemonState', 'schedulerStatus'] }), 4500);
            },
        });
    };

    const handleRunScheduledNow = () => {
        setRunningScheduler(true);
        router.post('/discord/hooks/custom-events/run-scheduled', {}, {
            preserveScroll: true,
            onFinish: () => setRunningScheduler(false),
        });
    };

    const form = useForm<HookFormData>({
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
            source_channel_id: '',
            emoji: '',
            message_id: '',
            voice_channel_id: '',
            trigger_role_id: '',
            attachment_type: 'any' as 'any' | 'image',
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

    const selectServerContext = (guildId: string) => {
        router.get('/discord/hooks', { guild_id: guildId }, { preserveScroll: true });
    };

    const reloadDiscordResources = () => {
        router.get(
            '/discord/hooks',
            { ...(activeGuildId ? { guild_id: activeGuildId } : {}), refresh: 1 },
            {
                only: ['guildResources', 'channels', 'voiceChannels', 'roles', 'discordError', 'servers', 'activeGuildId'],
                preserveState: true,
                preserveScroll: true,
            }
        );
    };

    const applyPresetToForm = (preset: 'welcome' | 'farewell' | 'autorole' | 'keyword' | 'webhook') => {
        const defaultChannel = channels?.[0]?.id || '';
        const defaultRole = roles?.[0]?.id || '';

        if (preset === 'welcome') {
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
    };

    const openFromPreset = (preset: 'welcome' | 'farewell' | 'autorole' | 'keyword' | 'webhook') => {
        setEditing(null);
        applyPresetToForm(preset);
        setModalOpen(true);
    };

    const openEdit = (h: HookItem) => {
        setEditing(h);
        const kws = h.filter_config?.keywords || [];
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
                source_channel_id: (h.filter_config as any)?.source_channel_id || '',
                emoji: (h.filter_config as any)?.emoji || '',
                message_id: (h.filter_config as any)?.message_id || '',
                voice_channel_id: (h.filter_config as any)?.voice_channel_id || '',
                trigger_role_id: (h.filter_config as any)?.trigger_role_id || '',
                attachment_type: (h.filter_config as any)?.attachment_type || 'any',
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

    const submitHook = (parsedKeywords: string[]) => {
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

    const openHookForCustomEvent = (ce: CustomEventItem) => {
        setEditing(null);
        const defaultChannel = channels?.[0]?.id || '';
        form.setData({
            name: `${ce.name} → Discord`,
            discord_guilds_id: activeGuildId || '',
            event_type: ce.full_event_type,
            action_type: 'send_embed',
            channel_id: defaultChannel,
            role_id: '',
            webhook_url: '',
            webhook_secret: '',
            clear_webhook_secret: false,
            message_template: '{message}',
            filter_config: {
                keywords: [],
                match_mode: 'contains',
                source_channel_id: '',
                emoji: '',
                message_id: '',
                voice_channel_id: '',
                trigger_role_id: '',
                attachment_type: 'any',
            },
            embed_config: {
                title: `${ce.icon || '⚡'} ${ce.name}`,
                color: '#435ebe',
                footer: '{server} • {timestamp}',
                image_url: '',
                thumbnail_mode: 'server_icon',
                thumbnail_url: '',
                mention_user: false,
            },
            is_enabled: true,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleCopyTriggerUrl = (ce: CustomEventItem) => {
        navigator.clipboard?.writeText(ce.trigger_url);
        setCopiedUrlId(ce.id);
        setTimeout(() => setCopiedUrlId(null), 2000);
    };

    const handleTriggerCustomEvent = (ce: CustomEventItem) => {
        setTriggeringCustomId(ce.id);
        router.post(
            `/discord/hooks/custom-events/${ce.id}/trigger`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setTriggeringCustomId(null),
            }
        );
    };

    const handleDeleteCustomEvent = (ce: CustomEventItem) => {
        if (!confirm(tr(`Hapus Custom Event "${ce.name}"?`, `Delete Custom Event "${ce.name}"?`))) return;
        router.delete(`/discord/hooks/custom-events/${ce.id}`, { preserveScroll: true });
    };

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
                            <>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingCustomEvent(null);
                                        setCustomEventModalOpen(true);
                                    }}
                                    className="px-3.5 py-2 rounded-lg border border-[#435ebe]/40 bg-[#435ebe]/10 hover:bg-[#435ebe]/20 text-[#435ebe] dark:text-indigo-300 text-sm font-semibold"
                                >
                                    ✨ {tr('Buat Event Sendiri', 'Create Custom Event')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openFromPreset('welcome')}
                                    className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-semibold shadow-sm"
                                >
                                    + {tr('Buat Event Hook', 'Create Event Hook')}
                                </button>
                            </>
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
                <div className="inline-flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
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
                        onClick={() => setActiveTab('custom_events')}
                        className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                            activeTab === 'custom_events'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        ✨ {tr('Event Buatan Sendiri', 'Custom Events')} ({customEvents.length})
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

                {/* TAB: CUSTOM EVENTS */}
                {activeTab === 'custom_events' && (
                    <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-gradient-to-r from-[#435ebe]/10 via-indigo-500/5 to-purple-500/10 border border-[#435ebe]/20 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-bold text-gray-900 dark:text-white">
                                    ✨ {tr('Event Pemicu Buatan Sendiri (Webhook, Jadwal Cron & Manual)', 'Custom Trigger Events (Webhook, Scheduled Cron & Manual)')}
                                </p>
                                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                                    {tr(
                                        'Buat event sesukamu — bisa dipicu lewat HTTP POST URL (n8n, Zapier, website, game), berjalan otomatis sesuai jadwal, atau 1-klik tombol Trigger.',
                                        'Create your own events — fire via HTTP POST URL (n8n, Zapier, web, game), run automatically on a cron schedule, or trigger with 1 click.'
                                    )}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingCustomEvent(null);
                                    setCustomEventModalOpen(true);
                                }}
                                className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm"
                            >
                                + {tr('Buat Event Sendiri', 'Create Custom Event')}
                            </button>
                        </div>

                        {/* Live Scheduler Diagnostics & Server Clock Bar */}
                        {schedulerStatus && (
                            <div
                                className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                                    schedulerStatus.active
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200'
                                        : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                                }`}
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold">
                                            {schedulerStatus.active
                                                ? tr(
                                                      `✅ Scheduler Aktif (cek ${schedulerStatus.last_tick_ago_sec ?? 0} dtk lalu)`,
                                                      `✅ Scheduler Active (ticked ${schedulerStatus.last_tick_ago_sec ?? 0}s ago)`
                                                  )
                                                : tr(
                                                      '⚠️ Scheduler belum berjalan di Bot Daemon — klik "Restart Bot Sekarang" di atas',
                                                      '⚠️ Scheduler is not ticking in Bot Daemon yet — click "Restart Bot Now" above'
                                                  )}
                                        </span>
                                        {schedulerStatus.source && schedulerStatus.active && (
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                                                {schedulerStatus.source}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3 flex-wrap text-[11px] opacity-90">
                                        <span>
                                            🕒 {tr('Jam Server:', 'Server Time:')}{' '}
                                            <strong>{schedulerStatus.server_time_wib} WIB</strong> ({schedulerStatus.server_time_utc} UTC)
                                        </span>
                                        <span>• {tr(`${schedulerStatus.checked_events} jadwal aktif diperiksa`, `${schedulerStatus.checked_events} active schedule(s) checked`)}</span>
                                    </div>
                                    {schedulerStatus.last_error && (
                                        <p className="text-[11px] font-semibold text-red-700 dark:text-red-300 truncate">
                                            ❌ {tr('Error Scheduler terakhir:', 'Last Scheduler error:')} {schedulerStatus.last_error}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    disabled={runningScheduler}
                                    onClick={handleRunScheduledNow}
                                    className="px-3.5 py-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 hover:border-[#435ebe] text-gray-800 dark:text-gray-100 font-semibold text-xs shrink-0 disabled:opacity-50 shadow-2xs"
                                >
                                    {runningScheduler
                                        ? `⏳ ${tr('Mengecek...', 'Checking...')}`
                                        : `⏰ ${tr('Cek Jadwal Sekarang', 'Check Schedules Now')}`}
                                </button>
                            </div>
                        )}

                        {customEvents.length === 0 ? (
                            <div className="p-10 rounded-xl bg-white dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-700 text-center space-y-2">
                                <div className="text-3xl">✨</div>
                                <p className="text-sm font-bold text-gray-800 dark:text-white">
                                    {tr('Belum ada Custom Event', 'No Custom Events yet')}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                                    {tr(
                                        'Contoh: buat jadwal "Pengingat Clan War Setiap Sabtu 20:00" atau incoming webhook "Donasi Masuk / YouTube Live".',
                                        'Example: create a "Saturday 20:00 Clan War Reminder" schedule or an incoming "YouTube Live / Donation" webhook.'
                                    )}
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {customEvents.map((ce) => {
                                    const attachedAll = hooks.filter((h) => h.event_type === ce.full_event_type);
                                    const attachedActive = attachedAll.filter((h) => h.is_enabled);
                                    const hookErrors = attachedAll.filter((h) => h.last_error);
                                    const tzShort =
                                        ce.schedule_timezone === 'Asia/Jakarta'
                                            ? 'WIB'
                                            : ce.schedule_timezone === 'Asia/Makassar'
                                            ? 'WITA'
                                            : ce.schedule_timezone === 'Asia/Jayapura'
                                            ? 'WIT'
                                            : 'UTC';

                                    return (
                                    <div
                                        key={ce.id}
                                        className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3 shadow-2xs"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                <span className="w-10 h-10 rounded-xl bg-[#435ebe]/10 flex items-center justify-center text-lg shrink-0">
                                                    {ce.icon || '⚡'}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{ce.name}</p>
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                                                            {ce.trigger_mode === 'schedule'
                                                                ? `⏰ ${ce.schedule_cron} (${tzShort})`
                                                                : ce.trigger_mode === 'manual'
                                                                ? '🖱️ MANUAL'
                                                                : '🔗 WEBHOOK'}
                                                        </span>
                                                        {!ce.is_enabled && (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                                                                ⏸️ {tr('Nonaktif', 'Disabled')}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] font-mono text-gray-400 mt-0.5">{ce.full_event_type}</p>
                                                    {ce.trigger_mode === 'schedule' && ce.next_run_local && (
                                                        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 mt-0.5">
                                                            ⏭️ {tr('Berikutnya:', 'Next run:')} {ce.next_run_local}
                                                        </p>
                                                    )}
                                                    {ce.description && (
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{ce.description}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-xs font-mono text-gray-400 shrink-0">{ce.trigger_count}×</span>
                                        </div>

                                        {ce.trigger_mode === 'webhook' && (
                                            <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                                <code className="text-[11px] font-mono text-gray-700 dark:text-gray-300 truncate">
                                                    POST {ce.trigger_url}
                                                </code>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyTriggerUrl(ce)}
                                                    className="px-2.5 py-1 rounded-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-[#435ebe] hover:bg-[#435ebe] hover:text-white transition-colors shrink-0"
                                                >
                                                    {copiedUrlId === ce.id ? '✓ Copied' : tr('Salin URL', 'Copy URL')}
                                                </button>
                                            </div>
                                        )}

                                        {/* Attached Hook Status */}
                                        {attachedActive.length > 0 ? (
                                            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-center gap-2 flex-wrap text-[11px] text-emerald-700 dark:text-emerald-300">
                                                <span className="font-semibold">
                                                    ✅ {attachedActive.length} {tr('Event Hook aktif terpasang', 'active Hook(s) attached')}
                                                </span>
                                                <span className="text-emerald-600/80 dark:text-emerald-400/80 truncate">
                                                    ({attachedActive.slice(0, 2).map((h) => h.name).join(', ')}
                                                    {attachedActive.length > 2 ? ` +${attachedActive.length - 2}` : ''})
                                                </span>
                                            </div>
                                        ) : attachedAll.length > 0 ? (
                                            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                ⏸️ {attachedAll.length} {tr('Hook terpasang sedang nonaktif (Paused)', 'attached Hook(s) currently paused')}
                                            </div>
                                        ) : (
                                            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                                ⚠️{' '}
                                                {tr(
                                                    'Belum ada Event Hook terpasang — klik "⚡ Pasang ke Hook" agar pesan bisa terkirim ke Discord.',
                                                    'No Event Hook attached yet — click "⚡ Attach Hook" so messages can be sent to Discord.'
                                                )}
                                            </div>
                                        )}

                                        {hookErrors.length > 0 && (
                                            <div className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-[11px] text-red-700 dark:text-red-300">
                                                ❌{' '}
                                                <strong>
                                                    {tr('Error Hook terakhir', 'Last Hook error')} ({hookErrors[0].name}):
                                                </strong>{' '}
                                                {hookErrors[0].last_error}
                                            </div>
                                        )}

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={triggeringCustomId === ce.id}
                                                    onClick={() => handleTriggerCustomEvent(ce)}
                                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                                                >
                                                    {triggeringCustomId === ce.id ? '⏳' : '▶'} {tr('Trigger Sekarang', 'Trigger Now')}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openHookForCustomEvent(ce)}
                                                    className="px-3 py-1.5 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe]/20 text-[#435ebe] dark:text-indigo-300 text-xs font-semibold"
                                                >
                                                    ⚡ {tr('Pasang ke Hook', 'Attach Hook')}
                                                </button>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingCustomEvent(ce);
                                                        setCustomEventModalOpen(true);
                                                    }}
                                                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                                                >
                                                    ✏️
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteCustomEvent(ce)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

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

            {/* ═════════ INTERACTIVE 3-STEP EVENT HOOK STUDIO MODAL ═════════ */}
            <HookFormModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                editing={
                    editing
                        ? {
                              id: editing.id,
                              name: editing.name,
                              has_webhook_secret: editing.has_webhook_secret,
                              webhook_secret_preview: editing.webhook_secret_preview,
                          }
                        : null
                }
                data={form.data}
                setData={form.setData}
                errors={form.errors}
                processing={form.processing}
                onSubmit={submitHook}
                onApplyPreset={applyPresetToForm}
                servers={servers}
                activeGuildId={activeGuildId}
                guildResources={guildResources}
                channels={channels}
                voiceChannels={voiceChannels}
                roles={roles}
                discordError={discordError}
                onReloadResources={reloadDiscordResources}
                eventCatalog={eventCatalog}
                actionCatalog={actionCatalog}
                onCreateCustomEvent={() => {
                    setEditingCustomEvent(null);
                    setCustomEventModalOpen(true);
                }}
            />

            {/* ═════════ CREATE / EDIT CUSTOM EVENT MODAL ═════════ */}
            <CustomEventModal
                open={customEventModalOpen}
                onClose={() => setCustomEventModalOpen(false)}
                editing={editingCustomEvent}
            />
        </AppLayout>
    );
}
