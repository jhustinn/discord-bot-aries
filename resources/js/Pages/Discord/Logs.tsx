import React, { useEffect, useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable, { DataTableColumn } from '../../components/ui/table/DataTable';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';
import AuditLogDetailModal, { AuditLogEntry } from '../../components/tickets/AuditLogDetailModal';

interface ServerOption {
    id: string;
    name: string;
    icon: string | null;
    is_default?: boolean;
}

interface ChannelOption {
    id: string;
    name: string;
    type: number;
}

interface ActivityEntry extends AuditLogEntry {
    channel_id?: string | null;
    channel_name?: string | null;
}

interface ActivityStats {
    total: number;
    today: number;
    chat: number;
    members_voice: number;
    moderation_structure: number;
    by_category: Record<string, number>;
}

interface BotDaemonStatus {
    running: boolean;
    needsRestart: boolean;
    pid: number | null;
}

interface DiscordServerAuditEntry {
    id: string;
    guild_id: string;
    guild_name: string;
    action_type: number;
    action: string;
    action_category: string;
    label_id: string;
    label_en: string;
    status: string;
    executor: {
        id: string;
        username: string;
        displayName: string;
        avatar: string;
        isBot?: boolean;
    };
    target_id: string | null;
    target_type: string;
    target_name: string | null;
    reason: string | null;
    changes: Array<{ key: string; old_value: any; new_value: any }>;
    options: Record<string, any>;
    old_value: string | null;
    new_value: string | null;
    created_at: string | null;
}

interface Props {
    servers?: ServerOption[];
    selectedGuild?: string;
    activeGuildId?: string | null;
    activities?: ActivityEntry[];
    stats?: ActivityStats;
    botDaemon?: BotDaemonStatus;
    liveAuditLogs?: DiscordServerAuditEntry[];
    liveAuditError?: string | null;
    channels?: ChannelOption[];
    initialTab?: 'all' | 'chat' | 'voice_members' | 'audit';
    canManageLogs?: boolean;
}

const ALL_CATEGORIES = ['ALL', 'CHAT', 'MEMBERS', 'VOICE', 'MODERATION', 'ROLES', 'DISCORD', 'INVITES', 'BOT', 'SYSTEM'];
const AUDIT_CATEGORIES = ['ALL', 'MODERATION', 'MEMBERS', 'DISCORD', 'ROLES', 'VOICE', 'INVITES', 'BOT', 'SYSTEM'];

const ACTION_META: Record<string, { icon: string; badge: string; id: string; en: string }> = {
    SERVER_MESSAGE_SENT: { icon: '💬', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/35 dark:text-sky-300', id: 'Pesan Terkirim', en: 'Message Sent' },
    SERVER_MESSAGE_EDITED: { icon: '✏️', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/35 dark:text-blue-300', id: 'Pesan Diedit', en: 'Message Edited' },
    SERVER_MESSAGE_DELETED: { icon: '🗑️', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/35 dark:text-rose-300', id: 'Pesan Dihapus', en: 'Message Deleted' },
    SERVER_MESSAGES_BULK_DELETED: { icon: '🧹', badge: 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300', id: 'Hapus Massal', en: 'Bulk Delete' },
    SERVER_REACTION_ADDED: { icon: '✨', badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/35 dark:text-indigo-300', id: 'Reaksi Ditambah', en: 'Reaction Added' },
    SERVER_REACTION_REMOVED: { icon: '↩️', badge: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300', id: 'Reaksi Dilepas', en: 'Reaction Removed' },
    SERVER_CHANNEL_PINS_UPDATED: { icon: '📌', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300', id: 'Pin Diubah', en: 'Pins Updated' },
    SERVER_MEMBER_JOINED: { icon: '👋', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300', id: 'Member Masuk', en: 'Member Joined' },
    SERVER_MEMBER_LEFT: { icon: '🚪', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300', id: 'Member Keluar', en: 'Member Left' },
    SERVER_MEMBER_NICKNAME_CHANGED: { icon: '🏷️', badge: 'bg-teal-100 text-teal-700 dark:bg-teal-900/35 dark:text-teal-300', id: 'Nickname Diubah', en: 'Nickname Changed' },
    SERVER_MEMBER_TIMEOUT_UPDATED: { icon: '⏳', badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/35 dark:text-orange-300', id: 'Timeout Diubah', en: 'Timeout Updated' },
    SERVER_MEMBER_BOOST_UPDATED: { icon: '🚀', badge: 'bg-pink-100 text-pink-700 dark:bg-pink-900/35 dark:text-pink-300', id: 'Server Boost', en: 'Server Boost' },
    SERVER_MEMBER_ROLES_UPDATED: { icon: '🎭', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/35 dark:text-purple-300', id: 'Role Diubah', en: 'Roles Updated' },
    SERVER_MEMBER_BANNED: { icon: '🔨', badge: 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300', id: 'Member Di-Ban', en: 'Member Banned' },
    SERVER_MEMBER_UNBANNED: { icon: '🕊️', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300', id: 'Ban Dicabut', en: 'Member Unbanned' },
    SERVER_VOICE_JOINED: { icon: '🎙️', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300', id: 'Masuk Voice', en: 'Joined Voice' },
    SERVER_VOICE_LEFT: { icon: '🔇', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', id: 'Keluar Voice', en: 'Left Voice' },
    SERVER_VOICE_MOVED: { icon: '🔀', badge: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/35 dark:text-cyan-300', id: 'Pindah Voice', en: 'Moved Voice' },
    SERVER_VOICE_MODERATION_UPDATED: { icon: '🎚️', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300', id: 'Mute/Deaf Server', en: 'Server Mute/Deaf' },
    SERVER_VOICE_STREAM_STARTED: { icon: '📺', badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/35 dark:text-violet-300', id: 'Mulai Share Screen', en: 'Stream Started' },
    SERVER_VOICE_STREAM_STOPPED: { icon: '⏹️', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', id: 'Stop Share Screen', en: 'Stream Stopped' },
    SERVER_VOICE_VIDEO_STARTED: { icon: '📹', badge: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/35 dark:text-fuchsia-300', id: 'Kamera Aktif', en: 'Camera On' },
    SERVER_VOICE_VIDEO_STOPPED: { icon: '📷', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', id: 'Kamera Mati', en: 'Camera Off' },
    SERVER_CHANNEL_CREATED: { icon: '➕', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300', id: 'Channel Dibuat', en: 'Channel Created' },
    SERVER_CHANNEL_UPDATED: { icon: '🛠️', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/35 dark:text-blue-300', id: 'Channel Diubah', en: 'Channel Updated' },
    SERVER_CHANNEL_DELETED: { icon: '❌', badge: 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300', id: 'Channel Dihapus', en: 'Channel Deleted' },
    SERVER_ROLE_CREATED: { icon: '🛡️', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300', id: 'Role Dibuat', en: 'Role Created' },
    SERVER_ROLE_UPDATED: { icon: '🎨', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/35 dark:text-purple-300', id: 'Role Diubah', en: 'Role Updated' },
    SERVER_ROLE_DELETED: { icon: '🗑️', badge: 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300', id: 'Role Dihapus', en: 'Role Deleted' },
    SERVER_INVITE_CREATED: { icon: '🔗', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/35 dark:text-sky-300', id: 'Invite Dibuat', en: 'Invite Created' },
    SERVER_INVITE_DELETED: { icon: '⛓️', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300', id: 'Invite Dihapus', en: 'Invite Deleted' },
    SERVER_AUTOMOD_TRIGGERED: { icon: '🤖', badge: 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300', id: 'AutoMod Aktif', en: 'AutoMod Triggered' },
};

function shortText(val: string | null | undefined, max = 56): string {
    if (!val) return '';
    const single = String(val).replace(/\s+/g, ' ').trim();
    return single.length > max ? `${single.slice(0, max)}…` : single;
}

export default function DiscordLogsPage({
    servers = [],
    selectedGuild = 'ALL',
    activeGuildId = null,
    activities = [],
    stats,
    botDaemon = { running: false, needsRestart: false, pid: null },
    liveAuditLogs,
    liveAuditError = null,
    channels = [],
    initialTab = 'all',
    canManageLogs = false,
}: Props) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';

    const [activeTab, setActiveTab] = useState<'all' | 'chat' | 'voice_members' | 'audit'>(initialTab);
    const [liveEnabled, setLiveEnabled] = useState(true);
    const [syncScope, setSyncScope] = useState<'all' | 'audit' | 'messages' | 'members'>('all');
    const [syncing, setSyncing] = useState(false);
    const [restartingBot, setRestartingBot] = useState(false);
    const [switchingGuild, setSwitchingGuild] = useState(false);

    // Filter state
    const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
    const [channelFilter, setChannelFilter] = useState<string>('ALL');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [search, setSearch] = useState('');

    // Audit tab filters
    const [auditCategory, setAuditCategory] = useState<string>('ALL');
    const [auditSearch, setAuditSearch] = useState('');

    // Inspector modal
    const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);
    const [selectedReadOnly, setSelectedReadOnly] = useState(false);

    const isLoadingAudit = liveAuditLogs === undefined;
    const auditList = liveAuditLogs ?? [];

    // Live 5s auto-refresh while tab is visible
    useEffect(() => {
        if (!liveEnabled || activeTab === 'audit') return;
        const timer = window.setInterval(() => {
            if (document.hidden) return;
            router.reload({ only: ['activities', 'stats', 'botDaemon'] });
        }, 5000);
        return () => window.clearInterval(timer);
    }, [liveEnabled, activeTab]);

    const serverOptions = useMemo<CustomSelectOption<string>[]>(() => {
        const opts: CustomSelectOption<string>[] = [];
        if (servers.length > 1) {
            opts.push({
                value: 'ALL',
                label: tr('Semua Server Discord', 'All Discord Servers'),
                icon: (
                    <span className="w-5 h-5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300 font-bold text-[10px] inline-flex items-center justify-center">
                        ALL
                    </span>
                ),
            });
        }
        servers.forEach((srv) => {
            opts.push({
                value: srv.id,
                label: srv.name,
                image: srv.icon,
                icon: !srv.icon ? (
                    <span className="w-5 h-5 rounded-md bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300 font-bold text-[10px] inline-flex items-center justify-center">
                        {srv.name.slice(0, 2).toUpperCase()}
                    </span>
                ) : undefined,
                badge: srv.is_default ? 'DEFAULT' : undefined,
                badgeColor: '#435ebe',
            });
        });
        return opts;
    }, [servers, tr]);

    const filteredActivities = useMemo(() => {
        return activities.filter((row) => {
            if (categoryFilter !== 'ALL' && row.action_category !== categoryFilter) return false;
            if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
            if (channelFilter !== 'ALL' && (row.channel_id || String(row.details?.channel_id || '')) !== channelFilter) return false;
            if (dateFrom && row.created_at && row.created_at.slice(0, 10) < dateFrom) return false;
            if (dateTo && row.created_at && row.created_at.slice(0, 10) > dateTo) return false;
            if (search.trim()) {
                const q = search.toLowerCase();
                const blob = `${row.action} ${row.action_category} ${row.username} ${row.user_id} ${row.target_name || ''} ${row.channel_name || ''} ${row.guild_name || ''} ${row.old_value || ''} ${row.new_value || ''} ${JSON.stringify(row.details?.reason || '')}`.toLowerCase();
                return blob.includes(q);
            }
            return true;
        });
    }, [activities, categoryFilter, statusFilter, channelFilter, dateFrom, dateTo, search]);

    const chatActivities = useMemo(() => {
        return activities.filter((row) => {
            if (row.action_category !== 'CHAT') return false;
            if (channelFilter !== 'ALL' && (row.channel_id || String(row.details?.channel_id || '')) !== channelFilter) return false;
            return true;
        });
    }, [activities, channelFilter]);

    const voiceMemberActivities = useMemo(
        () => activities.filter((row) => row.action_category === 'VOICE' || row.action_category === 'MEMBERS'),
        [activities]
    );

    const filteredAuditLogs = useMemo(() => {
        return auditList.filter((entry) => {
            if (auditCategory !== 'ALL' && entry.action_category !== auditCategory) return false;
            if (auditSearch.trim()) {
                const q = auditSearch.toLowerCase();
                const blob = `${entry.action} ${entry.label_id} ${entry.label_en} ${entry.executor?.displayName || ''} ${entry.executor?.username || ''} ${entry.target_name || ''} ${entry.reason || ''}`.toLowerCase();
                return blob.includes(q);
            }
            return true;
        });
    }, [auditList, auditCategory, auditSearch]);

    const auditCategoryCounts = useMemo(() => {
        const map: Record<string, number> = {};
        auditList.forEach((e) => {
            map[e.action_category] = (map[e.action_category] ?? 0) + 1;
        });
        return map;
    }, [auditList]);

    const computedStats: ActivityStats = stats ?? {
        total: activities.length,
        today: 0,
        chat: activities.filter((a) => a.action_category === 'CHAT').length,
        members_voice: activities.filter((a) => a.action_category === 'MEMBERS' || a.action_category === 'VOICE').length,
        moderation_structure: activities.filter((a) => !['CHAT', 'MEMBERS', 'VOICE'].includes(a.action_category)).length,
        by_category: {},
    };

    const handleSelectGuild = (guildId: string) => {
        setSwitchingGuild(true);
        router.get(
            '/discord/logs',
            { guild: guildId, tab: activeTab },
            {
                preserveScroll: true,
                onFinish: () => setSwitchingGuild(false),
            }
        );
    };

    const handleSync = (overrideScope?: 'all' | 'audit' | 'messages' | 'members') => {
        if (!activeGuildId) return;
        setSyncing(true);
        router.post(
            '/discord/logs/sync',
            { guild_id: activeGuildId, scope: overrideScope ?? syncScope },
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            }
        );
    };

    const handleRestartBot = () => {
        setRestartingBot(true);
        router.post(
            '/discord/logs/restart-bot',
            {},
            {
                preserveScroll: true,
                onFinish: () => setRestartingBot(false),
            }
        );
    };

    const handleClearLogs = () => {
        const label =
            categoryFilter === 'ALL'
                ? tr('SELURUH aktivitas server Discord', 'ALL Discord server activities')
                : `log kategori ${categoryFilter}`;
        if (!confirm(tr(`Hapus ${label}?`, `Clear ${label}?`))) return;
        router.delete('/discord/logs/clear', {
            data: { guild_id: selectedGuild, category: categoryFilter },
            preserveScroll: true,
        });
    };

    const handleRefreshAll = () => {
        if (activeTab === 'audit') {
            router.get(
                '/discord/logs',
                { guild: selectedGuild, tab: 'audit', refresh: 1 },
                { preserveScroll: true }
            );
        } else {
            router.reload({ only: ['activities', 'stats', 'botDaemon'] });
        }
    };

    const exportCsv = (rowsData: ActivityEntry[]) => {
        const headers = ['Timestamp', 'Guild', 'Category', 'Action', 'Actor', 'User ID', 'Channel', 'Target', 'Old Value', 'New Value', 'Reason'];
        const rows = rowsData.map((r) => [
            r.created_at || '',
            r.guild_name || r.guild_id || '',
            r.action_category,
            r.action,
            r.username,
            r.user_id,
            r.channel_name || '',
            r.target_name || r.target_id || '',
            r.old_value || '',
            r.new_value || '',
            String(r.details?.reason || ''),
        ]);
        const csv = [headers, ...rows]
            .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `discord-server-activity-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const exportJson = (rowsData: unknown[]) => {
        const blob = new Blob([JSON.stringify(rowsData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `discord-server-activity-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const openLiveAuditDetail = (entry: DiscordServerAuditEntry) => {
        setSelectedReadOnly(true);
        setSelectedLog({
            id: entry.id,
            action: entry.action,
            action_category: entry.action_category,
            user_id: entry.executor?.id || 'discord',
            username: entry.executor?.displayName || entry.executor?.username || 'Discord System',
            target_id: entry.target_id,
            target_type: entry.target_type,
            target_name: entry.target_name,
            old_value: entry.old_value,
            new_value: entry.new_value,
            status: entry.status,
            source: 'discord_server',
            guild_id: entry.guild_id,
            guild_name: entry.guild_name,
            ip_address: null,
            created_at: entry.created_at,
            details: {
                discord_audit_entry_id: entry.id,
                action_type: entry.action_type,
                label_id: entry.label_id,
                label_en: entry.label_en,
                guild_id: entry.guild_id,
                guild_name: entry.guild_name,
                reason: entry.reason,
                changes: entry.changes,
                options: entry.options,
                executor_username: entry.executor?.username,
            },
        });
    };

    const resetFilters = () => {
        setCategoryFilter('ALL');
        setChannelFilter('ALL');
        setStatusFilter('ALL');
        setDateFrom('');
        setDateTo('');
        setSearch('');
    };

    const formatTime = (iso: string | null) =>
        iso
            ? new Date(iso).toLocaleString(fmtLocale, {
                  day: '2-digit',
                  month: '2-digit',
                  year: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
              })
            : '-';

    const buildActivityColumns = (showChatLinks = false): DataTableColumn<ActivityEntry>[] => [
        {
            key: 'created_at',
            header: tr('Waktu', 'Time'),
            sortable: true,
            render: (r) => (
                <span className="text-xs font-mono text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {formatTime(r.created_at)}
                </span>
            ),
        },
        {
            key: 'action',
            header: tr('Aktivitas', 'Activity'),
            sortable: true,
            render: (r) => {
                const meta = ACTION_META[r.action];
                const label = meta
                    ? locale === 'en'
                        ? meta.en
                        : meta.id
                    : String(locale === 'en' ? r.details?.label_en || r.action : r.details?.label_id || r.action);
                return (
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    meta?.badge || 'bg-violet-100 text-violet-700 dark:bg-violet-900/35 dark:text-violet-300'
                                }`}
                            >
                                {meta?.icon || '📌'} {r.action_category}
                            </span>
                        </div>
                        <p className="text-xs font-bold text-gray-900 dark:text-white">{label}</p>
                        <p className="text-[10px] font-mono text-gray-400">{r.action}</p>
                    </div>
                );
            },
        },
        {
            key: 'username',
            header: tr('Pelaku / Member', 'Actor / Member'),
            sortable: true,
            render: (r) => {
                const avatar = (r.details?.author_avatar || r.details?.executor_avatar) as string | undefined;
                return (
                    <div className="flex items-center gap-2 min-w-[140px]">
                        {avatar ? (
                            <img
                                src={avatar}
                                alt={r.username}
                                className="w-7 h-7 rounded-full object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                            />
                        ) : (
                            <div className="w-7 h-7 rounded-full bg-[#435ebe]/15 text-[#435ebe] dark:text-indigo-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                {r.username.slice(0, 2).toUpperCase()}
                            </div>
                        )}
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">{r.username}</p>
                            <p className="text-[10px] font-mono text-gray-400 truncate">
                                {r.details?.author_username ? `@${r.details.author_username}` : r.user_id}
                            </p>
                        </div>
                    </div>
                );
            },
        },
        {
            key: 'context',
            header: tr('Server / Channel / Target', 'Server / Channel / Target'),
            render: (r) => (
                <div className="max-w-[200px] space-y-0.5">
                    {r.channel_name ? (
                        showChatLinks && r.channel_id && (r.guild_id || activeGuildId) ? (
                            <Link
                                href={`/channels?channel=${r.channel_id}&guild=${r.guild_id || activeGuildId}`}
                                className="text-xs font-semibold text-[#435ebe] dark:text-indigo-300 hover:underline block truncate"
                            >
                                #{r.channel_name}
                            </Link>
                        ) : (
                            <p className="text-xs font-semibold text-violet-700 dark:text-violet-300 truncate">
                                #{r.channel_name}
                            </p>
                        )
                    ) : (
                        <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">
                            {r.target_name || r.target_id || '—'}
                        </p>
                    )}
                    {r.guild_name && (
                        <p className="text-[10px] text-gray-400 truncate">{r.guild_name}</p>
                    )}
                </div>
            ),
        },
        {
            key: 'content',
            header: tr('Isi Aktivitas / Perubahan', 'Activity / Changes'),
            render: (r) => {
                const reason = r.details?.reason ? String(r.details.reason) : '';
                const atts = Array.isArray(r.details?.attachments) ? r.details.attachments : [];
                return (
                    <div className="max-w-[300px] space-y-1">
                        {reason && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate" title={reason}>
                                📝 {reason}
                            </p>
                        )}
                        {r.old_value && r.new_value ? (
                            <div className="flex items-center gap-1 text-[11px] font-mono flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 truncate max-w-[130px]">
                                    {shortText(r.old_value, 32)}
                                </span>
                                <span className="text-gray-400">→</span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 truncate max-w-[130px]">
                                    {shortText(r.new_value, 32)}
                                </span>
                            </div>
                        ) : r.new_value ? (
                            <p className="text-xs text-gray-800 dark:text-gray-200 break-words line-clamp-2">
                                {shortText(r.new_value, 110)}
                            </p>
                        ) : r.old_value ? (
                            <p className="text-xs text-rose-700 dark:text-rose-300 break-words line-clamp-2">
                                {shortText(r.old_value, 110)}
                            </p>
                        ) : (
                            <span className="text-[11px] text-gray-400">—</span>
                        )}
                        {atts.length > 0 && (
                            <p className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                                📎 {atts.length} {tr('lampiran', 'attachment(s)')}
                            </p>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'actions',
            header: tr('Aksi', 'Action'),
            align: 'right',
            render: (r) => (
                <div className="flex items-center justify-end gap-1.5">
                    {r.details?.jump_url && (
                        <a
                            href={String(r.details.jump_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800/60 text-[#5865F2] text-[11px] font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 whitespace-nowrap"
                            title={tr('Buka di Discord', 'Open in Discord')}
                        >
                            Discord ↗
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setSelectedReadOnly(true);
                            setSelectedLog(r);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe] text-[#435ebe] hover:text-white dark:text-indigo-300 text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                        🔍 {tr('Detail', 'Detail')}
                    </button>
                </div>
            ),
        },
    ];

    return (
        <AppLayout title={tr('Aktivitas Server Discord', 'Discord Server Activity')}>
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            🏰 {tr('Aktivitas & Log Server Discord', 'Discord Server Activity & Logs')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr(
                                'Pantau seluruh aktivitas server Discord secara real-time: pesan chat, edit/hapus, reaksi, voice/stream, member, moderasi, channel, role & audit log.',
                                'Monitor every Discord server activity in real time: chat messages, edits/deletes, reactions, voice/streams, members, moderation, channels, roles & audit logs.'
                            )}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {servers.length > 0 && (
                            <div className="w-56">
                                <CustomSelect
                                    options={serverOptions}
                                    value={selectedGuild}
                                    onChange={(val) => handleSelectGuild(String(val))}
                                    placeholder={tr('Pilih Server...', 'Select Server...')}
                                    disabled={switchingGuild}
                                />
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={() => setLiveEnabled((v) => !v)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                                liveEnabled
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/35 dark:text-emerald-300 dark:border-emerald-800/60'
                                    : 'bg-white text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
                            }`}
                        >
                            {liveEnabled ? '🟢 LIVE 5s' : '⏸️ Pause'}
                        </button>

                        <select
                            value={syncScope}
                            onChange={(e) => setSyncScope(e.target.value as any)}
                            className="px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-800 dark:text-gray-200"
                        >
                            <option value="all">{tr('Semua (Audit + Chat + Member)', 'All (Audit + Chat + Members)')}</option>
                            <option value="audit">{tr('Audit Log Resmi Saja', 'Native Audit Log Only')}</option>
                            <option value="messages">{tr('Pesan Chat Terbaru', 'Recent Chat Messages')}</option>
                            <option value="members">{tr('Member Join Terbaru', 'Recent Member Joins')}</option>
                        </select>

                        <button
                            type="button"
                            onClick={() => handleSync()}
                            disabled={syncing || !activeGuildId}
                            className="px-3.5 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                        >
                            {syncing ? `⏳ ${tr('Menarik...', 'Syncing...')}` : `⬇️ ${tr('Sync Aktivitas', 'Sync Activity')}`}
                        </button>

                        <button
                            type="button"
                            onClick={handleRefreshAll}
                            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                        >
                            🔄
                        </button>
                    </div>
                </div>

                {/* Bot Daemon Live Recorder Status Banner */}
                {botDaemon.needsRestart ? (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                            <p className="font-bold">
                                ⚠️ {tr(`Bot Daemon (PID ${botDaemon.pid ?? '-'}) masih menjalankan build lama sebelum perekam aktivitas terbaru!`, `Bot Daemon (PID ${botDaemon.pid ?? '-'}) is running an older build before the latest activity recorder!`)}
                            </p>
                            <p className="text-amber-800/85 dark:text-amber-300/85">
                                {tr(
                                    'Klik Restart agar semua pesan, edit/hapus, reaksi, voice/stream, dan aktivitas server tercatat otomatis secara real-time.',
                                    'Click Restart so all messages, edits/deletes, reactions, voice/streams, and server events are recorded automatically in real time.'
                                )}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleRestartBot}
                            disabled={restartingBot}
                            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
                        >
                            {restartingBot ? '⏳ Restarting...' : `🔄 ${tr('Restart Bot Sekarang', 'Restart Bot Now')}`}
                        </button>
                    </div>
                ) : !botDaemon.running ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
                        <p>
                            🔴 <strong>{tr('Bot Daemon belum aktif.', 'Bot Daemon is offline.')}</strong>{' '}
                            {tr(
                                'Aktivitas live real-time membutuhkan bot berjalan (Anda tetap bisa klik "Sync Aktivitas" untuk menarik Audit Log, Pesan & Member dari Discord API).',
                                'Real-time live capture requires the bot running (you can still click "Sync Activity" to pull Audit Logs, Messages & Members from Discord API).'
                            )}
                        </p>
                        <Link
                            href="/bot-monitor"
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
                        >
                            {tr('Buka Bot Monitor →', 'Open Bot Monitor →')}
                        </Link>
                    </div>
                ) : (
                    <div className="px-4 py-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center gap-2">
                        <span className="font-bold">🟢 {tr('Real-Time Recorder Aktif', 'Real-Time Recorder Active')}</span>
                        <span className="font-mono opacity-80">PID {botDaemon.pid ?? '-'}</span>
                        <span className="opacity-85">
                            • {tr('Auto-merekam Chat, Edit/Hapus, Reaksi, Voice/Stream/Kamera, Member, Role, Channel, Invite, Event & Native Audit Log.', 'Auto-recording Chat, Edits/Deletes, Reactions, Voice/Stream/Camera, Members, Roles, Channels, Invites, Events & Native Audit Log.')}
                        </span>
                    </div>
                )}

                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">📊 {tr('Total Aktivitas', 'Total Activities')}</p>
                        <div className="flex items-end justify-between mt-1.5">
                            <p className="text-2xl font-bold text-gray-900 dark:text-white">{computedStats.total}</p>
                            <span className="text-[11px] font-semibold text-[#435ebe] dark:text-indigo-400">
                                +{computedStats.today} {tr('hari ini', 'today')}
                            </span>
                        </div>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">💬 {tr('Pesan & Chat', 'Messages & Chat')}</p>
                        <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1.5">{computedStats.chat}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">🎙️ {tr('Voice & Member', 'Voice & Members')}</p>
                        <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1.5">{computedStats.members_voice}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">🛡️ {tr('Moderasi & Struktur', 'Moderation & Structure')}</p>
                        <p className="text-2xl font-bold text-violet-600 dark:text-violet-400 mt-1.5">{computedStats.moderation_structure}</p>
                    </div>
                </div>

                {/* Main 4-Tab Bar */}
                <div className="inline-flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => setActiveTab('all')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'all' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        ⚡ {tr('Semua Aktivitas', 'All Activity')} ({activities.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('chat')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'chat' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        💬 {tr('Pesan & Chat', 'Messages & Chat')} ({computedStats.chat})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('voice_members')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'voice_members' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        🎙️ {tr('Voice & Member', 'Voice & Members')} ({computedStats.members_voice})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('audit')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'audit' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        🛡️ {tr('Audit Log Resmi Discord (Live)', 'Native Discord Audit (Live)')} ({isLoadingAudit ? '…' : auditList.length})
                    </button>
                </div>

                {/* ════════════ TAB 1: SEMUA AKTIVITAS ════════════ */}
                {activeTab === 'all' && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-1.5">
                            {ALL_CATEGORIES.map((cat) => {
                                const count = cat === 'ALL' ? activities.length : computedStats.by_category?.[cat] ?? 0;
                                const active = categoryFilter === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => setCategoryFilter(cat)}
                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                                            active
                                                ? 'bg-[#435ebe] text-white shadow-2xs'
                                                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                        }`}
                                    >
                                        {cat === 'ALL' ? tr('SEMUA', 'ALL') : cat} ({count})
                                    </button>
                                );
                            })}
                        </div>

                        <div className="p-3.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-wrap items-end gap-3">
                            {channels.length > 0 && (
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Channel</label>
                                    <select
                                        value={channelFilter}
                                        onChange={(e) => setChannelFilter(e.target.value)}
                                        className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                    >
                                        <option value="ALL">{tr('Semua Channel', 'All Channels')}</option>
                                        {channels.map((ch) => (
                                            <option key={ch.id} value={ch.id}>
                                                {ch.type === 2 || ch.type === 13 ? '🔊 ' : '#'}
                                                {ch.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Status</label>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                >
                                    <option value="ALL">{tr('Semua Status', 'All Status')}</option>
                                    <option value="success">Success</option>
                                    <option value="warning">Warning</option>
                                    <option value="failed">Failed</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">{tr('Dari', 'From')}</label>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">{tr('Sampai', 'To')}</label>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
                            >
                                ↺ Reset
                            </button>
                            <div className="ml-auto flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => exportCsv(filteredActivities)}
                                    disabled={filteredActivities.length === 0}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 disabled:opacity-50"
                                >
                                    📥 CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={() => exportJson(filteredActivities)}
                                    disabled={filteredActivities.length === 0}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 disabled:opacity-50"
                                >
                                    🧾 JSON
                                </button>
                                {canManageLogs && activities.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleClearLogs}
                                        className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold"
                                    >
                                        🗑️ {tr('Bersihkan', 'Clear')}
                                    </button>
                                )}
                            </div>
                        </div>

                        {activities.length === 0 ? (
                            <div className="p-10 rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-700 text-center space-y-3">
                                <div className="text-4xl">🏰</div>
                                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                    {tr('Belum ada aktivitas server Discord yang tercatat', 'No Discord server activities recorded yet')}
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                                    {tr(
                                        'Tarik riwayat Audit Log resmi, pesan chat terbaru dari channel, dan data member join secara instan dengan 1 klik.',
                                        'Pull native Audit Logs, recent channel chat messages, and recent member joins instantly in 1 click.'
                                    )}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => handleSync('all')}
                                    disabled={syncing || !activeGuildId}
                                    className="px-5 py-2.5 rounded-xl bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-bold shadow-md disabled:opacity-50"
                                >
                                    {syncing
                                        ? `⏳ ${tr('Sedang Menarik Data...', 'Syncing Data...')}`
                                        : `⬇️ ${tr('Tarik Aktivitas Server Discord Sekarang', 'Pull Discord Server Activity Now')}`}
                                </button>
                            </div>
                        ) : (
                            <DataTable
                                data={filteredActivities}
                                rowKey={(r) => r.id}
                                defaultPerPage={25}
                                perPageOptions={[15, 25, 50, 100]}
                                searchValue={search}
                                onSearchChange={setSearch}
                                searchPlaceholder={tr('Cari member, pesan, channel, aksi, atau alasan...', 'Search member, message, channel, action, or reason...')}
                                searchableText={(r) => `${r.action} ${r.username} ${r.channel_name || ''} ${r.target_name || ''} ${r.old_value || ''} ${r.new_value || ''}`}
                                emptyMessage={tr('Tidak ada aktivitas yang cocok dengan filter.', 'No activities match the current filters.')}
                                columns={buildActivityColumns(true)}
                            />
                        )}
                    </div>
                )}

                {/* ════════════ TAB 2: PESAN & CHAT ════════════ */}
                {activeTab === 'chat' && (
                    <DataTable
                        data={chatActivities}
                        rowKey={(r) => r.id}
                        defaultPerPage={25}
                        perPageOptions={[15, 25, 50, 100]}
                        searchPlaceholder={tr('Cari pengirim, isi pesan, atau #channel...', 'Search author, message content, or #channel...')}
                        searchableText={(r) => `${r.username} ${r.channel_name || ''} ${r.old_value || ''} ${r.new_value || ''}`}
                        emptyMessage={tr('Belum ada log pesan chat. Klik "Sync Aktivitas" untuk menarik pesan terbaru atau restart bot.', 'No chat logs yet. Click "Sync Activity" to pull recent messages or restart the bot.')}
                        toolbarRight={
                            channels.length > 0 ? (
                                <select
                                    value={channelFilter}
                                    onChange={(e) => setChannelFilter(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                >
                                    <option value="ALL">{tr('Semua Channel', 'All Channels')}</option>
                                    {channels
                                        .filter((c) => c.type === 0 || c.type === 5)
                                        .map((ch) => (
                                            <option key={ch.id} value={ch.id}>
                                                #{ch.name}
                                            </option>
                                        ))}
                                </select>
                            ) : undefined
                        }
                        columns={buildActivityColumns(true)}
                    />
                )}

                {/* ════════════ TAB 3: VOICE & MEMBER ════════════ */}
                {activeTab === 'voice_members' && (
                    <DataTable
                        data={voiceMemberActivities}
                        rowKey={(r) => r.id}
                        defaultPerPage={25}
                        perPageOptions={[15, 25, 50, 100]}
                        searchPlaceholder={tr('Cari member, voice channel, nickname, atau boost...', 'Search member, voice channel, nickname, or boost...')}
                        searchableText={(r) => `${r.action} ${r.username} ${r.target_name || ''} ${r.old_value || ''} ${r.new_value || ''}`}
                        emptyMessage={tr('Belum ada aktivitas voice atau member.', 'No voice or member activity yet.')}
                        columns={buildActivityColumns(false)}
                    />
                )}

                {/* ════════════ TAB 4: AUDIT LOG RESMI DISCORD (LIVE) ════════════ */}
                {activeTab === 'audit' && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                                {AUDIT_CATEGORIES.map((cat) => {
                                    const count = cat === 'ALL' ? auditList.length : auditCategoryCounts[cat] ?? 0;
                                    return (
                                        <button
                                            key={cat}
                                            type="button"
                                            onClick={() => setAuditCategory(cat)}
                                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                                                auditCategory === cat
                                                    ? 'bg-violet-600 text-white'
                                                    : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                                            }`}
                                        >
                                            {cat === 'ALL' ? tr('SEMUA', 'ALL') : cat} ({count})
                                        </button>
                                    );
                                })}
                            </div>
                            <button
                                type="button"
                                onClick={() => handleSync('audit')}
                                disabled={syncing || !activeGuildId}
                                className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                                ⬇️ {tr('Arsipkan Audit Log ke DB', 'Archive Audit Log to DB')}
                            </button>
                        </div>

                        {liveAuditError && (
                            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200">
                                <strong>⚠️ {tr('Izin Discord Audit Log:', 'Discord Audit Log Permission:')}</strong> {liveAuditError}
                            </div>
                        )}

                        {isLoadingAudit ? (
                            <div className="p-6 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3 animate-pulse">
                                {[1, 2, 3, 4].map((i) => (
                                    <div key={i} className="h-10 rounded-lg bg-gray-100 dark:bg-gray-800" />
                                ))}
                            </div>
                        ) : (
                            <DataTable
                                data={filteredAuditLogs}
                                rowKey={(e) => e.id}
                                defaultPerPage={25}
                                perPageOptions={[15, 25, 50, 100]}
                                searchValue={auditSearch}
                                onSearchChange={setAuditSearch}
                                searchPlaceholder={tr('Cari moderator, aksi, target, atau alasan...', 'Search moderator, action, target, or reason...')}
                                searchableText={(e) => `${e.action} ${e.label_id} ${e.label_en} ${e.executor?.displayName || ''} ${e.target_name || ''} ${e.reason || ''}`}
                                emptyMessage={tr('Tidak ada entri Audit Log Discord.', 'No Discord Audit Log entries found.')}
                                columns={[
                                    {
                                        key: 'created_at',
                                        header: tr('Waktu', 'Time'),
                                        sortable: true,
                                        render: (e) => <span className="text-xs font-mono text-gray-500 whitespace-nowrap">{formatTime(e.created_at)}</span>,
                                    },
                                    {
                                        key: 'action',
                                        header: tr('Kategori & Aksi', 'Category & Action'),
                                        sortable: true,
                                        render: (e) => (
                                            <div>
                                                <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 dark:bg-violet-900/35 dark:text-violet-300 text-[10px] font-bold uppercase">
                                                    {e.action_category}
                                                </span>
                                                <p className="text-xs font-bold text-gray-900 dark:text-white mt-0.5">
                                                    {locale === 'en' ? e.label_en : e.label_id}
                                                </p>
                                            </div>
                                        ),
                                    },
                                    {
                                        key: 'executor',
                                        header: tr('Moderator', 'Moderator'),
                                        render: (e) => (
                                            <div className="flex items-center gap-2">
                                                <img
                                                    src={e.executor?.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                                                    alt={e.executor?.username || 'Moderator'}
                                                    className="w-7 h-7 rounded-full object-cover shrink-0"
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">{e.executor?.displayName}</p>
                                                    <p className="text-[10px] font-mono text-gray-400 truncate">@{e.executor?.username}</p>
                                                </div>
                                            </div>
                                        ),
                                    },
                                    {
                                        key: 'target',
                                        header: 'Target',
                                        render: (e) => (
                                            <div className="max-w-[180px]">
                                                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">{e.target_name || e.target_id || '—'}</p>
                                                <p className="text-[10px] font-mono text-gray-400 uppercase">{e.target_type}</p>
                                            </div>
                                        ),
                                    },
                                    {
                                        key: 'reason',
                                        header: tr('Alasan & Perubahan', 'Reason & Changes'),
                                        render: (e) => (
                                            <div className="max-w-[260px] space-y-0.5">
                                                {e.reason && <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate">📝 {e.reason}</p>}
                                                {e.old_value && <p className="text-[10px] font-mono text-red-600 dark:text-red-300 truncate">− {shortText(e.old_value, 45)}</p>}
                                                {e.new_value && <p className="text-[10px] font-mono text-emerald-600 dark:text-emerald-300 truncate">+ {shortText(e.new_value, 45)}</p>}
                                            </div>
                                        ),
                                    },
                                    {
                                        key: 'detail',
                                        header: tr('Detail', 'Inspect'),
                                        align: 'right',
                                        render: (e) => (
                                            <button
                                                type="button"
                                                onClick={() => openLiveAuditDetail(e)}
                                                className="px-2.5 py-1 rounded-lg bg-violet-600/10 hover:bg-violet-600 text-violet-700 hover:text-white dark:text-violet-300 text-xs font-semibold"
                                            >
                                                🔍 {tr('Detail', 'Detail')}
                                            </button>
                                        ),
                                    },
                                ]}
                            />
                        )}
                    </div>
                )}
            </div>

            <AuditLogDetailModal
                log={selectedLog}
                canManageLogs={canManageLogs && !selectedReadOnly}
                onClose={() => {
                    setSelectedLog(null);
                    setSelectedReadOnly(false);
                }}
            />
        </AppLayout>
    );
}
