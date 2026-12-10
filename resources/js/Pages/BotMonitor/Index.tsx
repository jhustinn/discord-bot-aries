import React, { useEffect, useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';

interface BotStatus {
    status: 'online' | 'connecting' | 'rest-only' | 'offline';
    daemonRunning: boolean;
    isConnecting?: boolean;
    pid?: number | null;
    bot: { id: string; username: string; tag: string; avatar: string } | null;
    uptime: { seconds: number; formatted: string };
    latency: { ws: number };
    system: {
        phpVersion: string;
        laravelVersion: string;
        discordPhpVersion: string;
        platform: string;
        memoryMb: number;
        architecture: string;
    };
    guild: {
        id: string;
        name: string;
        icon: string | null;
        memberCount: number;
        channels: { total: number; text: number; voice: number; categories: number };
        rolesCount: number;
    } | null;
    stats: { activeTickets: number; verifiedPlayers: number };
    ocrEngine: string;
}

interface BotConfigProps {
    has_discord_token: boolean;
    discord_token_preview: string;
    guild_id: string;
    welcome_channel_id: string;
    ticket_category_id: string;
    closed_category_id: string;
    verified_role_id: string;
    has_gemini_api_key: boolean;
    gemini_api_key_preview: string;
    ocr_api_key: string;
    auto_reconnect: boolean;
}

interface BotProfileProps {
    username: string;
    description: string;
    avatar_url: string;
    banner_url: string;
    status: 'online' | 'idle' | 'dnd' | 'invisible';
    activity_type: 'playing' | 'watching' | 'listening' | 'competing';
    activity_text: string;
}

interface BotCommandItem {
    id: string;
    name: string;
    description: string;
    handler_type: string;
    response_template: string;
    embed_config: {
        title?: string;
        color?: string;
        footer?: string;
        image_url?: string;
        thumbnail_url?: string;
        ephemeral?: boolean;
    };
    action_config: {
        discord_role_id?: string;
    };
    default_member_permissions: string;
    is_builtin: boolean;
    is_enabled: boolean;
}

interface HandlerMeta {
    label: string;
    category: string;
    desc: string;
}

interface DiscordRole {
    id: string;
    name: string;
    color: string;
}

interface Props {
    botStatus: BotStatus;
    botConfig: BotConfigProps;
    botProfile: BotProfileProps;
    botCommands: BotCommandItem[];
    handlerTypes: Record<string, HandlerMeta>;
    discordRoles: DiscordRole[];
    botLogs: string[];
    phpCliBinary: string;
}

type ActiveTab = 'monitor' | 'profile' | 'commands' | 'config';

export default function BotMonitorIndex({
    botStatus,
    botConfig,
    botProfile,
    botCommands,
    handlerTypes,
    discordRoles,
    botLogs,
    phpCliBinary,
}: Props) {
    const { t } = useLanguage();
    const [activeTab, setActiveTab] = useState<ActiveTab>(
        !botConfig.has_discord_token ? 'config' : 'monitor'
    );
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
    const [showTokenInput, setShowTokenInput] = useState<boolean>(false);

    // ─── Config Form ─────────────────────────────────────────────────────────
    const configForm = useForm({
        discord_token: '',
        guild_id: botConfig.guild_id || '',
        welcome_channel_id: botConfig.welcome_channel_id || '',
        ticket_category_id: botConfig.ticket_category_id || '',
        closed_category_id: botConfig.closed_category_id || '',
        verified_role_id: botConfig.verified_role_id || '',
        gemini_api_key: '',
        ocr_api_key: botConfig.ocr_api_key || 'helloworld',
        auto_reconnect: botConfig.auto_reconnect ?? true,
        connect_after_save: false,
    });

    // ─── Profile & Logo Form ─────────────────────────────────────────────────
    const [avatarPreview, setAvatarPreview] = useState<string>(botProfile.avatar_url || '');
    const [bannerPreview, setBannerPreview] = useState<string>(botProfile.banner_url || '');
    const profileForm = useForm<{
        username: string;
        description: string;
        status: string;
        activity_type: string;
        activity_text: string;
        avatar: File | null;
        banner: File | null;
        remove_avatar: boolean;
        remove_banner: boolean;
    }>({
        username: botProfile.username || '',
        description: botProfile.description || '',
        status: botProfile.status || 'online',
        activity_type: botProfile.activity_type || 'watching',
        activity_text: botProfile.activity_text || 'Clan Verification & Wars',
        avatar: null,
        banner: null,
        remove_avatar: false,
        remove_banner: false,
    });

    // ─── Command Modal State ─────────────────────────────────────────────────
    const [cmdModalOpen, setCmdModalOpen] = useState(false);
    const [editingCmd, setEditingCmd] = useState<BotCommandItem | null>(null);
    const [cmdSearch, setCmdSearch] = useState('');
    const cmdForm = useForm({
        name: '',
        description: '',
        handler_type: 'reply_embed',
        response_template: '',
        embed_config: {
            title: '',
            color: '#5865F2',
            footer: '',
            image_url: '',
            thumbnail_url: '',
            ephemeral: false,
        },
        action_config: {
            discord_role_id: '',
        },
        default_member_permissions: '',
        is_enabled: true,
        sync_now: true,
    });

    // Live auto-refresh only when on Monitor tab
    useEffect(() => {
        if (activeTab !== 'monitor' && !botStatus.isConnecting) return;
        if (!autoRefresh && !botStatus.isConnecting) return;
        const intervalMs = botStatus.isConnecting ? 3000 : 8000;
        const timer = setInterval(() => {
            router.reload({ only: ['botStatus', 'botLogs'] });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [autoRefresh, activeTab, botStatus.isConnecting]);

    const handlerSelectOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            Object.entries(handlerTypes).map(([key, meta]) => ({
                value: key,
                label: meta.label,
                subtitle: meta.desc,
                icon: meta.category === 'Built-in' ? '⚙️' : '✨',
                badge: meta.category,
                color: meta.category === 'Built-in' ? '#6366F1' : '#10B981',
            })),
        [handlerTypes]
    );

    const discordRoleOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            discordRoles.map((r) => ({
                value: r.id,
                label: `@${r.name}`,
                subtitle: r.id,
                color: r.color || '#5865F2',
                icon: '🏷️',
            })),
        [discordRoles]
    );

    const filteredCommands = useMemo(() => {
        const q = cmdSearch.trim().toLowerCase();
        if (!q) return botCommands;
        return botCommands.filter(
            (c) =>
                c.name.toLowerCase().includes(q) ||
                c.description.toLowerCase().includes(q) ||
                c.handler_type.toLowerCase().includes(q)
        );
    }, [botCommands, cmdSearch]);

    const runAction = (name: string, url: string) => {
        setBusyAction(name);
        router.post(url, {}, {
            preserveScroll: true,
            onFinish: () => {
                setBusyAction(null);
                setTimeout(() => router.reload({ only: ['botStatus', 'botLogs'] }), 1500);
            },
        });
    };

    const handleSaveConfig = (connectAfter: boolean) => {
        router.post(
            '/bot-monitor/config',
            { ...configForm.data, connect_after_save: connectAfter },
            {
                preserveScroll: true,
                onSuccess: () => {
                    configForm.setData('discord_token', '');
                    configForm.setData('gemini_api_key', '');
                    if (connectAfter) {
                        setActiveTab('monitor');
                        setTimeout(() => router.reload({ only: ['botStatus', 'botLogs'] }), 2000);
                    }
                },
            }
        );
    };

    const handleSaveProfile = (e: React.FormEvent) => {
        e.preventDefault();
        profileForm.post('/bot-monitor/profile', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                profileForm.setData('avatar', null);
                profileForm.setData('banner', null);
                profileForm.setData('remove_avatar', false);
                profileForm.setData('remove_banner', false);
            },
        });
    };

    const openCreateCommand = () => {
        setEditingCmd(null);
        cmdForm.setData({
            name: '',
            description: '',
            handler_type: 'reply_embed',
            response_template: 'Halo {user}! Selamat datang di server **{server}** ({clan}).',
            embed_config: {
                title: 'Informasi Clan',
                color: '#5865F2',
                footer: 'Powered by ARIES Bot',
                image_url: '',
                thumbnail_url: '',
                ephemeral: false,
            },
            action_config: {
                discord_role_id: discordRoles[0]?.id || '',
            },
            default_member_permissions: '',
            is_enabled: true,
            sync_now: true,
        });
        cmdForm.clearErrors();
        setCmdModalOpen(true);
    };

    const openEditCommand = (c: BotCommandItem) => {
        setEditingCmd(c);
        cmdForm.setData({
            name: c.name,
            description: c.description,
            handler_type: c.handler_type,
            response_template: c.response_template || '',
            embed_config: {
                title: c.embed_config?.title || '',
                color: c.embed_config?.color || '#5865F2',
                footer: c.embed_config?.footer || '',
                image_url: c.embed_config?.image_url || '',
                thumbnail_url: c.embed_config?.thumbnail_url || '',
                ephemeral: !!c.embed_config?.ephemeral,
            },
            action_config: {
                discord_role_id: c.action_config?.discord_role_id || '',
            },
            default_member_permissions: c.default_member_permissions || '',
            is_enabled: c.is_enabled,
            sync_now: true,
        });
        cmdForm.clearErrors();
        setCmdModalOpen(true);
    };

    const submitCommand = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingCmd) {
            cmdForm.put(`/bot-monitor/commands/${editingCmd.id}`, {
                preserveScroll: true,
                onSuccess: () => setCmdModalOpen(false),
            });
        } else {
            cmdForm.post('/bot-monitor/commands', {
                preserveScroll: true,
                onSuccess: () => setCmdModalOpen(false),
            });
        }
    };

    const toggleCommandEnabled = (c: BotCommandItem) => {
        router.put(
            `/bot-monitor/commands/${c.id}`,
            {
                name: c.name,
                description: c.description,
                handler_type: c.handler_type,
                response_template: c.response_template,
                embed_config: c.embed_config,
                action_config: c.action_config,
                default_member_permissions: c.default_member_permissions,
                is_enabled: !c.is_enabled,
                sync_now: true,
            },
            { preserveScroll: true }
        );
    };

    const deleteCommand = (c: BotCommandItem) => {
        if (!confirm(`Hapus command /${c.name} dari database & Discord?`)) return;
        router.delete(`/bot-monitor/commands/${c.id}`, { preserveScroll: true });
    };

    const badgeStyle =
        botStatus.status === 'online'
            ? 'bg-success-50 text-success-700 border-success-200 dark:bg-success-500/15 dark:text-success-400 dark:border-success-500/30'
            : botStatus.status === 'connecting'
            ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-500/15 dark:text-brand-400 dark:border-brand-500/30'
            : botStatus.status === 'rest-only'
            ? 'bg-warning-50 text-warning-700 border-warning-200 dark:bg-warning-500/15 dark:text-warning-400 dark:border-warning-500/30'
            : 'bg-error-50 text-error-700 border-error-200 dark:bg-error-500/15 dark:text-error-400 dark:border-error-500/30';

    const statusLabel =
        botStatus.status === 'online'
            ? `● Connected (PID ${botStatus.pid || '-'})`
            : botStatus.status === 'connecting'
            ? '◌ Connecting to Discord Gateway...'
            : botStatus.status === 'rest-only'
            ? '● Disconnected (REST Token Valid)'
            : '● Offline';

    const statusDotColor =
        profileForm.data.status === 'online'
            ? 'bg-success-500'
            : profileForm.data.status === 'idle'
            ? 'bg-amber-400'
            : profileForm.data.status === 'dnd'
            ? 'bg-error-500'
            : 'bg-gray-400';

    const isBuiltinHandler = cmdForm.data.handler_type.startsWith('builtin:');

    return (
        <AppLayout>
            <Head title="Bot Monitor & Studio" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {t('bot.title')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {t('bot.subtitle')}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium text-gray-600 dark:text-gray-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoRefresh}
                                onChange={(e) => setAutoRefresh(e.target.checked)}
                                className="rounded border-gray-300 text-brand-500"
                            />
                            {t('bot.autoRefresh')}
                        </label>
                        <button
                            onClick={() => router.reload({ only: ['botStatus', 'botLogs', 'botProfile', 'botCommands'] })}
                            className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold"
                        >
                            🔄 {t('common.refresh')}
                        </button>
                    </div>
                </div>

                {/* Live Connection Control Banner */}
                <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="relative">
                                {botStatus.bot?.avatar ? (
                                    <img
                                        src={botStatus.bot.avatar}
                                        alt="Bot"
                                        className="w-16 h-16 rounded-lg object-cover border border-gray-200 dark:border-gray-700"
                                    />
                                ) : (
                                    <div className="w-16 h-16 rounded-lg bg-brand-500/15 text-3xl flex items-center justify-center">
                                        🤖
                                    </div>
                                )}
                                <span
                                    className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-gray-900 ${
                                        botStatus.daemonRunning
                                            ? 'bg-success-500 animate-pulse'
                                            : botStatus.isConnecting
                                            ? 'bg-brand-500 animate-ping'
                                            : 'bg-gray-400'
                                    }`}
                                />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                        {botStatus.bot?.tag || 'Bot Belum Terhubung'}
                                    </h2>
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                                        {statusLabel}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                    Uptime: <strong>{botStatus.uptime.formatted}</strong> • Commands Aktif:{' '}
                                    <strong>{botCommands.filter((c) => c.is_enabled).length}</strong> • OCR:{' '}
                                    <strong>{botStatus.ocrEngine}</strong>
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {!botStatus.daemonRunning && !botStatus.isConnecting ? (
                                <button
                                    onClick={() => runAction('connect', '/bot-monitor/connect')}
                                    disabled={busyAction !== null || !botConfig.has_discord_token}
                                    className="px-4 py-2 rounded-lg bg-success-600 hover:bg-success-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
                                >
                                    {busyAction === 'connect' ? `⏳ ${t('bot.connecting')}` : `⚡ ${t('bot.connect')}`}
                                </button>
                            ) : (
                                <>
                                    <button
                                        onClick={() => runAction('restart', '/bot-monitor/restart')}
                                        disabled={busyAction !== null}
                                        className="px-3.5 py-2 rounded-lg bg-warning-500 hover:bg-warning-600 disabled:opacity-50 text-white text-xs font-semibold"
                                    >
                                        {busyAction === 'restart' ? '⏳ Restarting...' : `🔄 ${t('bot.restart')}`}
                                    </button>
                                    <button
                                        onClick={() => runAction('disconnect', '/bot-monitor/disconnect')}
                                        disabled={busyAction !== null}
                                        className="px-3.5 py-2 rounded-lg bg-error-600 hover:bg-error-700 disabled:opacity-50 text-white text-xs font-semibold"
                                    >
                                        {busyAction === 'disconnect' ? '⏳ Stopping...' : `⏹ ${t('bot.disconnect')}`}
                                    </button>
                                </>
                            )}
                            <button
                                onClick={() => runAction('test', '/bot-monitor/test')}
                                disabled={busyAction !== null || !botConfig.has_discord_token}
                                className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                                {busyAction === 'test' ? '⏳ Testing...' : '🧪 Test Token'}
                            </button>
                            <button
                                onClick={() => runAction('sync', '/bot-monitor/sync-commands')}
                                disabled={busyAction !== null || !botConfig.has_discord_token}
                                className="px-3.5 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 disabled:opacity-50 text-xs font-semibold text-brand-700 dark:text-brand-300"
                            >
                                {busyAction === 'sync' ? `⏳ ${t('bot.syncing')}` : `✨ ${t('bot.syncCommands')}`}
                            </button>
                        </div>
                    </div>

                    {/* Studio Tabs (SpotV3 Segmented Rail) */}
                    <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
                        <div className="inline-flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                            {[
                                { key: 'monitor', label: `📡 ${t('bot.tabMonitor')}` },
                                { key: 'profile', label: `🎨 ${t('bot.tabProfile')}` },
                                { key: 'commands', label: `⚡ ${t('bot.tabCommands', { count: botCommands.length })}` },
                                { key: 'config', label: `🔐 ${t('bot.tabConfig')}` },
                            ].map((tab) => (
                                <button
                                    key={tab.key}
                                    onClick={() => setActiveTab(tab.key as ActiveTab)}
                                    className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors ${
                                        activeTab === tab.key
                                            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-semibold'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ═════════ TAB 1: MONITOR & CONSOLE ═════════ */}
                {activeTab === 'monitor' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.connectedServer')}</p>
                                <p className="text-lg font-bold text-gray-900 dark:text-white mt-1 truncate">
                                    {botStatus.guild?.name || t('bot.notConnected')}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {botStatus.guild ? `${botStatus.guild.memberCount} members • ${botStatus.guild.rolesCount} roles` : '—'}
                                </p>
                            </div>
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.channels')}</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                                    {botStatus.guild?.channels.total ?? 0}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    Text: {botStatus.guild?.channels.text ?? 0} • Voice: {botStatus.guild?.channels.voice ?? 0}
                                </p>
                            </div>
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.liveDatabase')}</p>
                                <p className="text-2xl font-bold text-brand-500 mt-1">
                                    {botStatus.stats.verifiedPlayers} Members
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {botStatus.stats.activeTickets} pending tickets
                                </p>
                            </div>
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.runtime')}</p>
                                <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                                    PHP {botStatus.system.phpVersion}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    Laravel {botStatus.system.laravelVersion} • {botStatus.system.memoryMb} MB
                                </p>
                            </div>
                        </div>

                        {/* Live Console Logs */}
                        <div className="p-5 rounded-lg bg-gray-950 border border-gray-800 space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-white">Live Bot Console Output</h3>
                                    <p className="text-[11px] text-gray-400 font-mono">Binary: {phpCliBinary}</p>
                                </div>
                                <button
                                    onClick={() => router.delete('/bot-monitor/logs', { preserveScroll: true })}
                                    className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs text-gray-300 font-medium"
                                >
                                    Clear Logs
                                </button>
                            </div>
                            <pre className="max-h-96 overflow-y-auto p-4 rounded-lg bg-black/60 text-xs font-mono text-emerald-300 leading-relaxed whitespace-pre-wrap">
                                {botLogs.length > 0 ? botLogs.join('\n') : 'Belum ada log bot. Klik Connect Bot untuk menjalankan daemon.'}
                            </pre>
                        </div>
                    </div>
                )}

                {/* ═════════ TAB 2: PROFIL, LOGO, BANNER & BIO BOT ═════════ */}
                {activeTab === 'profile' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Live Discord Card Preview */}
                        <div className="rounded-lg bg-gray-900 text-white border border-gray-800 overflow-hidden shadow-lg self-start">
                            <div
                                className="h-28 bg-gradient-to-r from-indigo-600 via-brand-500 to-purple-600 relative bg-cover bg-center"
                                style={bannerPreview ? { backgroundImage: `url(${bannerPreview})` } : undefined}
                            />
                            <div className="px-5 pb-5">
                                <div className="relative -mt-12 mb-3 inline-block">
                                    {avatarPreview ? (
                                        <img
                                            src={avatarPreview}
                                            alt="Bot Avatar"
                                            className="w-20 h-20 rounded-full object-cover border-4 border-gray-900 bg-gray-800"
                                        />
                                    ) : (
                                        <div className="w-20 h-20 rounded-full border-4 border-gray-900 bg-brand-500 flex items-center justify-center text-3xl">
                                            🤖
                                        </div>
                                    )}
                                    <span
                                        className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-4 border-gray-900 ${statusDotColor}`}
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-bold truncate">
                                        {profileForm.data.username || 'Discord Bot'}
                                    </h3>
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-500 text-[10px] font-bold">
                                        APP
                                    </span>
                                </div>
                                {profileForm.data.activity_text && (
                                    <p className="text-xs text-indigo-300 mt-1 capitalize">
                                        {profileForm.data.activity_type} <strong>{profileForm.data.activity_text}</strong>
                                    </p>
                                )}
                                <div className="mt-4 pt-3 border-t border-gray-800">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                        About Me
                                    </p>
                                    <p className="text-xs text-gray-300 mt-1 whitespace-pre-wrap">
                                        {profileForm.data.description || 'Belum ada deskripsi / bio bot.'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Edit Profile Form */}
                        <form
                            onSubmit={handleSaveProfile}
                            className="lg:col-span-2 p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-5"
                        >
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                    Edit Identitas, Logo, Banner &amp; Status Bot
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    Perubahan nama, logo, banner, dan deskripsi langsung dikirim ke Discord API v10 (`PATCH /users/@me` &amp; `PATCH /applications/@me`).
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Nama Bot (Username Discord)
                                    </label>
                                    <input
                                        type="text"
                                        minLength={2}
                                        maxLength={32}
                                        value={profileForm.data.username}
                                        onChange={(e) => profileForm.setData('username', e.target.value)}
                                        placeholder="ARIES Bot"
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                    <p className="text-[11px] text-gray-400 mt-1">
                                        Discord membatasi ganti username bot maks 2x per jam.
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Status Presence
                                    </label>
                                    <select
                                        value={profileForm.data.status}
                                        onChange={(e) => profileForm.setData('status', e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="online">🟢 Online</option>
                                        <option value="idle">🟡 Idle</option>
                                        <option value="dnd">🔴 Do Not Disturb</option>
                                        <option value="invisible">⚫ Invisible</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Tipe Aktivitas
                                    </label>
                                    <select
                                        value={profileForm.data.activity_type}
                                        onChange={(e) => profileForm.setData('activity_type', e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="watching">Watching</option>
                                        <option value="playing">Playing</option>
                                        <option value="listening">Listening</option>
                                        <option value="competing">Competing</option>
                                    </select>
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Teks Aktivitas (Custom Status)
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={128}
                                        value={profileForm.data.activity_text}
                                        onChange={(e) => profileForm.setData('activity_text', e.target.value)}
                                        placeholder="ARIES Clan Wars & Verification"
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Deskripsi / Bio Bot ("About Me" — maks 400 karakter)
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={400}
                                    value={profileForm.data.description}
                                    onChange={(e) => profileForm.setData('description', e.target.value)}
                                    placeholder="Official Modern Warships Clan Bot untuk verifikasi otomatis, OCR rank & battle records, serta manajemen RBAC."
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                                <p className="text-[11px] text-gray-400 text-right mt-0.5">
                                    {profileForm.data.description.length} / 400
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Upload Logo / Avatar Bot (PNG/JPG/WEBP/GIF)
                                    </label>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0] || null;
                                            profileForm.setData((prev) => ({
                                                ...prev,
                                                avatar: file,
                                                remove_avatar: false,
                                            }));
                                            if (file) {
                                                setAvatarPreview(URL.createObjectURL(file));
                                            }
                                        }}
                                        className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-500/15 file:text-brand-600 hover:file:bg-brand-500/25"
                                    />
                                    {profileForm.errors.avatar && (
                                        <p className="text-xs text-red-500 mt-1">{profileForm.errors.avatar}</p>
                                    )}
                                    {avatarPreview && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAvatarPreview('');
                                                profileForm.setData((prev) => ({
                                                    ...prev,
                                                    avatar: null,
                                                    remove_avatar: true,
                                                }));
                                            }}
                                            className="mt-1.5 text-[11px] text-error-500 hover:underline"
                                        >
                                            Hapus Avatar Bot
                                        </button>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Upload Banner Bot (PNG/JPG/WEBP/GIF)
                                    </label>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0] || null;
                                            profileForm.setData((prev) => ({
                                                ...prev,
                                                banner: file,
                                                remove_banner: false,
                                            }));
                                            if (file) {
                                                setBannerPreview(URL.createObjectURL(file));
                                            }
                                        }}
                                        className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-500/15 file:text-brand-600 hover:file:bg-brand-500/25"
                                    />
                                    {profileForm.errors.banner && (
                                        <p className="text-xs text-red-500 mt-1">{profileForm.errors.banner}</p>
                                    )}
                                    {bannerPreview && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setBannerPreview('');
                                                profileForm.setData((prev) => ({
                                                    ...prev,
                                                    banner: null,
                                                    remove_banner: true,
                                                }));
                                            }}
                                            className="mt-1.5 text-[11px] text-error-500 hover:underline"
                                        >
                                            Hapus Banner Bot
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={profileForm.processing}
                                    className="px-5 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                                >
                                    {profileForm.processing ? '⏳ Menyimpan ke Discord...' : '💾 Simpan Profil & Push ke Discord'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* ═════════ TAB 3: COMMANDS & FUNGSI COMMAND ═════════ */}
                {activeTab === 'commands' && (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
                            <input
                                type="text"
                                value={cmdSearch}
                                onChange={(e) => setCmdSearch(e.target.value)}
                                placeholder="Cari nama command, deskripsi, atau fungsi..."
                                className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white w-full sm:w-80"
                            />
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => runAction('sync', '/bot-monitor/sync-commands')}
                                    disabled={busyAction !== null || !botConfig.has_discord_token}
                                    className="px-3.5 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold"
                                >
                                    🔄 Sync ke Discord
                                </button>
                                <button
                                    onClick={openCreateCommand}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm"
                                >
                                    + Tambah Command
                                </button>
                            </div>
                        </div>

                        <div className="rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                                        <tr>
                                            <th className="px-5 py-3.5">Command</th>
                                            <th className="px-5 py-3.5">Fungsi / Handler</th>
                                            <th className="px-5 py-3.5">Akses</th>
                                            <th className="px-5 py-3.5">Status</th>
                                            <th className="px-5 py-3.5 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {filteredCommands.map((c) => {
                                            const meta = handlerTypes[c.handler_type];
                                            return (
                                                <tr key={c.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                                                    <td className="px-5 py-4">
                                                        <div className="flex items-center gap-2">
                                                            <code className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                                                                /{c.name}
                                                            </code>
                                                            {c.is_builtin ? (
                                                                <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[10px] font-semibold text-gray-500">
                                                                    BUILT-IN
                                                                </span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                                    CUSTOM
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                            {c.description}
                                                        </p>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                                            {meta?.label || c.handler_type}
                                                        </p>
                                                        {!c.handler_type.startsWith('builtin:') && c.response_template && (
                                                            <p className="text-[11px] text-gray-400 truncate max-w-xs mt-0.5">
                                                                {c.response_template}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-xs text-gray-600 dark:text-gray-300">
                                                        {c.default_member_permissions === '8'
                                                            ? '👑 Administrator'
                                                            : c.default_member_permissions === '16'
                                                            ? '🔧 Manage Channels'
                                                            : '🌐 Semua Member'}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <button
                                                            onClick={() => toggleCommandEnabled(c)}
                                                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                                                                c.is_enabled
                                                                    ? 'bg-success-500/15 text-success-600 dark:text-success-400'
                                                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                                                            }`}
                                                        >
                                                            {c.is_enabled ? '● Aktif' : '○ Nonaktif'}
                                                        </button>
                                                    </td>
                                                    <td className="px-5 py-4 text-right space-x-2">
                                                        <button
                                                            onClick={() => openEditCommand(c)}
                                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            onClick={() => deleteCommand(c)}
                                                            className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                                        >
                                                            Hapus
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═════════ TAB 4: TOKEN & SERVER CONFIG ═════════ */}
                {activeTab === 'config' && (
                    <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-5">
                        <div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                Konfigurasi Token &amp; ID Server Discord (Terenkripsi)
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                Token bot &amp; Gemini API Key disimpan terenkripsi (`AES-256`) di tabel `discord.discord_bot_settings` khusus departemen aktif.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Discord Bot Token {botConfig.has_discord_token && <span className="text-success-600">(Tersimpan: {botConfig.discord_token_preview})</span>}
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type={showTokenInput ? 'text' : 'password'}
                                        placeholder={botConfig.has_discord_token ? 'Kosongkan jika tidak ganti token' : 'Masukkan Discord Bot Token...'}
                                        value={configForm.data.discord_token}
                                        onChange={(e) => configForm.setData('discord_token', e.target.value)}
                                        className="flex-1 px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowTokenInput(!showTokenInput)}
                                        className="px-3 rounded-lg border border-gray-200 dark:border-gray-700 text-xs"
                                    >
                                        {showTokenInput ? '🙈' : '👁️'}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Discord Guild (Server) ID
                                </label>
                                <input
                                    type="text"
                                    placeholder="Otomatis deteksi jika dikosongkan"
                                    value={configForm.data.guild_id}
                                    onChange={(e) => configForm.setData('guild_id', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Welcome Channel ID
                                </label>
                                <input
                                    type="text"
                                    value={configForm.data.welcome_channel_id}
                                    onChange={(e) => configForm.setData('welcome_channel_id', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Verified Role ID
                                </label>
                                <input
                                    type="text"
                                    value={configForm.data.verified_role_id}
                                    onChange={(e) => configForm.setData('verified_role_id', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Open Ticket Category ID
                                </label>
                                <input
                                    type="text"
                                    value={configForm.data.ticket_category_id}
                                    onChange={(e) => configForm.setData('ticket_category_id', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Closed Ticket Category ID
                                </label>
                                <input
                                    type="text"
                                    value={configForm.data.closed_category_id}
                                    onChange={(e) => configForm.setData('closed_category_id', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Gemini Vision API Key {botConfig.has_gemini_api_key && <span className="text-success-600">({botConfig.gemini_api_key_preview})</span>}
                                </label>
                                <input
                                    type="password"
                                    placeholder="Kosongkan jika tidak ganti"
                                    value={configForm.data.gemini_api_key}
                                    onChange={(e) => configForm.setData('gemini_api_key', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    OCR.space Fallback Key
                                </label>
                                <input
                                    type="text"
                                    value={configForm.data.ocr_api_key}
                                    onChange={(e) => configForm.setData('ocr_api_key', e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => handleSaveConfig(false)}
                                disabled={configForm.processing}
                                className="px-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                                💾 Simpan Saja
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveConfig(true)}
                                disabled={configForm.processing}
                                className="px-5 py-2.5 rounded-lg bg-success-600 hover:bg-success-700 text-white text-xs font-semibold shadow-sm"
                            >
                                ⚡ Simpan &amp; Connect Bot
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* ═════════ CREATE / EDIT COMMAND MODAL ═════════ */}
            {cmdModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                    <div className="w-full max-w-xl rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-xl my-8">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            {editingCmd ? `Edit Command: /${editingCmd.name}` : 'Tambah Slash Command Baru'}
                        </h2>
                        <form onSubmit={submitCommand} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Nama Command (tanpa /) *
                                    </label>
                                    <div className="flex items-center">
                                        <span className="px-3 py-2 rounded-l-xl border border-r-0 border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-sm font-bold text-gray-500">
                                            /
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            maxLength={32}
                                            placeholder="rules-clan"
                                            value={cmdForm.data.name}
                                            onChange={(e) =>
                                                cmdForm.setData(
                                                    'name',
                                                    e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '')
                                                )
                                            }
                                            className="w-full px-3 py-2 rounded-r-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white font-mono"
                                        />
                                    </div>
                                    {cmdForm.errors.name && (
                                        <p className="text-xs text-error-500 mt-1">{cmdForm.errors.name}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Permission Discord
                                    </label>
                                    <select
                                        value={cmdForm.data.default_member_permissions}
                                        onChange={(e) => cmdForm.setData('default_member_permissions', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="">🌐 Semua Member</option>
                                        <option value="16">🔧 Manage Channels</option>
                                        <option value="8">👑 Administrator Only</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Deskripsi Command (tampil di Discord) *
                                </label>
                                <input
                                    type="text"
                                    required
                                    maxLength={100}
                                    placeholder="Tampilkan peraturan resmi clan ARIES"
                                    value={cmdForm.data.description}
                                    onChange={(e) => cmdForm.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <CustomSelect
                                label="Fungsi / Handler Command *"
                                options={handlerSelectOptions}
                                value={cmdForm.data.handler_type}
                                onChange={(val: string) => cmdForm.setData('handler_type', val)}
                                searchable
                                size="md"
                            />

                            {/* Dynamic Fields for Custom Handlers */}
                            {!isBuiltinHandler && (
                                <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-3">
                                    {cmdForm.data.handler_type === 'assign_role' && (
                                        <CustomSelect
                                            label="Role Discord yang Diberikan *"
                                            options={discordRoleOptions}
                                            value={cmdForm.data.action_config.discord_role_id}
                                            onChange={(val: string) =>
                                                cmdForm.setData('action_config', {
                                                    ...cmdForm.data.action_config,
                                                    discord_role_id: val,
                                                })
                                            }
                                            placeholder="Pilih Role Discord..."
                                            searchable
                                            size="sm"
                                        />
                                    )}

                                    {cmdForm.data.handler_type === 'reply_embed' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="sm:col-span-2">
                                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                    Judul Embed
                                                </label>
                                                <input
                                                    type="text"
                                                    value={cmdForm.data.embed_config.title}
                                                    onChange={(e) =>
                                                        cmdForm.setData('embed_config', {
                                                            ...cmdForm.data.embed_config,
                                                            title: e.target.value,
                                                        })
                                                    }
                                                    placeholder="Informasi Clan"
                                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                    Warna Embed
                                                </label>
                                                <input
                                                    type="color"
                                                    value={cmdForm.data.embed_config.color || '#5865F2'}
                                                    onChange={(e) =>
                                                        cmdForm.setData('embed_config', {
                                                            ...cmdForm.data.embed_config,
                                                            color: e.target.value,
                                                        })
                                                    }
                                                    className="w-full h-9 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-1 cursor-pointer"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                            Isi Pesan / Template Respon
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={cmdForm.data.response_template}
                                            onChange={(e) => cmdForm.setData('response_template', e.target.value)}
                                            placeholder="Halo {user}! Total member aktif: {players}..."
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                        />
                                        <p className="text-[10px] text-gray-400 mt-1 font-mono">
                                            Variabel: {'{user} {username} {server} {clan} {players} {tickets} {records} {wars}'}
                                        </p>
                                    </div>

                                    {cmdForm.data.handler_type === 'reply_embed' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                                    Footer (opsional)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={cmdForm.data.embed_config.footer}
                                                    onChange={(e) =>
                                                        cmdForm.setData('embed_config', {
                                                            ...cmdForm.data.embed_config,
                                                            footer: e.target.value,
                                                        })
                                                    }
                                                    className="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                                    Image URL (opsional)
                                                </label>
                                                <input
                                                    type="url"
                                                    placeholder="https://..."
                                                    value={cmdForm.data.embed_config.image_url}
                                                    onChange={(e) =>
                                                        cmdForm.setData('embed_config', {
                                                            ...cmdForm.data.embed_config,
                                                            image_url: e.target.value,
                                                        })
                                                    }
                                                    className="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {cmdForm.data.handler_type !== 'send_dm' && cmdForm.data.handler_type !== 'assign_role' && (
                                        <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={!!cmdForm.data.embed_config.ephemeral}
                                                onChange={(e) =>
                                                    cmdForm.setData('embed_config', {
                                                        ...cmdForm.data.embed_config,
                                                        ephemeral: e.target.checked,
                                                    })
                                                }
                                                className="rounded border-gray-300 text-brand-500"
                                            />
                                            Ephemeral (balasan hanya terlihat oleh user yang mengetik command)
                                        </label>
                                    )}
                                </div>
                            )}

                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={cmdForm.data.is_enabled}
                                        onChange={(e) => cmdForm.setData('is_enabled', e.target.checked)}
                                        className="rounded border-gray-300 text-brand-500"
                                    />
                                    Command Aktif
                                </label>
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={cmdForm.data.sync_now}
                                        onChange={(e) => cmdForm.setData('sync_now', e.target.checked)}
                                        className="rounded border-gray-300 text-brand-500"
                                    />
                                    Langsung Sync Slash Command ke Discord
                                </label>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCmdModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={cmdForm.processing}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {cmdForm.processing ? 'Menyimpan...' : editingCmd ? 'Simpan Perubahan' : 'Buat Command'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
