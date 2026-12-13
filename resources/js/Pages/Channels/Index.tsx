import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';
import {
    BotUserInfo,
    ChannelItem,
    ChatAuthor,
    ChatMember,
    ChatMessage,
    ChatRole,
    CustomEmoji,
    GuildItem,
} from '../../components/discord/chat/types';
import DiscordMessageItem from '../../components/discord/chat/DiscordMessageItem';
import DiscordComposer from '../../components/discord/chat/DiscordComposer';
import DiscordMarkdown from '../../components/discord/chat/DiscordMarkdown';

interface Props {
    guilds?: GuildItem[];
    activeGuildId?: string | null;
    botUser?: BotUserInfo | null;
    channels?: ChannelItem[];
    activeChannelId?: string | null;
    messages?: ChatMessage[];
    olderMessages?: ChatMessage[] | null;
    discordError?: string | null;
    roles?: ChatRole[];
    members?: ChatMember[];
    customEmojis?: CustomEmoji[];
    pinnedMessages?: ChatMessage[];
}

const CHANNEL_ICON: Record<number, string> = {
    0: '#',
    2: '🔊',
    5: '📢',
    13: '🎙️',
    15: '💬',
};

const SLOWMODE_OPTIONS = [
    { sec: 0, labelId: 'Mati (Off)', labelEn: 'Off' },
    { sec: 5, labelId: '5 detik', labelEn: '5s' },
    { sec: 10, labelId: '10 detik', labelEn: '10s' },
    { sec: 30, labelId: '30 detik', labelEn: '30s' },
    { sec: 60, labelId: '1 menit', labelEn: '1m' },
    { sec: 300, labelId: '5 menit', labelEn: '5m' },
    { sec: 900, labelId: '15 menit', labelEn: '15m' },
    { sec: 3600, labelId: '1 jam', labelEn: '1h' },
];

