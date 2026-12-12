import React, { useEffect, useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';
import DataTable from '../../components/ui/table/DataTable';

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

interface BotSummaryItem {
    id: number;
    label: string;
    bot_name: string | null;
    bot_avatar_url: string;
    discord_application_id: string;
    has_token: boolean;
    is_primary: boolean;
    is_active: boolean;
    servers_count: number;
    active_server_name: string | null;
}

interface AssignedServerItem {
    id: string;
    bot_id: number;
    guild_id: string;
    server_name: string;
    server_icon: string | null;
    member_count: number;
    welcome_channel_id: string;
    ticket_category_id: string;
    closed_category_id: string;
    verified_role_id: string;
    is_active: boolean;
    is_default_server: boolean;
    assigned_at: string | null;
}

interface DiscoveredGuildItem {
    id: string;
    name: string;
    icon: string | null;
    is_assigned: boolean;
}

interface InspectedBotResult {
    ok: boolean;
    message?: string;
    id?: string;
    username?: string;
    tag?: string;
    avatar?: string;
    invite_url?: string | null;
    guilds?: { id: string; name: string; icon: string | null }[];
}

interface Props {
    botStatus: BotStatus;
    botConfig: BotConfigProps;
    botProfile: BotProfileProps;
    botCommands: BotCommandItem[];
    handlerTypes: Record<string, HandlerMeta>;
    discordRoles?: DiscordRole[];
    botLogs: string[];
    phpCliBinary: string;
    bots?: BotSummaryItem[];
    activeBotId?: number | null;
    assignedServers?: AssignedServerItem[];
    discoveredGuilds?: DiscoveredGuildItem[];
    botInviteUrl?: string | null;
    botOAuthInviteUrl?: string | null;
    botOAuthCallbackUrl?: string | null;
    inspectedBot?: InspectedBotResult | null;
    initialTab?: string | null;
}

type ActiveTab = 'monitor' | 'servers' | 'profile' | 'commands' | 'config';

export default function BotMonitorIndex({
    botStatus,
    botConfig,
    botProfile,
    botCommands,
    handlerTypes,
    discordRoles = [],
    botLogs,
    phpCliBinary,
    bots = [],
    activeBotId = null,
    assignedServers = [],
    discoveredGuilds = [],
    botInviteUrl = null,
    botOAuthInviteUrl = null,
    botOAuthCallbackUrl = null,
    inspectedBot = null,
    initialTab = null,
}: Props) {
    const { t, tr } = useLanguage();
    const validTabs: ActiveTab[] = ['monitor', 'servers', 'profile', 'commands', 'config'];
    const resolvedInitialTab: ActiveTab =
        initialTab && validTabs.includes(initialTab as ActiveTab)
            ? (initialTab as ActiveTab)
            : !botConfig.has_discord_token
            ? 'config'
            : 'monitor';

    const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedInitialTab);
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
    const [showTokenInput, setShowTokenInput] = useState<boolean>(false);
    const [showTokenGuide, setShowTokenGuide] = useState<boolean>(false);
    const [showConfigTokenGuide, setShowConfigTokenGuide] = useState<boolean>(false);
    const [showOAuthGuide, setShowOAuthGuide] = useState<boolean>(false);
    const [copiedCallback, setCopiedCallback] = useState<boolean>(false);
    const [inspectingToken, setInspectingToken] = useState<boolean>(false);
    const [liveUptimeSeconds, setLiveUptimeSeconds] = useState<number>(botStatus.uptime.seconds || 0);

    // Real-time 1-second uptime ticker (drift-free using wall-clock delta)
    useEffect(() => {
        const baseSeconds = Math.max(0, botStatus.uptime.seconds || 0);
        setLiveUptimeSeconds(baseSeconds);

        if (!botStatus.daemonRunning) {
            return;
        }

        const syncedAt = Date.now();
        const timer = window.setInterval(() => {
            const elapsed = Math.floor((Date.now() - syncedAt) / 1000);
            setLiveUptimeSeconds(baseSeconds + elapsed);
        }, 1000);

        return () => window.clearInterval(timer);
    }, [botStatus.uptime.seconds, botStatus.daemonRunning, botStatus.pid]);

    const formatUptime = (totalSeconds: number) => {
        if (!botStatus.daemonRunning) {
            return botStatus.uptime.formatted || '0d 0h 0m 0s';
        }
        const secs = Math.max(0, Math.floor(totalSeconds));
        const d = Math.floor(secs / 86400);
        const h = Math.floor((secs % 86400) / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = secs % 60;
        return `${d}d ${h}h ${m}m ${s}s`;
    };

    useEffect(() => {
        if (initialTab && validTabs.includes(initialTab as ActiveTab)) {
            setActiveTab(initialTab as ActiveTab);
        }
    }, [initialTab]);

    // ─── Add Bot Modal State (Departemen -> Many Bots) ───────────────────────
    const [addBotModalOpen, setAddBotModalOpen] = useState(false);
    const addBotForm = useForm({
        label: '',
        discord_token: '',
        guild_id: '',
        is_primary: false,
    });

    useEffect(() => {
        if (inspectedBot?.ok && inspectedBot.username && !addBotForm.data.label.trim()) {
            addBotForm.setData('label', inspectedBot.username);
        }
    }, [inspectedBot]);

    const handleInspectToken = () => {
        const token = addBotForm.data.discord_token.trim();
        if (!token) return;
        setInspectingToken(true);
        router.post(
            '/bot-monitor/bots/inspect',
            { discord_token: token },
            {
                preserveState: true,
                preserveScroll: true,
                only: ['inspectedBot'],
                onFinish: () => setInspectingToken(false),
            }
        );
    };

    const copyOAuthCallbackUrl = () => {
        if (!botOAuthCallbackUrl) return;
        navigator.clipboard?.writeText(botOAuthCallbackUrl);
        setCopiedCallback(true);
        setTimeout(() => setCopiedCallback(false), 2000);
    };

    // ─── Assign / Edit Server Modal State (Bot -> Many Servers) ──────────────
    const [serverModalOpen, setServerModalOpen] = useState(false);
    const [editingServer, setEditingServer] = useState<AssignedServerItem | null>(null);
    const serverForm = useForm({
        guild_id: '',
        server_name: '',
        server_icon: '',
        welcome_channel_id: '',
        ticket_category_id: '',
        closed_category_id: '',
        verified_role_id: '',
        is_active: true,
        is_default_server: false,
    });

    const openAssignManualServer = () => {
        setEditingServer(null);
        serverForm.setData({
            guild_id: '',
            server_name: '',
            server_icon: '',
            welcome_channel_id: '',
            ticket_category_id: '',
            closed_category_id: '',
            verified_role_id: '',
            is_active: true,
            is_default_server: assignedServers.length === 0,
        });
        serverForm.clearErrors();
        setServerModalOpen(true);
    };

    const openEditServerModal = (srv: AssignedServerItem) => {
        setEditingServer(srv);
        serverForm.setData({
            guild_id: srv.guild_id,
            server_name: srv.server_name,
            server_icon: srv.server_icon || '',
            welcome_channel_id: srv.welcome_channel_id || '',
            ticket_category_id: srv.ticket_category_id || '',
            closed_category_id: srv.closed_category_id || '',
            verified_role_id: srv.verified_role_id || '',
            is_active: srv.is_active,
            is_default_server: srv.is_default_server,
        });
        serverForm.clearErrors();
        setServerModalOpen(true);
    };

    const submitAddBot = (e: React.FormEvent) => {
        e.preventDefault();
        addBotForm.post('/bot-monitor/bots', {
            preserveScroll: true,
            onSuccess: () => {
                setAddBotModalOpen(false);
                addBotForm.reset();
            },
        });
    };

    const submitServerForm = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingServer) {
            serverForm.put(`/bot-monitor/servers/${editingServer.id}`, {
                preserveScroll: true,
                onSuccess: () => setServerModalOpen(false),
            });
        } else {
            serverForm.post('/bot-monitor/servers/assign', {
                preserveScroll: true,
                onSuccess: () => setServerModalOpen(false),
            });
        }
    };

    const quickAssignDiscoveredGuild = (g: DiscoveredGuildItem) => {
        setBusyAction(`assign-${g.id}`);
        router.post(
            '/bot-monitor/servers/assign',
            {
                guild_id: g.id,
                server_name: g.name,
                server_icon: g.icon || '',
                is_default_server: assignedServers.length === 0,
            },
            {
                preserveScroll: true,
                onFinish: () => setBusyAction(null),
            }
        );
    };

    const handleSelectBot = (botId: number) => {
        if (botId === activeBotId) return;
        router.post(`/bot-monitor/bots/${botId}/select`, {}, { preserveScroll: true });
    };

    const handleDeleteBot = (bot: BotSummaryItem) => {
        if (
            !confirm(
                tr(
                    `Hapus bot "${bot.label}" beserta semua server assignment-nya?`,
                    `Delete bot "${bot.label}" and all of its server assignments?`
                )
            )
        )
            return;
        router.delete(`/bot-monitor/bots/${bot.id}`, { preserveScroll: true });
    };

    const handleSelectServer = (srv: AssignedServerItem) => {
        router.post(`/bot-monitor/servers/${srv.id}/select`, {}, { preserveScroll: true });
    };

    const handleToggleServerActive = (srv: AssignedServerItem) => {
        router.put(
            `/bot-monitor/servers/${srv.id}`,
            {
                server_name: srv.server_name,
                welcome_channel_id: srv.welcome_channel_id,
                ticket_category_id: srv.ticket_category_id,
                closed_category_id: srv.closed_category_id,
                verified_role_id: srv.verified_role_id,
                is_active: !srv.is_active,
            },
            { preserveScroll: true }
        );
    };

    const handleUnassignServer = (srv: AssignedServerItem) => {
        if (
            !confirm(
                tr(
                    `Lepas (unassign) server "${srv.server_name}" dari bot ini?`,
                    `Unassign server "${srv.server_name}" from this bot?`
                )
            )
        )
            return;
        router.delete(`/bot-monitor/servers/${srv.id}`, { preserveScroll: true });
    };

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
        if (
            !confirm(
                tr(
                    `Hapus command /${c.name} dari database & Discord?`,
                    `Delete command /${c.name} from database & Discord?`
                )
            )
        )
            return;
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
            ? tr(`● Terhubung (PID ${botStatus.pid || '-'})`, `● Connected (PID ${botStatus.pid || '-'})`)
            : botStatus.status === 'connecting'
            ? tr('◌ Menghubungkan ke Discord Gateway...', '◌ Connecting to Discord Gateway...')
            : botStatus.status === 'rest-only'
            ? tr('● Terputus (Token REST Valid)', '● Disconnected (REST Token Valid)')
            : tr('● Offline', '● Offline');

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
        <AppLayout title={t('bot.title')}>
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

                {/* Hierarchy Strip: Departemen -> Banyak Bot -> Banyak Server */}
                <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                            <span className="font-semibold text-gray-900 dark:text-white">
                                🤖 {tr('Daftar Bot di Departemen Ini', 'Bots in This Department')} ({bots.length})
                            </span>
                            <span className="text-gray-300 dark:text-gray-700">|</span>
                            <span>
                                {tr('Hierarki: Departemen → Banyak Bot → Bot Banyak Server', 'Hierarchy: Department → Many Bots → Many Servers')}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                addBotForm.reset();
                                addBotForm.clearErrors();
                                setAddBotModalOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                            + {tr('Tambah Bot Baru', 'Add New Bot')}
                        </button>
                    </div>

                    {bots.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                            {bots.map((b) => {
                                const isSelected = b.id === activeBotId;
                                return (
                                    <div
                                        key={b.id}
                                        className={`group flex items-center gap-2.5 pl-3 pr-2 py-2 rounded-lg border text-xs transition-all ${
                                            isSelected
                                                ? 'border-[#435ebe] bg-[#435ebe]/10 text-[#435ebe] dark:text-blue-300 shadow-xs'
                                                : 'border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-700'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => handleSelectBot(b.id)}
                                            className="flex items-center gap-2 text-left"
                                        >
                                            <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${
                                                    b.has_token ? 'bg-emerald-500' : 'bg-amber-400'
                                                }`}
                                            />
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-semibold">{b.label}</span>
                                                    {b.is_primary && (
                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300">
                                                            PRIMARY
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                                    {b.servers_count} {tr('server', 'server(s)')}
                                                    {b.active_server_name ? ` • ${b.active_server_name}` : ''}
                                                </p>
                                            </div>
                                        </button>
                                        {bots.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteBot(b)}
                                                className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                                                title={tr('Hapus Bot', 'Delete Bot')}
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            {tr(
                                'Belum ada profil bot tersimpan di departemen ini. Klik "+ Tambah Bot Baru" atau simpan konfigurasi token di tab Token & Server Config.',
                                'No bot profile saved in this department yet. Click "+ Add New Bot" or save token in Token & Server Config.'
                            )}
                        </p>
                    )}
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
                                        {botStatus.bot?.tag || tr('Bot Belum Terhubung', 'Bot Not Connected')}
                                    </h2>
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                                        {statusLabel}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                    {tr('Uptime', 'Uptime')}: <strong className="tabular-nums">{formatUptime(liveUptimeSeconds)}</strong> • {tr('Command Aktif', 'Active Commands')}:{' '}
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
                                        {busyAction === 'restart'
                                            ? `⏳ ${tr('Memulai ulang...', 'Restarting...')}`
                                            : `🔄 ${t('bot.restart')}`}
                                    </button>
                                    <button
                                        onClick={() => runAction('disconnect', '/bot-monitor/disconnect')}
                                        disabled={busyAction !== null}
                                        className="px-3.5 py-2 rounded-lg bg-error-600 hover:bg-error-700 disabled:opacity-50 text-white text-xs font-semibold"
                                    >
                                        {busyAction === 'disconnect'
                                            ? `⏳ ${tr('Menghentikan...', 'Stopping...')}`
                                            : `⏹ ${t('bot.disconnect')}`}
                                    </button>
                                </>
                            )}
                            <button
                                onClick={() => runAction('test', '/bot-monitor/test')}
                                disabled={busyAction !== null || !botConfig.has_discord_token}
                                className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                                {busyAction === 'test'
                                    ? `⏳ ${tr('Menguji...', 'Testing...')}`
                                    : `🧪 ${tr('Uji Token', 'Test Token')}`}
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
                                { key: 'servers', label: `🏰 ${tr('Server Assignments', 'Server Assignments')} (${assignedServers.length})` },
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

                {/* ═════════ TAB 2: SERVER ASSIGNMENTS (Bot -> Many Servers) ═════════ */}
                {activeTab === 'servers' && (
                    <div className="space-y-6">
                        {/* Action Bar */}
                        <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                        🏰 {tr('Assign Bot ke Banyak Server Discord', 'Assign Bot to Multiple Discord Servers')}
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        {tr(
                                            'Klik "Invite Bot ke Server" untuk memilih server Discord dan langsung memberi akses. Semua server Aktif berjalan bersamaan.',
                                            'Click "Invite Bot to Server" to pick a Discord server and grant access. All Active servers run simultaneously.'
                                        )}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {botOAuthInviteUrl && (
                                        <a
                                            href={botOAuthInviteUrl}
                                            className="px-3.5 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                                            title={tr('Invite bot & otomatis kembali ke panel untuk assign server terpilih', 'Invite bot & auto-return to assign selected server')}
                                        >
                                            ⚡ {tr('Invite & Auto-Assign (OAuth2)', 'Invite & Auto-Assign (OAuth2)')}
                                        </a>
                                    )}
                                    {botInviteUrl && (
                                        <a
                                            href={botInviteUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1.5"
                                        >
                                            🔗 {tr('Invite Bot ke Server', 'Invite Bot to Server')}
                                        </a>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setShowOAuthGuide((v) => !v)}
                                        title={tr('Cara kerja Invite Bot & OAuth2 Auto-Assign', 'How Invite Bot & OAuth2 Auto-Assign works')}
                                        className={`w-7 h-7 rounded-full border text-xs font-bold flex items-center justify-center transition-colors ${
                                            showOAuthGuide
                                                ? 'bg-[#435ebe] border-[#435ebe] text-white'
                                                : 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:border-[#435ebe] hover:text-[#435ebe]'
                                        }`}
                                    >
                                        ?
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => runAction('discover', '/bot-monitor/servers/discover')}
                                        disabled={busyAction !== null || !botConfig.has_discord_token}
                                        className="px-3.5 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 disabled:opacity-50 text-xs font-semibold text-brand-700 dark:text-brand-300"
                                    >
                                        {busyAction === 'discover'
                                            ? `⏳ ${tr('Mendeteksi...', 'Discovering...')}`
                                            : `🔍 ${tr('Deteksi Server Discord', 'Discover Servers')}`}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openAssignManualServer}
                                        className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold"
                                    >
                                        + {tr('Assign Manual / Link', 'Assign Manual / Link')}
                                    </button>
                                </div>
                            </div>

                            {showOAuthGuide && (
                                <div className="p-4 rounded-lg bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="font-bold text-blue-900 dark:text-blue-200">
                                            💡 {tr('Panduan Invite Bot & Pilih Server Otomatis', 'Bot Invite & Auto-Assign Guide')}
                                        </p>
                                        <a
                                            href="https://discord.com/developers/applications"
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-2.5 py-1 rounded-md bg-[#5865F2] hover:bg-[#4752C4] text-white font-semibold text-[11px] inline-flex items-center gap-1"
                                        >
                                            ↗ Discord Developer Portal
                                        </a>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-blue-900/90 dark:text-blue-100/90">
                                        <div className="p-3 rounded-lg bg-white/80 dark:bg-gray-900/70 border border-blue-100 dark:border-blue-900/50 space-y-1">
                                            <p className="font-semibold">⚡ {tr('Cara 1: Invite & Auto-Assign (OAuth2)', 'Option 1: Invite & Auto-Assign (OAuth2)')}</p>
                                            <p className="text-[11px] text-gray-600 dark:text-gray-300">
                                                {tr(
                                                    'Agar Discord otomatis mengarahkan balik & langsung meng-assign server setelah Anda klik Authorize, daftarkan 1 URL Redirect ini sekali saja di Developer Portal → OAuth2 → Redirects:',
                                                    'So Discord automatically redirects back & assigns the chosen server after Authorize, add this 1 Redirect URL once in Developer Portal → OAuth2 → Redirects:'
                                                )}
                                            </p>
                                            {botOAuthCallbackUrl && (
                                                <div className="flex items-center gap-1.5 pt-1">
                                                    <code className="flex-1 px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 text-[11px] font-mono text-gray-800 dark:text-gray-200 truncate">
                                                        {botOAuthCallbackUrl}
                                                    </code>
                                                    <button
                                                        type="button"
                                                        onClick={copyOAuthCallbackUrl}
                                                        className="px-2.5 py-1 rounded bg-[#435ebe] text-white text-[11px] font-semibold shrink-0"
                                                    >
                                                        {copiedCallback ? '✓ Copied' : 'Copy'}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <div className="p-3 rounded-lg bg-white/80 dark:bg-gray-900/70 border border-blue-100 dark:border-blue-900/50 space-y-1">
                                            <p className="font-semibold">🔗 {tr('Cara 2: Invite Langsung (Tanpa Setup Redirect)', 'Option 2: Direct Invite (Zero Setup)')}</p>
                                            <p className="text-[11px] text-gray-600 dark:text-gray-300">
                                                {tr(
                                                    'Klik "Invite Bot ke Server" → pilih server Discord Anda → klik Authorize. Lalu kembali ke halaman ini dan klik "Deteksi Server Discord" → klik "+ Assign".',
                                                    'Click "Invite Bot to Server" → pick your Discord server → click Authorize. Return here and click "Discover Servers" → click "+ Assign".'
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Assigned Servers Table */}
                        <DataTable
                            title={`${tr('Server yang Sudah Di-Assign ke Bot Ini', 'Servers Assigned to This Bot')} (${assignedServers.length})`}
                            subtitle={tr(
                                'Sync Slash Commands otomatis dikirim ke semua server aktif di bawah',
                                'Sync Slash Commands automatically pushes to all active servers below'
                            )}
                            data={assignedServers}
                            rowKey={(srv) => srv.id}
                            refreshing={busyAction !== null}
                            defaultPerPage={10}
                            perPageOptions={[5, 10, 25, 50]}
                            searchPlaceholder={tr('Cari nama server atau Guild ID...', 'Search server name or Guild ID...')}
                            searchableText={(srv) => `${srv.server_name} ${srv.guild_id}`}
                            emptyMessage={tr(
                                'Belum ada server yang di-assign ke bot ini. Klik "Invite Bot ke Server" atau "+ Assign Manual / Link".',
                                'No servers assigned to this bot yet. Click "Invite Bot to Server" or "+ Assign Manual / Link".'
                            )}
                            columns={[
                                {
                                    key: 'server_name',
                                    header: tr('Server Discord', 'Discord Server'),
                                    sortable: true,
                                    render: (srv) => (
                                        <div className="flex items-center gap-3">
                                            {srv.server_icon ? (
                                                <img
                                                    src={srv.server_icon}
                                                    alt={srv.server_name}
                                                    loading="lazy"
                                                    className="w-9 h-9 rounded-lg object-cover border border-gray-200 dark:border-gray-700"
                                                />
                                            ) : (
                                                <div className="w-9 h-9 rounded-lg bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300 font-bold text-xs flex items-center justify-center">
                                                    {srv.server_name.slice(0, 2).toUpperCase()}
                                                </div>
                                            )}
                                            <div>
                                                <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                                                    {srv.server_name}
                                                    {srv.is_default_server && (
                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300">
                                                            DEFAULT
                                                        </span>
                                                    )}
                                                </p>
                                                {srv.member_count > 0 && (
                                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                                        {srv.member_count} members
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'guild_id',
                                    header: tr('Guild ID', 'Guild ID'),
                                    sortable: true,
                                    render: (srv) => (
                                        <span className="font-mono text-xs text-gray-600 dark:text-gray-300">
                                            {srv.guild_id}
                                        </span>
                                    ),
                                },
                                {
                                    key: 'config',
                                    header: tr('Config Channel / Role', 'Channel / Role Config'),
                                    render: (srv) => (
                                        <div className="text-xs text-gray-500 dark:text-gray-400 space-y-0.5">
                                            <div>Welcome: <span className="font-mono">{srv.welcome_channel_id || '—'}</span></div>
                                            <div>Verified Role: <span className="font-mono">{srv.verified_role_id || '—'}</span></div>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'is_active',
                                    header: 'Status',
                                    sortable: true,
                                    sortValue: (srv) => (srv.is_active ? 1 : 0),
                                    render: (srv) => (
                                        <button
                                            type="button"
                                            onClick={() => handleToggleServerActive(srv)}
                                            title={tr('Klik untuk aktif/nonaktifkan server ini', 'Click to toggle active state')}
                                            className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                                                srv.is_active
                                                    ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
                                            }`}
                                        >
                                            {srv.is_active ? `● ${tr('Aktif', 'Active')}` : `○ ${tr('Nonaktif', 'Inactive')}`}
                                        </button>
                                    ),
                                },
                                {
                                    key: 'actions',
                                    header: tr('Aksi', 'Actions'),
                                    align: 'right',
                                    render: (srv) => (
                                        <div className="inline-flex items-center gap-1.5">
                                            {!srv.is_default_server && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectServer(srv)}
                                                    className="px-2.5 py-1.5 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe]/20 text-[#435ebe] dark:text-blue-300 text-xs font-semibold"
                                                    title={tr('Server yang dibuka pertama kali secara default', 'Default server opened first')}
                                                >
                                                    {tr('Set Default', 'Set Default')}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => openEditServerModal(srv)}
                                                className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleUnassignServer(srv)}
                                                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                            >
                                                Unassign
                                            </button>
                                        </div>
                                    ),
                                },
                            ]}
                        />

                        {/* Discovered Servers from Discord API */}
                        <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                                        🌐 {tr('Server Discord Terdeteksi dari Bot', 'Discord Servers Detected for This Bot')} ({discoveredGuilds.length})
                                    </h4>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {tr(
                                            'Daftar server tempat bot ini sudah di-invite. Klik Assign untuk menghubungkan ke bot & departemen ini.',
                                            'Servers where this bot is currently invited. Click Assign to link them to this bot & department.'
                                        )}
                                    </p>
                                </div>
                            </div>

                            {discoveredGuilds.length === 0 ? (
                                <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
                                    {tr(
                                        'Belum ada server terdeteksi. Pastikan token bot valid dan bot sudah di-invite ke server Discord, lalu klik "Deteksi Server Discord".',
                                        'No servers detected yet. Ensure the bot token is valid, invite the bot to a server, then click "Discover Servers".'
                                    )}
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {discoveredGuilds.map((g) => (
                                        <div
                                            key={g.id}
                                            className="p-3.5 rounded-lg border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                {g.icon ? (
                                                    <img
                                                        src={g.icon}
                                                        alt={g.name}
                                                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                                                    />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                        {g.name.slice(0, 2).toUpperCase()}
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                                                        {g.name}
                                                    </p>
                                                    <p className="text-[11px] font-mono text-gray-400 truncate">{g.id}</p>
                                                </div>
                                            </div>
                                            {g.is_assigned ? (
                                                <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 text-[11px] font-semibold shrink-0">
                                                    ✓ Assigned
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={busyAction === `assign-${g.id}`}
                                                    onClick={() => quickAssignDiscoveredGuild(g)}
                                                    className="px-3 py-1.5 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                                                >
                                                    {busyAction === `assign-${g.id}` ? '...' : '+ Assign'}
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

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
                                    {botStatus.guild
                                        ? `${botStatus.guild.memberCount} ${tr('member', 'members')} • ${botStatus.guild.rolesCount} ${tr('role', 'roles')}`
                                        : '—'}
                                </p>
                            </div>
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.channels')}</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                                    {botStatus.guild?.channels.total ?? 0}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {tr('Teks', 'Text')}: {botStatus.guild?.channels.text ?? 0} • {tr('Suara', 'Voice')}: {botStatus.guild?.channels.voice ?? 0}
                                </p>
                            </div>
                            <div className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                                <p className="text-xs text-gray-400 uppercase font-medium">{t('bot.liveDatabase')}</p>
                                <p className="text-2xl font-bold text-brand-500 mt-1">
                                    {botStatus.stats.verifiedPlayers} {tr('Member', 'Members')}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {botStatus.stats.activeTickets} {tr('tiket menunggu', 'pending tickets')}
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
                                    <h3 className="text-sm font-bold text-white">
                                        {tr('Output Konsol Bot Langsung', 'Live Bot Console Output')}
                                    </h3>
                                    <p className="text-[11px] text-gray-400 font-mono">Binary: {phpCliBinary}</p>
                                </div>
                                <button
                                    onClick={() => router.delete('/bot-monitor/logs', { preserveScroll: true })}
                                    className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs text-gray-300 font-medium"
                                >
                                    {tr('Bersihkan Log', 'Clear Logs')}
                                </button>
                            </div>
                            <pre className="max-h-96 overflow-y-auto p-4 rounded-lg bg-black/60 text-xs font-mono text-emerald-300 leading-relaxed whitespace-pre-wrap">
                                {botLogs.length > 0
                                    ? botLogs.join('\n')
                                    : tr(
                                          'Belum ada log bot. Klik Hubungkan Bot untuk menjalankan daemon.',
                                          'No bot logs yet. Click Connect Bot to start the daemon.'
                                      )}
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
                                        {tr('Tentang Bot', 'About Me')}
                                    </p>
                                    <p className="text-xs text-gray-300 mt-1 whitespace-pre-wrap">
                                        {profileForm.data.description || tr('Belum ada deskripsi / bio bot.', 'No bot description / bio yet.')}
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
                                    {tr('Edit Identitas, Logo, Banner & Status Bot', 'Edit Bot Identity, Logo, Banner & Status')}
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    {tr(
                                        'Perubahan nama, logo, banner, dan deskripsi langsung dikirim ke Discord API v10 (PATCH /users/@me & PATCH /applications/@me).',
                                        'Name, logo, banner, and bio changes are pushed directly to Discord API v10 (PATCH /users/@me & PATCH /applications/@me).'
                                    )}
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Bot (Username Discord)', 'Bot Name (Discord Username)')}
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
                                        {tr('Discord membatasi ganti username bot maks 2x per jam.', 'Discord limits bot username changes to max 2 times per hour.')}
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Status Presence', 'Presence Status')}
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
                                        {tr('Tipe Aktivitas', 'Activity Type')}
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
                                        {tr('Teks Aktivitas (Custom Status)', 'Activity Text (Custom Status)')}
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
                                    {tr('Deskripsi / Bio Bot ("About Me" — maks 400 karakter)', 'Bot Description / Bio ("About Me" — max 400 chars)')}
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={400}
                                    value={profileForm.data.description}
                                    onChange={(e) => profileForm.setData('description', e.target.value)}
                                    placeholder={tr(
                                        'Official Modern Warships Clan Bot untuk verifikasi otomatis, OCR rank & battle records, serta manajemen RBAC.',
                                        'Official Modern Warships Clan Bot for automated verification, OCR rank & battle records, and RBAC management.'
                                    )}
                                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                                <p className="text-[11px] text-gray-400 text-right mt-0.5">
                                    {profileForm.data.description.length} / 400
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Upload Logo / Avatar Bot (PNG/JPG/WEBP/GIF)', 'Upload Bot Logo / Avatar (PNG/JPG/WEBP/GIF)')}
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
                                            {tr('Hapus Avatar Bot', 'Remove Bot Avatar')}
                                        </button>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Upload Banner Bot (PNG/JPG/WEBP/GIF)', 'Upload Bot Banner (PNG/JPG/WEBP/GIF)')}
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
                                            {tr('Hapus Banner Bot', 'Remove Bot Banner')}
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
                                    {profileForm.processing
                                        ? `⏳ ${tr('Menyimpan ke Discord...', 'Saving to Discord...')}`
                                        : `💾 ${tr('Simpan Profil & Push ke Discord', 'Save Profile & Push to Discord')}`}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* ═════════ TAB 3: COMMANDS & FUNGSI COMMAND ═════════ */}
                {activeTab === 'commands' && (
                    <DataTable
                        data={botCommands}
                        rowKey={(c) => c.id}
                        refreshing={busyAction === 'sync'}
                        defaultPerPage={10}
                        perPageOptions={[10, 25, 50]}
                        searchValue={cmdSearch}
                        onSearchChange={setCmdSearch}
                        searchPlaceholder={tr('Cari nama command, deskripsi, atau fungsi...', 'Search command name, description, or handler...')}
                        searchableText={(c) =>
                            `${c.name} ${c.description} ${c.handler_type} ${handlerTypes[c.handler_type]?.label || ''} ${c.response_template || ''}`
                        }
                        emptyMessage={tr('Belum ada slash command.', 'No slash commands yet.')}
                        toolbarRight={
                            <>
                                <button
                                    type="button"
                                    onClick={() => runAction('sync', '/bot-monitor/sync-commands')}
                                    disabled={busyAction !== null || !botConfig.has_discord_token}
                                    className="px-3.5 py-1.5 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold disabled:opacity-50"
                                >
                                    🔄 {tr('Sync ke Discord', 'Sync to Discord')}
                                </button>
                                <button
                                    type="button"
                                    onClick={openCreateCommand}
                                    className="px-3.5 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm"
                                >
                                    + {tr('Tambah Command', 'Add Command')}
                                </button>
                            </>
                        }
                        columns={[
                            {
                                key: 'name',
                                header: tr('Command', 'Command'),
                                sortable: true,
                                render: (c) => (
                                    <div>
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
                                    </div>
                                ),
                            },
                            {
                                key: 'handler_type',
                                header: tr('Fungsi / Handler', 'Handler / Function'),
                                sortable: true,
                                render: (c) => {
                                    const meta = handlerTypes[c.handler_type];
                                    return (
                                        <div>
                                            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                                {meta?.label || c.handler_type}
                                            </p>
                                            {!c.handler_type.startsWith('builtin:') && c.response_template && (
                                                <p className="text-[11px] text-gray-400 truncate max-w-xs mt-0.5">
                                                    {c.response_template}
                                                </p>
                                            )}
                                        </div>
                                    );
                                },
                            },
                            {
                                key: 'access',
                                header: tr('Akses', 'Access'),
                                render: (c) => (
                                    <span className="text-xs text-gray-600 dark:text-gray-300">
                                        {c.default_member_permissions === '8'
                                            ? '👑 Administrator'
                                            : c.default_member_permissions === '16'
                                            ? '🔧 Manage Channels'
                                            : `🌐 ${tr('Semua Member', 'All Members')}`}
                                    </span>
                                ),
                            },
                            {
                                key: 'is_enabled',
                                header: tr('Status', 'Status'),
                                sortable: true,
                                sortValue: (c) => (c.is_enabled ? 1 : 0),
                                render: (c) => (
                                    <button
                                        type="button"
                                        onClick={() => toggleCommandEnabled(c)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                                            c.is_enabled
                                                ? 'bg-success-500/15 text-success-600 dark:text-success-400'
                                                : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                                        }`}
                                    >
                                        {c.is_enabled ? `● ${tr('Aktif', 'Active')}` : `○ ${tr('Nonaktif', 'Inactive')}`}
                                    </button>
                                ),
                            },
                            {
                                key: 'actions',
                                header: tr('Aksi', 'Actions'),
                                align: 'right',
                                render: (c) => (
                                    <div className="inline-flex items-center gap-2 justify-end">
                                        <button
                                            type="button"
                                            onClick={() => openEditCommand(c)}
                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                        >
                                            {tr('Ubah', 'Edit')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => deleteCommand(c)}
                                            className="px-3 py-1.5 rounded-lg bg-error-500/10 hover:bg-error-500/20 text-error-600 dark:text-error-400 text-xs font-medium"
                                        >
                                            {tr('Hapus', 'Delete')}
                                        </button>
                                    </div>
                                ),
                            },
                        ]}
                    />
                )}

                {/* ═════════ TAB 4: TOKEN & SERVER CONFIG ═════════ */}
                {activeTab === 'config' && (
                    <div className="p-6 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-5">
                        <div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                {tr('Konfigurasi Token & ID Server Discord (Terenkripsi)', 'Discord Bot Token & Server ID Configuration (Encrypted)')}
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {tr(
                                    'Token bot & Gemini API Key disimpan terenkripsi (AES-256) di tabel discord.discord_bot_settings khusus departemen aktif.',
                                    'Bot token & Gemini API Key are stored encrypted (AES-256) in discord.discord_bot_settings for the active department.'
                                )}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                                        Discord Bot Token{' '}
                                        {botConfig.has_discord_token && (
                                            <span className="text-success-600">
                                                ({tr('Tersimpan', 'Saved')}: {botConfig.discord_token_preview})
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setShowConfigTokenGuide((v) => !v)}
                                            title={tr('Cara mendapatkan Discord Bot Token', 'How to get a Discord Bot Token')}
                                            className={`w-4 h-4 rounded-full border text-[10px] font-bold inline-flex items-center justify-center transition-colors ${
                                                showConfigTokenGuide
                                                    ? 'bg-[#435ebe] border-[#435ebe] text-white'
                                                    : 'border-gray-300 dark:border-gray-600 text-gray-500 hover:border-[#435ebe] hover:text-[#435ebe]'
                                            }`}
                                        >
                                            ?
                                        </button>
                                    </label>
                                    <a
                                        href="https://discord.com/developers/applications"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-[11px] font-semibold text-[#5865F2] hover:underline"
                                    >
                                        ↗ Developer Portal
                                    </a>
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type={showTokenInput ? 'text' : 'password'}
                                        placeholder={
                                            botConfig.has_discord_token
                                                ? tr('Kosongkan jika tidak ganti token', 'Leave blank to keep existing token')
                                                : tr('Masukkan Discord Bot Token...', 'Enter Discord Bot Token...')
                                        }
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
                                {showConfigTokenGuide && (
                                    <div className="mt-2 p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-[11px] text-blue-900 dark:text-blue-200 space-y-1.5">
                                        <p className="font-bold">🔑 {tr('Cara Mendapatkan Discord Bot Token:', 'How to get a Discord Bot Token:')}</p>
                                        <ol className="list-decimal list-inside space-y-0.5 text-gray-700 dark:text-gray-300">
                                            <li>{tr('Klik "Developer Portal" di atas lalu pilih aplikasi bot Anda (atau klik New Application).', 'Click "Developer Portal" above and open your app (or click New Application).')}</li>
                                            <li>{tr('Buka menu Bot di sidebar kiri → klik Reset Token → salin tokennya.', 'Open the Bot menu on the left → click Reset Token → copy the token.')}</li>
                                            <li>{tr('Aktifkan Privileged Intents: Server Members Intent & Message Content Intent → Save.', 'Enable Privileged Intents: Server Members Intent & Message Content Intent → Save.')}</li>
                                        </ol>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    Discord Guild (Server) ID
                                </label>
                                <input
                                    type="text"
                                    placeholder={tr('Otomatis deteksi jika dikosongkan', 'Auto-detect if left empty')}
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
                                    placeholder={tr('Kosongkan jika tidak ganti', 'Leave blank to keep existing')}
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
                                💾 {tr('Simpan Saja', 'Save Only')}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveConfig(true)}
                                disabled={configForm.processing}
                                className="px-5 py-2.5 rounded-lg bg-success-600 hover:bg-success-700 text-white text-xs font-semibold shadow-sm"
                            >
                                ⚡ {tr('Simpan & Hubungkan Bot', 'Save & Connect Bot')}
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
                            {editingCmd
                                ? `${tr('Edit Command', 'Edit Command')}: /${editingCmd.name}`
                                : tr('Tambah Slash Command Baru', 'Add New Slash Command')}
                        </h2>
                        <form onSubmit={submitCommand} className="space-y-4 mt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Command (tanpa /) *', 'Command Name (without /) *')}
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
                                        {tr('Permission Discord', 'Discord Permission')}
                                    </label>
                                    <select
                                        value={cmdForm.data.default_member_permissions}
                                        onChange={(e) => cmdForm.setData('default_member_permissions', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                    >
                                        <option value="">🌐 {tr('Semua Member', 'All Members')}</option>
                                        <option value="16">🔧 Manage Channels</option>
                                        <option value="8">👑 {tr('Khusus Administrator', 'Administrator Only')}</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Deskripsi Command (tampil di Discord) *', 'Command Description (shown in Discord) *')}
                                </label>
                                <input
                                    type="text"
                                    required
                                    maxLength={100}
                                    placeholder={tr('Tampilkan peraturan resmi clan ARIES', 'Show official ARIES clan rules')}
                                    value={cmdForm.data.description}
                                    onChange={(e) => cmdForm.setData('description', e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                />
                            </div>

                            <CustomSelect
                                label={tr('Fungsi / Handler Command *', 'Command Handler / Function *')}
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
                                            label={tr('Role Discord yang Diberikan *', 'Discord Role to Assign *')}
                                            options={discordRoleOptions}
                                            value={cmdForm.data.action_config.discord_role_id}
                                            onChange={(val: string) =>
                                                cmdForm.setData('action_config', {
                                                    ...cmdForm.data.action_config,
                                                    discord_role_id: val,
                                                })
                                            }
                                            placeholder={tr('Pilih Role Discord...', 'Select Discord Role...')}
                                            searchable
                                            size="sm"
                                        />
                                    )}

                                    {cmdForm.data.handler_type === 'reply_embed' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="sm:col-span-2">
                                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                    {tr('Judul Embed', 'Embed Title')}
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
                                                    placeholder={tr('Informasi Clan', 'Clan Information')}
                                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                                    {tr('Warna Embed', 'Embed Color')}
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
                                            {tr('Isi Pesan / Template Respon', 'Message / Response Template')}
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={cmdForm.data.response_template}
                                            onChange={(e) => cmdForm.setData('response_template', e.target.value)}
                                            placeholder={tr('Halo {user}! Total member aktif: {players}...', 'Hello {user}! Total active members: {players}...')}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                        />
                                        <p className="text-[10px] text-gray-400 mt-1 font-mono">
                                            {tr('Variabel', 'Variables')}: {'{user} {username} {server} {clan} {players} {tickets} {records} {wars}'}
                                        </p>
                                    </div>

                                    {cmdForm.data.handler_type === 'reply_embed' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                                                    {tr('Footer (opsional)', 'Footer (optional)')}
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
                                                    {tr('URL Gambar (opsional)', 'Image URL (optional)')}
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
                                            {tr(
                                                'Ephemeral (balasan hanya terlihat oleh user yang mengetik command)',
                                                'Ephemeral (reply visible only to the user who ran the command)'
                                            )}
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
                                    {tr('Command Aktif', 'Command Active')}
                                </label>
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={cmdForm.data.sync_now}
                                        onChange={(e) => cmdForm.setData('sync_now', e.target.checked)}
                                        className="rounded border-gray-300 text-brand-500"
                                    />
                                    {tr('Langsung Sync Slash Command ke Discord', 'Sync Slash Command to Discord Immediately')}
                                </label>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCmdModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={cmdForm.processing}
                                    className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {cmdForm.processing
                                        ? tr('Menyimpan...', 'Saving...')
                                        : editingCmd
                                        ? tr('Simpan Perubahan', 'Save Changes')
                                        : tr('Buat Command', 'Create Command')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* ═════════ ADD NEW BOT MODAL (Departemen -> Banyak Bot) ═════════ */}
            {addBotModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xl overflow-hidden my-6">
                        <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                                    🤖 {tr('Tambah Bot Baru ke Departemen', 'Add New Bot to Department')}
                                </h3>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                    {tr('Paste Bot Token → nama bot, avatar & server langsung terdeteksi otomatis', 'Paste Bot Token → bot name, avatar & servers are auto-detected')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAddBotModalOpen(false)}
                                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                            >
                                ✕
                            </button>
                        </div>
                        <form onSubmit={submitAddBot} className="p-5 space-y-4">
                            {/* Discord Bot Token with ? Help Guide + 1-Click Portal Shortcut + Live Inspect */}
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                                        Discord Bot Token
                                        <button
                                            type="button"
                                            onClick={() => setShowTokenGuide((v) => !v)}
                                            title={tr('Lihat cara mendapatkan Discord Bot Token', 'Show how to get a Discord Bot Token')}
                                            className={`w-5 h-5 rounded-full border text-[11px] font-bold inline-flex items-center justify-center transition-colors ${
                                                showTokenGuide
                                                    ? 'bg-[#435ebe] border-[#435ebe] text-white'
                                                    : 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:border-[#435ebe] hover:text-[#435ebe]'
                                            }`}
                                        >
                                            ?
                                        </button>
                                    </label>
                                    <a
                                        href="https://discord.com/developers/applications"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-0.5 rounded bg-[#5865F2]/10 hover:bg-[#5865F2]/20 text-[#5865F2] dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center gap-1"
                                    >
                                        ↗ {tr('Buka Developer Portal', 'Open Developer Portal')}
                                    </a>
                                </div>

                                {showTokenGuide && (
                                    <div className="mb-2.5 p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-xs space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="font-bold text-blue-900 dark:text-blue-200">
                                                🔑 {tr('Cara Membuat & Mendapatkan Bot Token (1 Menit)', 'How to Create & Get a Bot Token (1 Min)')}
                                            </p>
                                            <a
                                                href="https://discord.com/developers/applications"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="px-2.5 py-1 rounded bg-[#5865F2] hover:bg-[#4752C4] text-white text-[11px] font-semibold shrink-0"
                                            >
                                                ↗ Developer Portal
                                            </a>
                                        </div>
                                        <ol className="list-decimal list-inside space-y-1 text-[11px] text-gray-700 dark:text-gray-300 leading-relaxed">
                                            <li>{tr('Klik tombol "Developer Portal" di atas, lalu klik "New Application" dan beri nama bot.', 'Click "Developer Portal" above, click "New Application", and name your bot.')}</li>
                                            <li>{tr('Buka menu "Bot" di sidebar kiri → klik "Reset Token" → Copy token-nya.', 'Open the "Bot" menu on the left → click "Reset Token" → Copy the token.')}</li>
                                            <li>{tr('Scroll ke bawah di menu Bot, aktifkan "Server Members Intent" & "Message Content Intent" lalu klik Save.', 'Scroll down on the Bot page, enable "Server Members Intent" & "Message Content Intent", then click Save.')}</li>
                                            <li>{tr('Paste token ke kolom di bawah → klik "Cek Token" untuk mendeteksi nama bot & link Invite Server otomatis!', 'Paste the token below → click "Check Token" to auto-fill bot name & get the 1-click Server Invite link!')}</li>
                                        </ol>
                                    </div>
                                )}

                                <div className="flex gap-2">
                                    <input
                                        type="password"
                                        value={addBotForm.data.discord_token}
                                        onChange={(e) => addBotForm.setData('discord_token', e.target.value)}
                                        placeholder={tr('Paste Discord Bot Token (opsional, bisa diisi nanti)', 'Paste Discord Bot Token (optional)')}
                                        className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleInspectToken}
                                        disabled={inspectingToken || !addBotForm.data.discord_token.trim()}
                                        className="px-3 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 text-brand-700 dark:text-brand-300 text-xs font-semibold shrink-0 disabled:opacity-50"
                                    >
                                        {inspectingToken ? '⏳...' : `🔍 ${tr('Cek Token', 'Check Token')}`}
                                    </button>
                                </div>

                                {/* Auto-detected bot card from Inspect Token */}
                                {inspectedBot && (
                                    <div
                                        className={`mt-2.5 p-3 rounded-lg border text-xs ${
                                            inspectedBot.ok
                                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                                                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300'
                                        }`}
                                    >
                                        {inspectedBot.ok ? (
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        {inspectedBot.avatar && (
                                                            <img
                                                                src={inspectedBot.avatar}
                                                                alt={inspectedBot.username}
                                                                className="w-8 h-8 rounded-full object-cover border border-emerald-300"
                                                            />
                                                        )}
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                                                                ✓ {inspectedBot.tag || inspectedBot.username}
                                                            </p>
                                                            <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                                                                App ID: {inspectedBot.id}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    {inspectedBot.invite_url && (
                                                        <a
                                                            href={inspectedBot.invite_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="px-2.5 py-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-[11px] font-semibold shrink-0"
                                                        >
                                                            🔗 {tr('Invite ke Server', 'Invite to Server')}
                                                        </a>
                                                    )}
                                                </div>
                                                {inspectedBot.guilds && inspectedBot.guilds.length > 0 && (
                                                    <div className="pt-1.5 border-t border-emerald-200/70 dark:border-emerald-800/50">
                                                        <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">
                                                            {tr('Server terdeteksi (klik untuk pilih, atau otomatis masuk semua):', 'Detected servers (click to pick, or all auto-assigned):')}
                                                        </p>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {inspectedBot.guilds.map((g) => (
                                                                <button
                                                                    key={g.id}
                                                                    type="button"
                                                                    onClick={() => addBotForm.setData('guild_id', g.id)}
                                                                    className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                                                                        addBotForm.data.guild_id === g.id
                                                                            ? 'bg-[#435ebe] border-[#435ebe] text-white'
                                                                            : 'bg-white dark:bg-gray-900 border-emerald-200 dark:border-emerald-800 text-gray-700 dark:text-gray-200 hover:border-[#435ebe]'
                                                                    }`}
                                                                >
                                                                    🏰 {g.name}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <p>⚠️ {inspectedBot.message}</p>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Nama / Label Bot', 'Bot Name / Label')} <span className="font-normal text-gray-400">({tr('otomatis jika Token diisi', 'auto-filled if Token provided')})</span>
                                </label>
                                <input
                                    type="text"
                                    required={!addBotForm.data.discord_token.trim()}
                                    value={addBotForm.data.label}
                                    onChange={(e) => addBotForm.setData('label', e.target.value)}
                                    placeholder={tr('Contoh: ARIES Verification Bot, ARIES Clan War Bot', 'e.g. ARIES Verification Bot, ARIES Clan War Bot')}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                />
                                {addBotForm.errors.label && (
                                    <p className="text-xs text-red-500 mt-1">{addBotForm.errors.label}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    {tr('Server Discord Awal (Opsional — Guild ID atau Link Discord)', 'Initial Discord Server (Optional — Guild ID or Discord Link)')}
                                </label>
                                <input
                                    type="text"
                                    value={addBotForm.data.guild_id}
                                    onChange={(e) => addBotForm.setData('guild_id', e.target.value)}
                                    placeholder={tr('Kosongkan untuk pilih server via tombol "Invite Bot", atau paste link discord.gg / channel', 'Leave blank to invite via link, or paste discord.gg / channel URL / Guild ID')}
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                />
                                <p className="text-[11px] text-gray-400 mt-1">
                                    💡 {tr('Setelah klik Tambah Bot, Anda langsung diarahkan ke tombol "Invite Bot ke Server" untuk memilih server Discord secara otomatis.', 'After clicking Add Bot, you will be taken straight to the "Invite Bot to Server" button to pick your Discord server automatically.')}
                                </p>
                                {addBotForm.errors.guild_id && (
                                    <p className="text-xs text-red-500 mt-1">{addBotForm.errors.guild_id}</p>
                                )}
                            </div>

                            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={addBotForm.data.is_primary}
                                    onChange={(e) => addBotForm.setData('is_primary', e.target.checked)}
                                    className="rounded border-gray-300 text-[#435ebe]"
                                />
                                {tr('Jadikan sebagai Primary Bot departemen ini', 'Set as Primary Bot for this department')}
                            </label>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setAddBotModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={addBotForm.processing}
                                    className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {addBotForm.processing ? tr('Menyimpan...', 'Saving...') : tr('Tambah Bot & Pilih Server →', 'Add Bot & Pick Server →')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ═════════ ASSIGN / EDIT SERVER MODAL (Bot -> Banyak Server) ═════════ */}
            {serverModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xl overflow-hidden">
                        <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                            <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                                🏰 {editingServer ? tr('Edit Konfigurasi Server', 'Edit Server Config') : tr('Assign Server Discord ke Bot', 'Assign Discord Server to Bot')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setServerModalOpen(false)}
                                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                            >
                                ✕
                            </button>
                        </div>
                        <form onSubmit={submitServerForm} className="p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Guild ID atau Link Discord *', 'Guild ID or Discord Link *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={!!editingServer}
                                        value={serverForm.data.guild_id}
                                        onChange={(e) => serverForm.setData('guild_id', e.target.value)}
                                        placeholder="1230512877606277130 / discord.gg/... / discord.com/channels/..."
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                    />
                                    {serverForm.errors.guild_id && (
                                        <p className="text-xs text-red-500 mt-1">{serverForm.errors.guild_id}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        {tr('Nama Server (Opsional)', 'Server Name (Optional)')}
                                    </label>
                                    <input
                                        type="text"
                                        value={serverForm.data.server_name}
                                        onChange={(e) => serverForm.setData('server_name', e.target.value)}
                                        placeholder={tr('Auto-detect dari Discord', 'Auto-detect from Discord')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Welcome Channel ID
                                    </label>
                                    <input
                                        type="text"
                                        value={serverForm.data.welcome_channel_id}
                                        onChange={(e) => serverForm.setData('welcome_channel_id', e.target.value)}
                                        placeholder={tr('Snowflake ID (opsional)', 'Snowflake ID (optional)')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Verified Role ID
                                    </label>
                                    <input
                                        type="text"
                                        value={serverForm.data.verified_role_id}
                                        onChange={(e) => serverForm.setData('verified_role_id', e.target.value)}
                                        placeholder={tr('Snowflake ID (opsional)', 'Snowflake ID (optional)')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Ticket Category ID
                                    </label>
                                    <input
                                        type="text"
                                        value={serverForm.data.ticket_category_id}
                                        onChange={(e) => serverForm.setData('ticket_category_id', e.target.value)}
                                        placeholder={tr('Snowflake ID (opsional)', 'Snowflake ID (optional)')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Closed Category ID
                                    </label>
                                    <input
                                        type="text"
                                        value={serverForm.data.closed_category_id}
                                        onChange={(e) => serverForm.setData('closed_category_id', e.target.value)}
                                        placeholder={tr('Snowflake ID (opsional)', 'Snowflake ID (optional)')}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={serverForm.data.is_default_server}
                                        onChange={(e) => serverForm.setData('is_default_server', e.target.checked)}
                                        className="rounded border-gray-300 text-[#435ebe]"
                                    />
                                    {tr('Jadikan Server Aktif (Default Target)', 'Set as Active Target Server')}
                                </label>
                                {editingServer && (
                                    <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={serverForm.data.is_active}
                                            onChange={(e) => serverForm.setData('is_active', e.target.checked)}
                                            className="rounded border-gray-300 text-[#435ebe]"
                                        />
                                        {tr('Server Aktif', 'Server Enabled')}
                                    </label>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setServerModalOpen(false)}
                                    className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={serverForm.processing}
                                    className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {serverForm.processing
                                        ? tr('Menyimpan...', 'Saving...')
                                        : editingServer
                                        ? tr('Simpan Pengaturan', 'Save Changes')
                                        : tr('Assign Server', 'Assign Server')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