export default function ChannelsIndex({
    guilds = [],
    activeGuildId = null,
    botUser = null,
    channels,
    activeChannelId = null,
    messages,
    discordError = null,
    roles = [],
    members = [],
    customEmojis = [],
    pinnedMessages = [],
}: Props) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const isLoadingChannels = channels === undefined;
    const isLoadingMessages = messages === undefined;
    const channelList = channels ?? [];
    const messageList = messages ?? [];

    // Navigation & UI state
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [showMembersSidebar, setShowMembersSidebar] = useState(true);
    const [channelSearch, setChannelSearch] = useState('');
    const [messageSearch, setMessageSearch] = useState('');
    const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
    const [liveAutoSync, setLiveAutoSync] = useState(true);

    // Message interaction state
    const [olderBatches, setOlderBatches] = useState<ChatMessage[]>([]);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMoreHistory, setHasMoreHistory] = useState(true);
    const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
    const [replyPing, setReplyPing] = useState(true);
    const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
    const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
    const [stagedFiles, setStagedFiles] = useState<File[]>([]);
    const [sending, setSending] = useState(false);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [externalInsertToken, setExternalInsertToken] = useState<{ token: string; seq: number } | null>(null);

    // Popovers & Modals
    const [pinsOpen, setPinsOpen] = useState(false);
    const [lightbox, setLightbox] = useState<{ url: string; alt?: string } | null>(null);
    const [profilePopover, setProfilePopover] = useState<{
        member: ChatMember;
        top: number;
        left: number;
    } | null>(null);

    // Create Channel Modal
    const [createModal, setCreateModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newType, setNewType] = useState<number>(0);
    const [newTopic, setNewTopic] = useState('');
    const [newParentId, setNewParentId] = useState('');

    // Edit Channel Modal
    const [editChannelModal, setEditChannelModal] = useState(false);
    const [editChannelName, setEditChannelName] = useState('');
    const [editChannelTopic, setEditChannelTopic] = useState('');
    const [editSlowmode, setEditSlowmode] = useState(0);

    // Purge Modal
    const [purgeModal, setPurgeModal] = useState(false);
    const [purgeCount, setPurgeCount] = useState(10);

    const feedRef = useRef<HTMLDivElement | null>(null);
    const shouldStickToBottomRef = useRef<boolean>(true);
    const prevChannelRef = useRef<string | null>(null);

    // Fast lookup maps for Markdown / Role colors / Author resolution
    const membersById = useMemo(() => {
        const map = new Map<string, ChatMember>();
        members.forEach((m) => map.set(m.id, m));
        return map;
    }, [members]);

    const rolesById = useMemo(() => {
        const map = new Map<string, ChatRole>();
        roles.forEach((r) => map.set(r.id, r));
        return map;
    }, [roles]);

    const channelsById = useMemo(() => {
        const map = new Map<string, ChannelItem>();
        channelList.forEach((c) => map.set(c.id, c));
        return map;
    }, [channelList]);

    const activeGuild = useMemo(
        () => guilds.find((g) => g.id === activeGuildId) || guilds[0] || null,
        [guilds, activeGuildId]
    );

    const categories = useMemo(
        () => channelList.filter((c) => c.type === 4).sort((a, b) => a.position - b.position),
        [channelList]
    );

    const visibleChannels = useMemo(() => {
        const q = channelSearch.trim().toLowerCase();
        return channelList
            .filter((c) => c.type !== 4)
            .filter((c) => !q || c.name.toLowerCase().includes(q));
    }, [channelList, channelSearch]);

    const groupedByCategory = useMemo(() => {
        const uncategorized = visibleChannels.filter((c) => !c.parentId);
        const groups: { id: string; realCategoryId: string | null; name: string; items: ChannelItem[] }[] = [];

        if (uncategorized.length > 0) {
            groups.push({ id: 'uncategorized', realCategoryId: null, name: 'General', items: uncategorized });
        }

        categories.forEach((cat) => {
            const items = visibleChannels.filter((c) => c.parentId === cat.id);
            if (items.length > 0 || !channelSearch.trim()) {
                groups.push({ id: cat.id, realCategoryId: cat.id, name: cat.name, items });
            }
        });

        const knownParentIds = new Set(categories.map((c) => c.id));
        const orphaned = visibleChannels.filter((c) => c.parentId && !knownParentIds.has(c.parentId));
        if (orphaned.length > 0) {
            groups.push({ id: 'other', realCategoryId: null, name: 'Other Channels', items: orphaned });
        }

        return groups;
    }, [categories, visibleChannels, channelSearch]);

    const activeChannel = channelList.find((c) => c.id === activeChannelId) || null;
    const isMessageable = activeChannel ? [0, 5, 15].includes(activeChannel.type) : false;

    // Combine paginated older messages + latest live messages cleanly without duplicates
    const combinedMessages = useMemo(() => {
        const liveIds = new Set(messageList.map((m) => m.id));
        const pre = olderBatches.filter((m) => !liveIds.has(m.id));
        const merged = [...pre, ...messageList];
        const q = messageSearch.trim().toLowerCase();
        if (!q) return merged;
        return merged.filter(
            (m) =>
                m.content.toLowerCase().includes(q) ||
                m.author.displayName.toLowerCase().includes(q) ||
                m.author.username.toLowerCase().includes(q) ||
                m.embeds.some(
                    (e) =>
                        (e.title || '').toLowerCase().includes(q) ||
                        (e.description || '').toLowerCase().includes(q)
                )
        );
    }, [olderBatches, messageList, messageSearch]);

    // Group server members by highest hoisted Discord role, then Humans, then Bots
    const memberGroups = useMemo(() => {
        const hoistedRoles = roles
            .filter((r) => r.hoist && r.name !== '@everyone')
            .sort((a, b) => b.position - a.position);

        const roleGroups = new Map<string, { key: string; title: string; color?: string; items: ChatMember[] }>();
        hoistedRoles.forEach((r) => {
            roleGroups.set(r.name, { key: r.id, title: r.name, color: r.color, items: [] });
        });

        const regularMembers: ChatMember[] = [];
        const bots: ChatMember[] = [];

        members.forEach((m) => {
            if (m.topRoleName && roleGroups.has(m.topRoleName)) {
                roleGroups.get(m.topRoleName)!.items.push(m);
            } else if (m.isBot) {
                bots.push(m);
            } else {
                regularMembers.push(m);
            }
        });

        const result: { key: string; title: string; color?: string; items: ChatMember[] }[] = [];
        roleGroups.forEach((g) => {
            if (g.items.length > 0) {
                g.items.sort((a, b) => a.displayName.localeCompare(b.displayName));
                result.push(g);
            }
        });
        if (regularMembers.length > 0) {
            regularMembers.sort((a, b) => a.displayName.localeCompare(b.displayName));
            result.push({ key: 'members', title: tr('MEMBER', 'MEMBERS'), items: regularMembers });
        }
        if (bots.length > 0) {
            bots.sort((a, b) => a.displayName.localeCompare(b.displayName));
            result.push({ key: 'bots', title: 'BOTS / APPS', items: bots });
        }
        return result;
    }, [members, roles, locale]);

    // Reset per-channel transient states when switching channels
    useEffect(() => {
        if (prevChannelRef.current !== activeChannelId) {
            prevChannelRef.current = activeChannelId;
            setOlderBatches([]);
            setHasMoreHistory(true);
            setReplyingTo(null);
            setEditingMsgId(null);
            setPinsOpen(false);
            setMessageSearch('');
            shouldStickToBottomRef.current = true;
        }
    }, [activeChannelId]);

    // Auto-scroll to bottom when opening a channel or receiving new messages if already near bottom
    useEffect(() => {
        const el = feedRef.current;
        if (!el || isLoadingMessages) return;
        if (shouldStickToBottomRef.current) {
            requestAnimationFrame(() => {
                if (feedRef.current) {
                    feedRef.current.scrollTop = feedRef.current.scrollHeight;
                }
            });
        }
    }, [activeChannelId, isLoadingMessages, messageList.length]);

    // Track scroll position to know whether user scrolled up to read history
    const handleFeedScroll = () => {
        const el = feedRef.current;
        if (!el) return;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        shouldStickToBottomRef.current = distanceFromBottom < 120;
    };

    // Smart 5s live auto-refresh polling (paused when hidden, editing, or modals open)
    useEffect(() => {
        if (!liveAutoSync || !activeChannelId || !isMessageable) return;

        const timer = window.setInterval(() => {
            if (
                document.hidden ||
                editingMsgId !== null ||
                createModal ||
                editChannelModal ||
                purgeModal ||
                sending
            ) {
                return;
            }
            router.reload({
                only: ['messages', 'pinnedMessages'],
            });
        }, 5000);

        return () => window.clearInterval(timer);
    }, [liveAutoSync, activeChannelId, isMessageable, editingMsgId, createModal, editChannelModal, purgeModal, sending]);

    // Global Escape handler for lightbox & profile popover
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setLightbox(null);
                setProfilePopover(null);
                setPinsOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Actions
    const selectGuild = (guildId: string) => {
        router.get('/channels', { guild: guildId }, { preserveScroll: true });
    };

    const selectChannel = (channelId: string) => {
        setMobileDrawerOpen(false);
        router.get(
            '/channels',
            { ...(activeGuildId ? { guild: activeGuildId } : {}), channel: channelId },
            {
                preserveState: true,
                preserveScroll: true,
                only: ['activeChannelId', 'messages', 'pinnedMessages', 'discordError'],
            }
        );
    };

    const forceRefreshAll = () => {
        router.get(
            '/channels',
            {
                ...(activeGuildId ? { guild: activeGuildId } : {}),
                ...(activeChannelId ? { channel: activeChannelId } : {}),
                refresh: 1,
            },
            { preserveScroll: true }
        );
    };

    const handleLoadOlder = () => {
        if (!activeChannelId || loadingOlder || combinedMessages.length === 0) return;
        const oldestId = combinedMessages[0].id;
        setLoadingOlder(true);
        shouldStickToBottomRef.current = false;

        router.get(
            '/channels',
            {
                ...(activeGuildId ? { guild: activeGuildId } : {}),
                channel: activeChannelId,
                before: oldestId,
            },
            {
                preserveState: true,
                preserveScroll: true,
                only: ['olderMessages'],
                onSuccess: (page) => {
                    const batch = ((page.props as any).olderMessages || []) as ChatMessage[];
                    if (!batch || batch.length === 0) {
                        setHasMoreHistory(false);
                    } else {
                        setOlderBatches((prev) => {
                            const existingIds = new Set(prev.map((m) => m.id));
                            const fresh = batch.filter((m) => !existingIds.has(m.id));
                            return [...fresh, ...prev];
                        });
                        if (batch.length < 50) setHasMoreHistory(false);
                    }
                },
                onFinish: () => setLoadingOlder(false),
            }
        );
    };

    const handleAddFiles = (incoming: File[]) => {
        setStagedFiles((prev) => [...prev, ...incoming].slice(0, 5));
    };

    const handleSendMessage = ({
        content,
        embed,
    }: {
        content: string;
        embed?: { title: string; description: string; color: string; footer?: string; image?: string } | null;
    }) => {
        if (!activeChannelId) return;
        setSending(true);
        shouldStickToBottomRef.current = true;

        if (stagedFiles.length > 0) {
            const fd = new FormData();
            if (content.trim()) fd.append('content', content);
            if (replyingTo) {
                fd.append('reply_to_message_id', replyingTo.id);
                fd.append('reply_ping', replyPing ? '1' : '0');
            }
            if (embed) {
                Object.entries(embed).forEach(([k, v]) => {
                    if (v) fd.append(`embed[${k}]`, v);
                });
            }
            stagedFiles.forEach((f) => fd.append('files[]', f));

            router.post(`/channels/${activeChannelId}/messages`, fd as any, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setReplyingTo(null);
                    setStagedFiles([]);
                },
                onFinish: () => setSending(false),
            });
            return;
        }

        const payload: Record<string, any> = {};
        if (content.trim()) payload.content = content;
        if (embed) payload.embed = embed;
        if (replyingTo) {
            payload.reply_to_message_id = replyingTo.id;
            payload.reply_ping = replyPing;
        }

        router.post(`/channels/${activeChannelId}/messages`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setReplyingTo(null);
            },
            onFinish: () => setSending(false),
        });
    };

    const handleSaveEdit = (msgId: string, newContent: string) => {
        if (!activeChannelId) return;
        router.patch(
            `/channels/${activeChannelId}/messages/${msgId}`,
            { content: newContent },
            {
                preserveScroll: true,
                onSuccess: () => setEditingMsgId(null),
            }
        );
    };

    const handleToggleReaction = (msgId: string, emojiKey: string, action: 'add' | 'remove') => {
        if (!activeChannelId) return;
        router.post(
            `/channels/${activeChannelId}/messages/${msgId}/reactions`,
            { emoji: emojiKey, action },
            { preserveScroll: true }
        );
    };

    const handleTogglePin = (msg: ChatMessage) => {
        if (!activeChannelId) return;
        if (msg.pinned) {
            router.delete(`/channels/${activeChannelId}/messages/${msg.id}/pin`, { preserveScroll: true });
        } else {
            router.post(`/channels/${activeChannelId}/messages/${msg.id}/pin`, {}, { preserveScroll: true });
        }
    };

    const handleDeleteMsg = (msgId: string) => {
        if (!activeChannelId || !confirm(tr('Hapus pesan ini di Discord?', 'Delete this Discord message?'))) return;
        router.delete(`/channels/${activeChannelId}/messages/${msgId}`, { preserveScroll: true });
    };

    const handleJumpToMessage = (msgId: string) => {
        setPinsOpen(false);
        const el = document.getElementById(`msg-${msgId}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setHighlightedMsgId(msgId);
            window.setTimeout(() => setHighlightedMsgId(null), 1800);
        }
    };

    const openUserPopover = (userId: string, fallback: ChatAuthor, anchorEl: HTMLElement) => {
        const resolved = membersById.get(userId) || {
            id: userId,
            username: fallback.username,
            displayName: fallback.displayName,
            avatar: fallback.avatar,
            isBot: fallback.isBot,
            roles: [],
            topRoleColor: null,
        };
        const rect = anchorEl.getBoundingClientRect();
        const left = Math.min(window.innerWidth - 290, Math.max(12, rect.left));
        const top = Math.min(window.innerHeight - 320, Math.max(68, rect.top));
        setProfilePopover({ member: resolved, top, left });
    };

    const insertUserMention = (userId: string) => {
        setExternalInsertToken((prev) => ({ token: `<@${userId}>`, seq: (prev?.seq || 0) + 1 }));
        setProfilePopover(null);
    };

    const handleCreateChannel = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            '/channels',
            {
                name: newName,
                topic: newTopic,
                type: newType,
                parent_id: newType === 4 ? null : newParentId || null,
                guild_id: activeGuildId || null,
            },
            {
                onSuccess: () => {
                    setCreateModal(false);
                    setNewName('');
                    setNewTopic('');
                    setNewType(0);
                    setNewParentId('');
                },
            }
        );
    };

    const openEditChannel = (ch: ChannelItem) => {
        setEditChannelName(ch.name);
        setEditChannelTopic(ch.topic || '');
        setEditSlowmode(ch.rateLimitPerUser || 0);
        setEditChannelModal(true);
    };

    const handleUpdateChannel = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeChannel) return;
        router.put(
            `/channels/${activeChannel.id}`,
            {
                name: editChannelName,
                topic: editChannelTopic,
                rate_limit_per_user: editSlowmode,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditChannelModal(false),
            }
        );
    };

    const handlePurgeConfirm = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeChannelId) return;
        router.post(
            `/channels/${activeChannelId}/purge`,
            { count: purgeCount },
            {
                preserveScroll: true,
                onSuccess: () => setPurgeModal(false),
            }
        );
    };

    const handleDeleteChannel = () => {
        if (!activeChannel || !confirm(tr(`Hapus permanen channel #${activeChannel.name}?`, `Permanently delete channel #${activeChannel.name}?`))) return;
        router.delete(`/channels/${activeChannel.id}`);
    };

    const lastBotMessage = useMemo(() => {
        if (!botUser?.id) return null;
        for (let i = combinedMessages.length - 1; i >= 0; i--) {
            if (combinedMessages[i].author.id === botUser.id) return combinedMessages[i];
        }
        return null;
    }, [combinedMessages, botUser?.id]);

    return (
        <AppLayout title={tr('Channel & Chat Discord', 'Discord Channels & Chat')}>
            <div className="space-y-3" onClick={() => setProfilePopover(null)}>
                {discordError && (
                    <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-300">
                        <div>
                            <strong>⚠️ {tr('Info Discord:', 'Discord Info:')}</strong> {discordError}
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={forceRefreshAll}
                                className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold"
                            >
                                🔄 {tr('Coba Muat Ulang', 'Reload')}
                            </button>
                            <Link
                                href="/bot-monitor"
                                className="px-3 py-1 rounded-lg bg-[#2b2d31] border border-white/10 text-white font-semibold"
                            >
                                ⚙️ {tr('Bot Studio', 'Bot Studio')}
                            </Link>
                        </div>
                    </div>
                )}

                {/* ════════════ 4-PANE AUTHENTIC DISCORD WORKSPACE ════════════ */}
                <div className="relative flex h-[calc(100vh-125px)] min-h-[540px] rounded-2xl overflow-hidden border border-[#1e1f22] bg-[#313338] text-[#dbdee1] shadow-2xl">
                    {/* PANE 1: LEFTMOST SERVER RAIL */}
                    <div className="w-[66px] bg-[#1e1f22] flex flex-col items-center py-3 gap-2 overflow-y-auto shrink-0 border-r border-black/20">
                        {guilds.map((g) => {
                            const active = g.id === (activeGuild?.id || '');
                            return (
                                <div key={g.id} className="relative group flex items-center justify-center w-full">
                                    {/* Left white Discord pill indicator */}
                                    <span
                                        className={`absolute left-0 w-1 rounded-r-full bg-white transition-all ${
                                            active ? 'h-9' : 'h-0 group-hover:h-5'
                                        }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => selectGuild(g.id)}
                                        title={g.name}
                                        className={`w-11 h-11 overflow-hidden flex items-center justify-center text-xs font-bold transition-all duration-200 ${
                                            active
                                                ? 'rounded-[15px] ring-2 ring-[#5865F2] bg-[#5865F2] text-white'
                                                : 'rounded-[24px] hover:rounded-[15px] bg-[#313338] hover:bg-[#5865F2] text-[#dbdee1] hover:text-white'
                                        }`}
                                    >
                                        {g.icon ? (
                                            <img src={g.icon} alt={g.name} className="w-full h-full object-cover" />
                                        ) : (
                                            g.name.slice(0, 2).toUpperCase()
                                        )}
                                    </button>
                                </div>
                            );
                        })}

                        <div className="w-8 h-0.5 bg-[#35363c] rounded-full my-1" />
                        <button
                            type="button"
                            onClick={forceRefreshAll}
                            title={tr('Refresh semua server & channel', 'Force refresh servers & channels')}
                            className="w-11 h-11 rounded-[24px] hover:rounded-[15px] bg-[#313338] hover:bg-[#23a55a] text-[#23a55a] hover:text-white flex items-center justify-center text-base transition-all"
                        >
                            🔄
                        </button>
                    </div>

                    {/* PANE 2: CHANNEL SIDEBAR + BOTTOM BOT STRIP */}
                    <div
                        className={`${
                            mobileDrawerOpen ? 'flex absolute inset-y-0 left-[66px] z-30 shadow-2xl' : 'hidden md:flex'
                        } w-60 bg-[#2b2d31] flex-col shrink-0 border-r border-[#1e1f22]`}
                    >
                        {/* Server Header */}
                        <div className="h-12 px-3.5 border-b border-[#1e1f22] flex items-center justify-between gap-2 shrink-0 shadow-xs">
                            <h2 className="font-bold text-sm text-white truncate">
                                {activeGuild?.name || tr('Server Discord', 'Discord Server')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => {
                                    setNewParentId('');
                                    setNewType(0);
                                    setCreateModal(true);
                                }}
                                disabled={!activeGuildId}
                                title={tr('Buat Channel Baru', 'Create Channel')}
                                className="w-6 h-6 rounded hover:bg-[#404249] text-[#b5bac1] hover:text-white flex items-center justify-center text-base font-bold disabled:opacity-40"
                            >
                                +
                            </button>
                        </div>

                        {/* Quick Filter */}
                        <div className="px-2.5 pt-2.5 pb-1 shrink-0">
                            <input
                                type="text"
                                value={channelSearch}
                                onChange={(e) => setChannelSearch(e.target.value)}
                                placeholder={tr('Cari channel...', 'Filter channels...')}
                                className="w-full px-2.5 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                            />
                        </div>

                        {/* Collapsible Categories & Channels */}
                        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3 custom-scrollbar">
                            {isLoadingChannels ? (
                                <div className="space-y-2 p-1">
                                    {Array.from({ length: 9 }).map((_, i) => (
                                        <div key={i} className="h-7 rounded-md bg-[#35373c] animate-pulse" />
                                    ))}
                                </div>
                            ) : groupedByCategory.length === 0 ? (
                                <div className="p-4 text-center space-y-2">
                                    <p className="text-xs text-[#949ba4]">
                                        {tr('Tidak ada channel.', 'No channels found.')}
                                    </p>
                                    <button
                                        onClick={forceRefreshAll}
                                        className="px-3 py-1 rounded bg-[#5865F2] text-white text-xs font-semibold"
                                    >
                                        🔄 {tr('Muat Ulang', 'Reload')}
                                    </button>
                                </div>
                            ) : (
                                groupedByCategory.map((group) => {
                                    const collapsed = !!collapsedCategories[group.id];
                                    return (
                                        <div key={group.id} className="space-y-0.5">
                                            <div className="group/cat px-1 py-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[#949ba4] hover:text-[#dbdee1]">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setCollapsedCategories((prev) => ({
                                                            ...prev,
                                                            [group.id]: !prev[group.id],
                                                        }))
                                                    }
                                                    className="flex items-center gap-1 min-w-0 flex-1 text-left"
                                                >
                                                    <span className="text-[9px] w-3 inline-block">
                                                        {collapsed ? '▸' : '▾'}
                                                    </span>
                                                    <span className="truncate">{group.name}</span>
                                                </button>
                                                {group.realCategoryId && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setNewParentId(group.realCategoryId || '');
                                                            setNewType(0);
                                                            setCreateModal(true);
                                                        }}
                                                        className="opacity-0 group-hover/cat:opacity-100 hover:text-white px-1"
                                                        title={tr('Buat channel di kategori ini', 'Create channel here')}
                                                    >
                                                        +
                                                    </button>
                                                )}
                                            </div>

                                            {!collapsed &&
                                                group.items.map((c) => {
                                                    const active = c.id === activeChannelId;
                                                    const icon = CHANNEL_ICON[c.type] ?? '#';
                                                    return (
                                                        <div
                                                            key={c.id}
                                                            className={`group/ch flex items-center rounded-md px-2 py-1.5 transition-colors ${
                                                                active
                                                                    ? 'bg-[#404249] text-white font-semibold'
                                                                    : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                                                            }`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => selectChannel(c.id)}
                                                                className="flex items-center gap-2 min-w-0 flex-1 text-left text-[13.5px]"
                                                            >
                                                                <span className="text-[#80848e] w-4 text-center shrink-0">
                                                                    {icon}
                                                                </span>
                                                                <span className="truncate">{c.name}</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    openEditChannel(c);
                                                                }}
                                                                className="opacity-0 group-hover/ch:opacity-100 text-[11px] text-[#949ba4] hover:text-white px-1"
                                                                title={tr('Edit Channel', 'Edit Channel')}
                                                            >
                                                                ⚙️
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Bottom Discord Bot Status Strip */}
                        <div className="h-[52px] px-2.5 bg-[#232428] border-t border-[#1e1f22] flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="relative shrink-0">
                                    <img
                                        src={botUser?.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                                        alt="Bot"
                                        className="w-8 h-8 rounded-full object-cover"
                                    />
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#23a55a] border-2 border-[#232428] absolute -bottom-0.5 -right-0.5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-white truncate">
                                        {botUser?.displayName || 'ARIES Bot'}
                                    </p>
                                    <p className="text-[10px] text-[#949ba4] truncate">
                                        @{botUser?.username || 'bot'}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setLiveAutoSync((v) => !v)}
                                title={tr('Sinkronisasi chat otomatis tiap 5 detik', 'Auto-sync messages every 5s')}
                                className={`px-2 py-1 rounded text-[10px] font-bold transition-colors shrink-0 ${
                                    liveAutoSync
                                        ? 'bg-[#23a55a]/20 text-[#23a55a] border border-[#23a55a]/40'
                                        : 'bg-[#1e1f22] text-[#949ba4]'
                                }`}
                            >
                                {liveAutoSync ? '● LIVE' : 'PAUSED'}
                            </button>
                        </div>
                    </div>

                    {/* PANE 3: MAIN CHAT CANVAS */}
                    <div
                        className="flex-1 flex flex-col min-w-0 bg-[#313338] relative"
                        onDragOver={(e) => {
                            if (!isMessageable) return;
                            e.preventDefault();
                            setIsDraggingFile(true);
                        }}
                        onDragLeave={(e) => {
                            if (e.currentTarget === e.target) setIsDraggingFile(false);
                        }}
                        onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingFile(false);
                            if (!isMessageable) return;
                            const dropped = Array.from(e.dataTransfer?.files || []);
                            if (dropped.length > 0) handleAddFiles(dropped);
                        }}
                    >
                        {/* Drag & Drop File Overlay */}
                        {isDraggingFile && activeChannel && (
                            <div className="absolute inset-0 z-40 bg-[#5865F2]/25 backdrop-blur-xs border-2 border-dashed border-[#5865F2] flex items-center justify-center pointer-events-none">
                                <div className="px-6 py-4 rounded-2xl bg-[#2b2d31] border border-[#5865F2] text-center shadow-2xl">
                                    <p className="text-3xl mb-1">📎</p>
                                    <p className="text-sm font-bold text-white">
                                        {tr(`Upload file ke #${activeChannel.name}`, `Upload files to #${activeChannel.name}`)}
                                    </p>
                                    <p className="text-xs text-[#949ba4] mt-0.5">
                                        {tr('Lepaskan untuk melampirkan ke pesan', 'Drop to attach to message')}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Top Channel Bar */}
                        <div className="h-12 px-3 sm:px-4 border-b border-[#1e1f22] flex items-center justify-between gap-2 shrink-0 shadow-xs">
                            <div className="flex items-center gap-2 min-w-0">
                                <button
                                    type="button"
                                    onClick={() => setMobileDrawerOpen((v) => !v)}
                                    className="md:hidden px-2 py-1 rounded bg-[#2b2d31] text-white text-xs font-bold"
                                >
                                    ☰
                                </button>
                                <span className="text-lg text-[#80848e] font-bold shrink-0">
                                    {activeChannel ? CHANNEL_ICON[activeChannel.type] ?? '#' : '#'}
                                </span>
                                <h3 className="font-bold text-[15px] text-white truncate">
                                    {activeChannel?.name || tr('Pilih Channel', 'Select Channel')}
                                </h3>
                                {activeChannel?.topic && (
                                    <>
                                        <span className="hidden sm:inline text-[#4e5058]">|</span>
                                        <button
                                            type="button"
                                            onClick={() => openEditChannel(activeChannel)}
                                            className="hidden sm:block text-xs text-[#949ba4] hover:text-[#dbdee1] truncate max-w-xs"
                                            title={activeChannel.topic}
                                        >
                                            {activeChannel.topic}
                                        </button>
                                    </>
                                )}
                                {activeChannel && (activeChannel.rateLimitPerUser || 0) > 0 && (
                                    <span className="hidden md:inline px-1.5 py-0.5 rounded bg-[#2b2d31] text-[10px] text-[#949ba4]">
                                        🐢 {activeChannel.rateLimitPerUser}s
                                    </span>
                                )}
                            </div>

                            {activeChannel && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {/* In-channel search */}
                                    <input
                                        type="text"
                                        value={messageSearch}
                                        onChange={(e) => setMessageSearch(e.target.value)}
                                        placeholder={tr('Cari chat...', 'Search chat...')}
                                        className="hidden sm:block w-32 focus:w-44 transition-all px-2.5 py-1 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                                    />

                                    {/* Pins Popover Button */}
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setPinsOpen((v) => !v)}
                                            className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1 ${
                                                pinsOpen
                                                    ? 'bg-[#404249] text-white'
                                                    : 'text-[#b5bac1] hover:text-white hover:bg-[#35373c]'
                                            }`}
                                            title={tr('Pesan Disematkan (Pinned)', 'Pinned Messages')}
                                        >
                                            <span>📌</span>
                                            {pinnedMessages.length > 0 && (
                                                <span className="px-1 rounded-full bg-[#5865F2] text-white text-[10px]">
                                                    {pinnedMessages.length}
                                                </span>
                                            )}
                                        </button>

                                        {pinsOpen && (
                                            <div
                                                className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-xl bg-[#2b2d31] border border-[#1e1f22] shadow-2xl z-40 overflow-hidden"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div className="px-3.5 py-2.5 bg-[#232428] border-b border-[#1e1f22] flex items-center justify-between">
                                                    <p className="text-xs font-bold text-white">
                                                        📌 {tr('Pesan Disematkan', 'Pinned Messages')} ({pinnedMessages.length})
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPinsOpen(false)}
                                                        className="text-xs text-[#949ba4] hover:text-white"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                                <div className="max-h-80 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
                                                    {pinnedMessages.length === 0 ? (
                                                        <p className="text-center text-xs text-[#949ba4] py-6">
                                                            {tr('Belum ada pesan di-pin di channel ini.', 'No pinned messages in this channel.')}
                                                        </p>
                                                    ) : (
                                                        pinnedMessages.map((pm) => (
                                                            <div
                                                                key={pm.id}
                                                                className="p-2.5 rounded-lg bg-[#313338] border border-[#1e1f22] space-y-1.5"
                                                            >
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                                        <img
                                                                            src={pm.author.avatar}
                                                                            alt=""
                                                                            className="w-5 h-5 rounded-full object-cover"
                                                                        />
                                                                        <span className="text-xs font-bold text-white truncate">
                                                                            {pm.author.displayName}
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center gap-1 shrink-0">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleJumpToMessage(pm.id)}
                                                                            className="px-2 py-0.5 rounded bg-[#404249] hover:bg-[#5865F2] text-white text-[10px] font-semibold"
                                                                        >
                                                                            {tr('Lompat', 'Jump')}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleTogglePin(pm)}
                                                                            className="text-[11px] text-[#949ba4] hover:text-[#f23f43]"
                                                                            title={tr('Lepas Pin', 'Unpin')}
                                                                        >
                                                                            ✕
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                <div className="text-xs text-[#dbdee1] line-clamp-3">
                                                                    <DiscordMarkdown
                                                                        text={pm.content || pm.embeds[0]?.title || '[Embed / Attachment]'}
                                                                        membersById={membersById}
                                                                        rolesById={rolesById}
                                                                        channelsById={channelsById}
                                                                        compact
                                                                    />
                                                                </div>
                                                            </div>
                                                        ))
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Toggle Right Member List */}
                                    <button
                                        type="button"
                                        onClick={() => setShowMembersSidebar((v) => !v)}
                                        className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                            showMembersSidebar
                                                ? 'bg-[#404249] text-white'
                                                : 'text-[#b5bac1] hover:text-white hover:bg-[#35373c]'
                                        }`}
                                        title={tr('Tampilkan/Sembunyikan Daftar Member', 'Toggle Member List')}
                                    >
                                        👥
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.reload({
                                                only: ['messages', 'pinnedMessages'],
                                            })
                                        }
                                        className="px-2 py-1.5 rounded-md text-xs text-[#b5bac1] hover:text-white hover:bg-[#35373c]"
                                        title={tr('Muat ulang chat', 'Refresh chat')}
                                    >
                                        🔄
                                    </button>

                                    {isMessageable && (
                                        <button
                                            type="button"
                                            onClick={() => setPurgeModal(true)}
                                            className="px-2 py-1.5 rounded-md text-xs text-[#f0b232] hover:bg-[#f0b232]/15"
                                            title={tr('Hapus massal pesan (Purge)', 'Bulk Purge Messages')}
                                        >
                                            🧹
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => openEditChannel(activeChannel)}
                                        className="px-2 py-1.5 rounded-md text-xs text-[#b5bac1] hover:text-white hover:bg-[#35373c]"
                                        title={tr('Pengaturan Channel', 'Channel Settings')}
                                    >
                                        ⚙️
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleDeleteChannel}
                                        className="px-2 py-1.5 rounded-md text-xs text-[#f23f43] hover:bg-[#da373c]/20"
                                        title={tr('Hapus Channel', 'Delete Channel')}
                                    >
                                        🗑️
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Message Stream */}
                        <div
                            ref={feedRef}
                            onScroll={handleFeedScroll}
                            className="flex-1 overflow-y-auto py-4 custom-scrollbar"
                        >
                            {isLoadingMessages || isLoadingChannels ? (
                                <div className="px-4 space-y-5">
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <div key={i} className="flex items-start gap-4">
                                            <div className="w-10 h-10 rounded-full bg-[#2b2d31] animate-pulse shrink-0" />
                                            <div className="flex-1 space-y-2">
                                                <div className="h-3.5 w-36 rounded bg-[#2b2d31] animate-pulse" />
                                                <div className="h-3 w-3/4 rounded bg-[#2b2d31]/80 animate-pulse" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : !activeChannel ? (
                                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#949ba4]">
                                    <span className="text-4xl mb-2">💬</span>
                                    <p className="text-sm font-semibold text-white">
                                        {tr('Pilih channel teks di sebelah kiri', 'Select a text channel on the left')}
                                    </p>
                                </div>
                            ) : !isMessageable ? (
                                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#949ba4]">
                                    <span className="text-4xl mb-2">{CHANNEL_ICON[activeChannel.type] ?? '🔊'}</span>
                                    <p className="text-sm font-semibold text-white">
                                        {tr('Channel Voice / Forum', 'Voice / Forum Channel')}
                                    </p>
                                    <p className="text-xs max-w-md mt-1">
                                        {tr(
                                            'Pilih channel teks (# atau 📢) untuk membaca & mengirim pesan Discord.',
                                            'Pick a text (# or 📢) channel to view and send Discord messages.'
                                        )}
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {/* Load Older History Button OR Channel Start Banner */}
                                    <div className="px-4 pb-4">
                                        {hasMoreHistory && combinedMessages.length >= 50 ? (
                                            <div className="flex justify-center">
                                                <button
                                                    type="button"
                                                    disabled={loadingOlder}
                                                    onClick={handleLoadOlder}
                                                    className="px-4 py-1.5 rounded-full bg-[#2b2d31] hover:bg-[#404249] border border-[#1e1f22] text-xs font-semibold text-[#dbdee1] disabled:opacity-50"
                                                >
                                                    {loadingOlder
                                                        ? `⏳ ${tr('Memuat riwayat lama...', 'Loading older messages...')}`
                                                        : `⬆️ ${tr('Muat 50 Pesan Lebih Lama', 'Load 50 Older Messages')}`}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="pt-6 pb-4 border-b border-[#3f4147]">
                                                <div className="w-14 h-14 rounded-full bg-[#404249] flex items-center justify-center text-3xl font-bold text-white mb-3">
                                                    {CHANNEL_ICON[activeChannel.type] ?? '#'}
                                                </div>
                                                <h1 className="text-2xl font-extrabold text-white">
                                                    {tr(`Selamat datang di #${activeChannel.name}!`, `Welcome to #${activeChannel.name}!`)}
                                                </h1>
                                                <p className="text-xs text-[#949ba4] mt-1">
                                                    {activeChannel.topic ||
                                                        tr(
                                                            `Ini adalah awal dari channel #${activeChannel.name}.`,
                                                            `This is the start of the #${activeChannel.name} channel.`
                                                        )}
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {combinedMessages.length === 0 ? (
                                        <p className="text-center text-xs text-[#949ba4] py-8">
                                            {messageSearch
                                                ? tr('Tidak ada pesan yang cocok dengan pencarian.', 'No messages match your search.')
                                                : tr('Belum ada pesan di channel ini.', 'No messages in this channel yet.')}
                                        </p>
                                    ) : (
                                        combinedMessages.map((m, index) => {
                                            const prev = index > 0 ? combinedMessages[index - 1] : null;
                                            const curDate = new Date(m.timestamp);
                                            const prevDate = prev ? new Date(prev.timestamp) : null;

                                            const showDateDivider =
                                                !prevDate ||
                                                curDate.getFullYear() !== prevDate.getFullYear() ||
                                                curDate.getMonth() !== prevDate.getMonth() ||
                                                curDate.getDate() !== prevDate.getDate();

                                            const isGrouped =
                                                !showDateDivider &&
                                                Boolean(prev) &&
                                                prev!.author.id === m.author.id &&
                                                !m.referencedMessage &&
                                                curDate.getTime() - prevDate!.getTime() < 5 * 60 * 1000;

                                            return (
                                                <React.Fragment key={m.id}>
                                                    {showDateDivider && (
                                                        <div className="px-4 my-4 flex items-center gap-2 select-none">
                                                            <div className="flex-1 h-px bg-[#3f4147]" />
                                                            <span className="text-[11px] font-semibold text-[#949ba4]">
                                                                {curDate.toLocaleDateString(fmtLocale, {
                                                                    day: 'numeric',
                                                                    month: 'long',
                                                                    year: 'numeric',
                                                                })}
                                                            </span>
                                                            <div className="flex-1 h-px bg-[#3f4147]" />
                                                        </div>
                                                    )}

                                                    <DiscordMessageItem
                                                        message={m}
                                                        isGrouped={isGrouped}
                                                        isHighlighted={highlightedMsgId === m.id}
                                                        botUserId={botUser?.id}
                                                        membersById={membersById}
                                                        rolesById={rolesById}
                                                        channelsById={channelsById}
                                                        customEmojis={customEmojis}
                                                        serverName={activeGuild?.name}
                                                        isEditing={editingMsgId === m.id}
                                                        onStartEdit={(msg) => setEditingMsgId(msg.id)}
                                                        onCancelEdit={() => setEditingMsgId(null)}
                                                        onSaveEdit={handleSaveEdit}
                                                        onReply={(msg) => setReplyingTo(msg)}
                                                        onToggleReaction={handleToggleReaction}
                                                        onTogglePin={handleTogglePin}
                                                        onDelete={handleDeleteMsg}
                                                        onJumpToMessage={handleJumpToMessage}
                                                        onClickUser={openUserPopover}
                                                        onClickChannel={selectChannel}
                                                        onOpenLightbox={(url, alt) => setLightbox({ url, alt })}
                                                    />
                                                </React.Fragment>
                                            );
                                        })
                                    )}
                                </>
                            )}
                        </div>

                        {/* Bottom Discord Composer */}
                        {activeChannel && isMessageable && (
                            <DiscordComposer
                                channel={activeChannel}
                                serverName={activeGuild?.name}
                                members={members}
                                roles={roles}
                                channels={channelList}
                                customEmojis={customEmojis}
                                replyingTo={replyingTo}
                                replyPing={replyPing}
                                onToggleReplyPing={() => setReplyPing((v) => !v)}
                                onCancelReply={() => setReplyingTo(null)}
                                stagedFiles={stagedFiles}
                                onAddFiles={handleAddFiles}
                                onRemoveFile={(idx) =>
                                    setStagedFiles((prev) => prev.filter((_, i) => i !== idx))
                                }
                                externalInsertToken={externalInsertToken}
                                sending={sending}
                                onSend={handleSendMessage}
                                onEditLastBotMessage={() => {
                                    if (lastBotMessage) setEditingMsgId(lastBotMessage.id);
                                }}
                            />
                        )}
                    </div>

                    {/* PANE 4: RIGHT-SIDE DISCORD MEMBER LIST */}
                    {showMembersSidebar && (
                        <div className="hidden xl:flex w-60 bg-[#2b2d31] border-l border-[#1e1f22] flex-col shrink-0">
                            <div className="h-12 px-3.5 border-b border-[#1e1f22] flex items-center justify-between shrink-0">
                                <span className="text-xs font-bold uppercase tracking-wider text-[#949ba4]">
                                    {tr('Daftar Member', 'Member List')} — {members.length}
                                </span>
                            </div>

                            <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 custom-scrollbar">
                                {memberGroups.length === 0 ? (
                                    <p className="text-center text-xs text-[#949ba4] py-8">
                                        {tr('Memuat member server...', 'Loading server members...')}
                                    </p>
                                ) : (
                                    memberGroups.map((grp) => (
                                        <div key={grp.key} className="space-y-0.5">
                                            <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#949ba4] truncate">
                                                {grp.title} — {grp.items.length}
                                            </p>
                                            {grp.items.map((m) => (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        openUserPopover(
                                                            m.id,
                                                            {
                                                                id: m.id,
                                                                username: m.username,
                                                                displayName: m.displayName,
                                                                avatar: m.avatar,
                                                                isBot: m.isBot,
                                                            },
                                                            e.currentTarget
                                                        );
                                                    }}
                                                    className="w-full px-2 py-1.5 rounded-md hover:bg-[#35373c] flex items-center gap-2.5 text-left transition-colors"
                                                >
                                                    <div className="relative shrink-0">
                                                        <img
                                                            src={m.avatar}
                                                            alt={m.username}
                                                            className="w-8 h-8 rounded-full object-cover"
                                                            loading="lazy"
                                                        />
                                                        <span className="w-2.5 h-2.5 rounded-full bg-[#23a55a] border-2 border-[#2b2d31] absolute -bottom-0.5 -right-0.5" />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1">
                                                            <p
                                                                className="text-xs font-semibold truncate"
                                                                style={{ color: m.topRoleColor || '#dbdee1' }}
                                                            >
                                                                {m.displayName}
                                                            </p>
                                                            {m.isBot && (
                                                                <span className="px-1 rounded bg-[#5865F2] text-white text-[9px] font-bold uppercase shrink-0">
                                                                    APP
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[10px] text-[#949ba4] truncate">
                                                            @{m.username}
                                                        </p>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ═════════ MEMBER PROFILE POPOVER (CLICK ANY USER / MENTION) ═════════ */}
            {profilePopover && (
                <div
                    style={{ top: profilePopover.top, left: profilePopover.left }}
                    onClick={(e) => e.stopPropagation()}
                    className="fixed z-50 w-72 rounded-xl bg-[#232428] border border-[#1e1f22] shadow-2xl overflow-hidden text-[#dbdee1]"
                >
                    <div
                        className="h-14 w-full"
                        style={{ backgroundColor: profilePopover.member.topRoleColor || '#5865F2' }}
                    />
                    <div className="px-4 pb-4 -mt-8 space-y-3">
                        <div className="flex items-end justify-between">
                            <img
                                src={profilePopover.member.avatar}
                                alt=""
                                className="w-16 h-16 rounded-full border-4 border-[#232428] bg-[#232428] object-cover"
                            />
                            <button
                                type="button"
                                onClick={() => insertUserMention(profilePopover.member.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752c4] text-white text-xs font-bold shadow"
                            >
                                @ {tr('Mention di Chat', 'Mention')}
                            </button>
                        </div>

                        <div>
                            <div className="flex items-center gap-1.5">
                                <h4 className="text-base font-bold text-white truncate">
                                    {profilePopover.member.displayName}
                                </h4>
                                {profilePopover.member.isBot && (
                                    <span className="px-1.5 py-0.2 rounded bg-[#5865F2] text-white text-[9px] font-bold">
                                        APP
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-[#949ba4]">@{profilePopover.member.username}</p>
                        </div>

                        {profilePopover.member.roles.length > 0 && (
                            <div className="pt-2 border-t border-white/10">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#949ba4] mb-1.5">
                                    ROLES ({profilePopover.member.roles.length})
                                </p>
                                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                                    {profilePopover.member.roles.map((r) => (
                                        <span
                                            key={r.id}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2b2d31] text-[11px] font-medium text-[#dbdee1]"
                                        >
                                            <span
                                                className="w-2.5 h-2.5 rounded-full"
                                                style={{ backgroundColor: r.color || '#99aab5' }}
                                            />
                                            {r.name}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ═════════ IMAGE LIGHTBOX MODAL ═════════ */}
            {lightbox && (
                <div
                    className="fixed inset-0 z-[70] bg-black/85 flex flex-col items-center justify-center p-4"
                    onClick={() => setLightbox(null)}
                >
                    <img
                        src={lightbox.url}
                        alt={lightbox.alt || 'Image'}
                        onClick={(e) => e.stopPropagation()}
                        className="max-w-full max-h-[85vh] rounded-lg object-contain shadow-2xl"
                    />
                    <div className="mt-3 flex items-center gap-4 text-xs" onClick={(e) => e.stopPropagation()}>
                        <a
                            href={lightbox.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#00a8fc] hover:underline font-semibold"
                        >
                            ↗ {tr('Buka gambar asli di tab baru', 'Open original in browser')}
                        </a>
                        <button
                            type="button"
                            onClick={() => setLightbox(null)}
                            className="px-3 py-1 rounded bg-[#2b2d31] text-white"
                        >
                            {tr('Tutup (Esc)', 'Close (Esc)')}
                        </button>
                    </div>
                </div>
            )}

            {/* ═════════ CREATE CHANNEL MODAL ═════════ */}
            {createModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                    onClick={() => setCreateModal(false)}
                >
                    <form
                        onSubmit={handleCreateChannel}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-xl bg-[#313338] border border-[#1e1f22] text-[#dbdee1] p-5 space-y-4 shadow-2xl"
                    >
                        <h3 className="text-base font-bold text-white">
                            {tr('Buat Channel Discord', 'Create Discord Channel')}
                        </h3>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {[
                                { type: 0, label: '# Text' },
                                { type: 5, label: '📢 News' },
                                { type: 2, label: '🔊 Voice' },
                                { type: 4, label: '📁 Category' },
                            ].map((t) => (
                                <button
                                    key={t.type}
                                    type="button"
                                    onClick={() => setNewType(t.type)}
                                    className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                                        newType === t.type
                                            ? 'bg-[#5865F2] border-[#5865F2] text-white'
                                            : 'bg-[#2b2d31] border-[#1e1f22] text-[#b5bac1] hover:text-white'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                {tr('Nama Channel *', 'Channel Name *')}
                            </label>
                            <input
                                type="text"
                                required
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                placeholder="new-channel"
                                className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-sm text-white focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                            />
                        </div>

                        {newType !== 4 && categories.length > 0 && (
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                    {tr('Kategori', 'Category')}
                                </label>
                                <select
                                    value={newParentId}
                                    onChange={(e) => setNewParentId(e.target.value)}
                                    className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-xs text-white"
                                >
                                    <option value="">— {tr('Tanpa Kategori', 'No Category')} —</option>
                                    {categories.map((cat) => (
                                        <option key={cat.id} value={cat.id}>
                                            📁 {cat.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {newType !== 4 && (
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                    {tr('Topik Channel (Opsional)', 'Channel Topic (Optional)')}
                                </label>
                                <input
                                    type="text"
                                    value={newTopic}
                                    onChange={(e) => setNewTopic(e.target.value)}
                                    placeholder={tr('Topik diskusi...', 'Discussion topic...')}
                                    className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-xs text-white"
                                />
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setCreateModal(false)}
                                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#b5bac1] hover:text-white"
                            >
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752c4] text-white text-xs font-semibold"
                            >
                                {tr('Buat Channel', 'Create Channel')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* ═════════ EDIT CHANNEL MODAL (NAME, TOPIC, SLOWMODE) ═════════ */}
            {editChannelModal && activeChannel && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                    onClick={() => setEditChannelModal(false)}
                >
                    <form
                        onSubmit={handleUpdateChannel}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-xl bg-[#313338] border border-[#1e1f22] text-[#dbdee1] p-5 space-y-4 shadow-2xl"
                    >
                        <h3 className="text-base font-bold text-white">
                            ⚙️ {tr('Pengaturan Channel', 'Channel Settings')}: #{activeChannel.name}
                        </h3>

                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                {tr('Nama Channel', 'Channel Name')}
                            </label>
                            <input
                                type="text"
                                required
                                value={editChannelName}
                                onChange={(e) => setEditChannelName(e.target.value)}
                                className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-sm text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                {tr('Topik Channel', 'Channel Topic')}
                            </label>
                            <textarea
                                rows={2}
                                value={editChannelTopic}
                                onChange={(e) => setEditChannelTopic(e.target.value)}
                                className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-xs text-white"
                            />
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold uppercase text-[#949ba4] mb-1">
                                🐢 {tr('Slowmode', 'Slowmode Cooldown')}
                            </label>
                            <select
                                value={editSlowmode}
                                onChange={(e) => setEditSlowmode(parseInt(e.target.value, 10))}
                                className="w-full px-3 py-2 rounded-md bg-[#1e1f22] text-xs text-white"
                            >
                                {SLOWMODE_OPTIONS.map((o) => (
                                    <option key={o.sec} value={o.sec}>
                                        {locale === 'en' ? o.labelEn : o.labelId}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditChannelModal(false)}
                                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#b5bac1] hover:text-white"
                            >
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752c4] text-white text-xs font-semibold"
                            >
                                {tr('Simpan', 'Save Changes')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* ═════════ BULK PURGE MESSAGES MODAL ═════════ */}
            {purgeModal && activeChannel && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                    onClick={() => setPurgeModal(false)}
                >
                    <form
                        onSubmit={handlePurgeConfirm}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-xl bg-[#313338] border border-[#1e1f22] text-[#dbdee1] p-5 space-y-4 shadow-2xl"
                    >
                        <h3 className="text-base font-bold text-white">
                            🧹 {tr('Hapus Massal Pesan', 'Bulk Purge Messages')}
                        </h3>
                        <p className="text-xs text-[#949ba4]">
                            {tr(
                                `Pilih jumlah pesan terbaru di #${activeChannel.name} yang akan dihapus (pesan < 14 hari).`,
                                `Select how many recent messages (< 14 days old) in #${activeChannel.name} to delete.`
                            )}
                        </p>
                        <div className="grid grid-cols-5 gap-1.5">
                            {[5, 10, 25, 50, 100].map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setPurgeCount(n)}
                                    className={`py-2 rounded-lg text-xs font-bold border ${
                                        purgeCount === n
                                            ? 'bg-[#da373c] border-[#da373c] text-white'
                                            : 'bg-[#2b2d31] border-[#1e1f22] text-[#dbdee1]'
                                    }`}
                                >
                                    {n}
                                </button>
                            ))}
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setPurgeModal(false)}
                                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#b5bac1]"
                            >
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-lg bg-[#da373c] hover:bg-[#b52c31] text-white text-xs font-semibold"
                            >
                                {tr(`Hapus ${purgeCount} Pesan`, `Purge ${purgeCount}`)}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
