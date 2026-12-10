import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import CustomSelect, { CustomSelectOption } from '../../components/ui/select/CustomSelect';
import { useLanguage } from '../../context/LanguageContext';

interface GuildItem {
    id: string;
    name: string;
    icon: string | null;
}

interface ChannelItem {
    id: string;
    name: string;
    type: number;
    parentId: string | null;
    parent: string | null;
    position: number;
    topic: string;
}

interface ChatMessage {
    id: string;
    content: string;
    author: { id: string; username: string; displayName: string; avatar: string; isBot: boolean };
    timestamp: string;
    attachments: { id: string; name: string; url: string; contentType: string }[];
    embeds: { title?: string; description?: string; color?: string }[];
}

interface Props {
    guilds?: GuildItem[];
    activeGuildId?: string | null;
    channels?: ChannelItem[];
    activeChannelId?: string | null;
    messages?: ChatMessage[];
    discordError?: string | null;
}

const CHANNEL_ICON: Record<number, string> = {
    0: '#',
    2: '🔊',
    5: '📢',
    13: '🎙️',
    15: '💬',
};

export default function ChannelsIndex({
    guilds = [],
    activeGuildId = null,
    channels,
    activeChannelId = null,
    messages,
    discordError = null,
}: Props) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const isLoadingChannels = channels === undefined;
    const isLoadingMessages = messages === undefined;
    const channelList = channels ?? [];
    const messageList = messages ?? [];
    const [messageText, setMessageText] = useState('');
    const [embedMode, setEmbedMode] = useState(false);
    const [embedTitle, setEmbedTitle] = useState('');
    const [embedDesc, setEmbedDesc] = useState('');
    const [embedColor, setEmbedColor] = useState('#5865F2');
    const [createModal, setCreateModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newTopic, setNewTopic] = useState('');
    const [newParentId, setNewParentId] = useState('');
    const [channelSearch, setChannelSearch] = useState('');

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
        const groups: { id: string; name: string; items: ChannelItem[] }[] = [];

        if (uncategorized.length > 0) {
            groups.push({ id: 'uncategorized', name: 'General', items: uncategorized });
        }

        categories.forEach((cat) => {
            const items = visibleChannels.filter((c) => c.parentId === cat.id);
            if (items.length > 0) {
                groups.push({ id: cat.id, name: cat.name, items });
            }
        });

        // Include any channels whose parentId isn't in categories
        const knownParentIds = new Set(categories.map((c) => c.id));
        const orphaned = visibleChannels.filter((c) => c.parentId && !knownParentIds.has(c.parentId));
        if (orphaned.length > 0) {
            groups.push({ id: 'other', name: 'Other Channels', items: orphaned });
        }

        return groups;
    }, [categories, visibleChannels]);

    const activeChannel = channelList.find((c) => c.id === activeChannelId);
    const isMessageable = activeChannel ? [0, 5].includes(activeChannel.type) : false;

    const selectGuild = (guildId: string) => {
        router.get('/channels', { guild: guildId }, { preserveScroll: true });
    };

    const guildOptions = useMemo<CustomSelectOption<string>[]>(
        () =>
            guilds.map((g) => ({
                value: g.id,
                label: g.name,
                image: g.icon,
                icon: !g.icon ? (
                    <span className="w-5 h-5 rounded-md bg-[#435ebe]/15 text-[#435ebe] dark:text-blue-300 font-bold text-[10px] inline-flex items-center justify-center">
                        {g.name.slice(0, 2).toUpperCase()}
                    </span>
                ) : undefined,
            })),
        [guilds]
    );

    const selectChannel = (channelId: string) => {
        router.get(
            '/channels',
            { ...(activeGuildId ? { guild: activeGuildId } : {}), channel: channelId },
            {
                preserveState: true,
                preserveScroll: true,
                only: ['activeChannelId', 'messages', 'discordError'],
            }
        );
    };

    const forceRefreshAll = () => {
        router.get(
            '/channels',
            { ...(activeGuildId ? { guild: activeGuildId } : {}), ...(activeChannelId ? { channel: activeChannelId } : {}), refresh: 1 },
            { preserveScroll: true }
        );
    };

    const handleSend = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeChannelId) return;

        const payload: any = {};
        if (embedMode) {
            payload.embed = { title: embedTitle, description: embedDesc, color: embedColor };
        } else {
            payload.content = messageText;
        }

        router.post(`/channels/${activeChannelId}/messages`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setMessageText('');
                setEmbedTitle('');
                setEmbedDesc('');
            },
        });
    };

    const handleDeleteMsg = (msgId: string) => {
        if (!activeChannelId) return;
        router.delete(`/channels/${activeChannelId}/messages/${msgId}`, { preserveScroll: true });
    };

    const handlePurge = () => {
        if (!activeChannelId || !confirm(tr('Hapus 10 pesan terakhir di channel ini?', 'Purge last 10 messages in this channel?'))) return;
        router.post(`/channels/${activeChannelId}/purge`, { count: 10 }, { preserveScroll: true });
    };

    const handleCreateChannel = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            '/channels',
            {
                name: newName,
                topic: newTopic,
                type: 0,
                parent_id: newParentId || null,
                guild_id: activeGuildId || null,
            },
            {
                onSuccess: () => {
                    setCreateModal(false);
                    setNewName('');
                    setNewTopic('');
                    setNewParentId('');
                },
            }
        );
    };

    const handleDeleteChannel = () => {
        if (!activeChannel || !confirm(tr(`Hapus channel #${activeChannel.name}?`, `Delete channel #${activeChannel.name}?`))) return;
        router.delete(`/channels/${activeChannel.id}`);
    };

    return (
        <AppLayout title={tr('Channel & Chat', 'Channels & Chat')}>
            <div className="space-y-4">
                {discordError && (
                    <div className="p-4 rounded-lg bg-warning-50 dark:bg-warning-500/15 border border-warning-200 dark:border-warning-500/30 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm text-warning-800 dark:text-warning-300">
                            <strong>⚠️ {tr('Info Discord:', 'Discord Info:')}</strong> {discordError}
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={forceRefreshAll}
                                className="px-3 py-1.5 rounded-lg bg-warning-600 text-white text-xs font-semibold"
                            >
                                🔄 {tr('Coba Muat Ulang', 'Try Reloading')}
                            </button>
                            <Link
                                href="/bot-monitor"
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-warning-300 text-xs font-semibold text-warning-700 dark:text-warning-300"
                            >
                                ⚙️ {tr('Cek Bot Studio', 'Check Bot Studio')}
                            </Link>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-150px)]">
                    {/* Channels Sidebar */}
                    <div className="lg:col-span-3 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden">
                        <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h2 className="font-bold text-sm text-gray-900 dark:text-white">
                                    {tr('Channel', 'Channels')} ({visibleChannels.length})
                                </h2>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        onClick={forceRefreshAll}
                                        className="px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50"
                                        title={tr('Muat Ulang Channel & Server', 'Reload Channels & Servers')}
                                    >
                                        🔄
                                    </button>
                                    <button
                                        onClick={() => setCreateModal(true)}
                                        disabled={!activeGuildId}
                                        className="px-2.5 py-1 rounded-lg bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold"
                                    >
                                        + {tr('Baru', 'New')}
                                    </button>
                                </div>
                            </div>

                            {guilds.length > 0 && (
                                <CustomSelect
                                    options={guildOptions}
                                    value={activeGuildId || guilds[0]?.id || ''}
                                    onChange={(val: string) => selectGuild(val)}
                                    placeholder={tr('Pilih Server Discord...', 'Select Discord Server...')}
                                    size="sm"
                                    searchable={guilds.length > 4}
                                />
                            )}

                            <input
                                type="text"
                                value={channelSearch}
                                onChange={(e) => setChannelSearch(e.target.value)}
                                placeholder={tr('Filter channel...', 'Filter channels...')}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                            />
                        </div>

                        <div className="flex-1 overflow-y-auto p-2 space-y-3 custom-scrollbar">
                            {isLoadingChannels ? (
                                <div className="p-2 space-y-2.5">
                                    {Array.from({ length: 8 }).map((_, i) => (
                                        <div key={i} className="h-7 rounded-lg bg-gray-100 dark:bg-gray-800 animate-pulse" />
                                    ))}
                                </div>
                            ) : groupedByCategory.length === 0 ? (
                                <div className="p-4 text-center space-y-2">
                                    <p className="text-xs text-gray-400">{tr('Tidak ada channel yang ditemukan.', 'No channels found.')}</p>
                                    <button
                                        onClick={forceRefreshAll}
                                        className="px-3 py-1.5 rounded-lg bg-brand-500 text-white text-xs font-semibold"
                                    >
                                        🔄 {tr('Muat Ulang Channel', 'Reload Channels')}
                                    </button>
                                </div>
                            ) : (
                                groupedByCategory.map((group) => (
                                    <div key={group.id} className="space-y-0.5">
                                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                            {group.name}
                                        </p>
                                        {group.items.map((c) => {
                                            const icon = CHANNEL_ICON[c.type] ?? '#';
                                            return (
                                                <button
                                                    key={c.id}
                                                    onClick={() => selectChannel(c.id)}
                                                    className={`w-full text-left px-3 py-1.5 rounded-lg text-sm flex items-center gap-2 transition-colors ${
                                                        c.id === activeChannelId
                                                            ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400 font-semibold'
                                                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                                                    }`}
                                                >
                                                    <span className="text-gray-400 text-xs w-4 text-center">{icon}</span>
                                                    <span className="truncate">{c.name}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Live Chat Area */}
                    <div className="lg:col-span-9 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden">
                        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="font-bold text-gray-900 dark:text-white">
                                    {activeChannel ? `${CHANNEL_ICON[activeChannel.type] ?? '#'} ${activeChannel.name}` : tr('Pilih channel', 'Select a channel')}
                                </h3>
                                {activeChannel?.topic && (
                                    <p className="text-xs text-gray-400 truncate max-w-md">{activeChannel.topic}</p>
                                )}
                            </div>
                            {activeChannel && (
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => router.reload({ only: ['messages'] })}
                                        className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium"
                                    >
                                        🔄 {tr('Muat Ulang', 'Refresh')}
                                    </button>
                                    {isMessageable && (
                                        <button
                                            onClick={handlePurge}
                                            className="px-3 py-1.5 rounded-lg bg-warning-50 dark:bg-warning-500/15 text-warning-700 dark:text-warning-400 text-xs font-medium"
                                        >
                                            🧹 {tr('Hapus 10 Pesan', 'Purge 10')}
                                        </button>
                                    )}
                                    <button
                                        onClick={handleDeleteChannel}
                                        className="px-3 py-1.5 rounded-lg bg-error-50 dark:bg-error-500/15 text-error-600 text-xs font-medium"
                                    >
                                        🗑️ {tr('Hapus', 'Delete')}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                            {isLoadingMessages || isLoadingChannels ? (
                                <div className="space-y-4 py-2">
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <div key={i} className="flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-full bg-gray-200 dark:bg-gray-800 animate-pulse shrink-0" />
                                            <div className="flex-1 space-y-2">
                                                <div className="h-3.5 w-32 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                                                <div className="h-3 w-3/4 rounded bg-gray-100 dark:bg-gray-800/70 animate-pulse" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : !activeChannel ? (
                                <p className="text-center text-sm text-gray-400 py-12">
                                    {tr('Pilih channel teks di sebelah kiri untuk melihat & mengirim pesan.', 'Select a text channel on the left to view & send messages.')}
                                </p>
                            ) : !isMessageable ? (
                                <p className="text-center text-sm text-gray-400 py-12">
                                    {tr('Channel ini bertipe Voice/Forum (bukan channel teks standar). Pilih channel bertanda `#` atau `📢` untuk chat.', 'This is a Voice/Forum channel (not a standard text channel). Pick a `#` or `📢` channel to chat.')}
                                </p>
                            ) : messageList.length === 0 ? (
                                <p className="text-center text-sm text-gray-400 py-12">{tr('Belum ada pesan di channel ini (atau bot tidak memiliki izin Read Message History).', 'No messages in this channel yet (or the bot lacks Read Message History permission).')}</p>
                            ) : (
                                messageList.map((m) => (
                                    <div key={m.id} className="group flex items-start gap-3">
                                        <img src={m.author.avatar} alt={m.author.username} className="w-9 h-9 rounded-full object-cover" />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-sm text-gray-900 dark:text-white">
                                                    {m.author.displayName}
                                                </span>
                                                {m.author.isBot && (
                                                    <span className="px-1.5 py-0.5 rounded bg-[#5865F2] text-white text-[10px] font-bold">BOT</span>
                                                )}
                                                <span className="text-[11px] text-gray-400">
                                                    {new Date(m.timestamp).toLocaleString(fmtLocale)}
                                                </span>
                                                <button
                                                    onClick={() => handleDeleteMsg(m.id)}
                                                    className="ml-auto opacity-0 group-hover:opacity-100 text-xs text-error-500"
                                                >
                                                    {tr('Hapus', 'Delete')}
                                                </button>
                                            </div>
                                            {m.content && (
                                                <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap mt-0.5">
                                                    {m.content}
                                                </p>
                                            )}
                                            {m.attachments.map((a) => (
                                                <div key={a.id} className="mt-2">
                                                    {a.contentType?.startsWith('image/') ? (
                                                        <img src={a.url} alt={a.name} className="max-h-56 rounded-lg border border-gray-200 dark:border-gray-700" />
                                                    ) : (
                                                        <a href={a.url} target="_blank" rel="noreferrer" className="text-xs text-brand-500 underline">
                                                            📎 {a.name}
                                                        </a>
                                                    )}
                                                </div>
                                            ))}
                                            {m.embeds.map((e, i) => (
                                                <div
                                                    key={i}
                                                    className="mt-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/80 border-l-4 max-w-lg"
                                                    style={{ borderLeftColor: e.color || '#5865F2' }}
                                                >
                                                    {e.title && <p className="font-semibold text-sm text-gray-900 dark:text-white">{e.title}</p>}
                                                    {e.description && <p className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap mt-1">{e.description}</p>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Composer */}
                        {activeChannel && isMessageable && (
                            <form onSubmit={handleSend} className="p-4 border-t border-gray-100 dark:border-gray-800 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setEmbedMode(!embedMode)}
                                        className="text-brand-500 font-semibold hover:underline"
                                    >
                                        {embedMode
                                            ? `← ${tr('Beralih ke Pesan Biasa', 'Switch to Plain Message')}`
                                            : `✨ ${tr('Beralih ke Rich Embed Builder', 'Switch to Rich Embed Builder')}`}
                                    </button>
                                </div>
                                {embedMode ? (
                                    <div className="space-y-2">
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={embedTitle}
                                                onChange={(e) => setEmbedTitle(e.target.value)}
                                                placeholder={tr('Judul Embed', 'Embed Title')}
                                                required
                                                className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                                            />
                                            <input
                                                type="color"
                                                value={embedColor}
                                                onChange={(e) => setEmbedColor(e.target.value)}
                                                className="w-12 h-10 rounded-lg border border-gray-200 dark:border-gray-700"
                                            />
                                        </div>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={embedDesc}
                                                onChange={(e) => setEmbedDesc(e.target.value)}
                                                placeholder={tr('Deskripsi Embed...', 'Embed Description...')}
                                                required
                                                className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                                            />
                                            <button type="submit" className="px-5 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">
                                                {tr('Kirim Embed', 'Send Embed')}
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={messageText}
                                            onChange={(e) => setMessageText(e.target.value)}
                                            placeholder={tr(`Kirim pesan ke #${activeChannel.name}...`, `Message #${activeChannel.name}...`)}
                                            className="flex-1 px-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                                        />
                                        <button type="submit" className="px-5 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold">
                                            {tr('Kirim', 'Send')}
                                        </button>
                                    </div>
                                )}
                            </form>
                        )}
                    </div>
                </div>
            </div>

            {createModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setCreateModal(false)}>
                    <form
                        onSubmit={handleCreateChannel}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{tr('Buat Channel Teks Discord', 'Create Discord Text Channel')}</h3>
                        <input
                            type="text"
                            required
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="channel-name"
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        {categories.length > 0 && (
                            <select
                                value={newParentId}
                                onChange={(e) => setNewParentId(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                            >
                                <option value="">— {tr('Tanpa Kategori', 'No Category')} —</option>
                                {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>📁 {cat.name}</option>
                                ))}
                            </select>
                        )}
                        <input
                            type="text"
                            value={newTopic}
                            onChange={(e) => setNewTopic(e.target.value)}
                            placeholder={tr('Topik (opsional)', 'Topic (optional)')}
                            className="w-full px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 rounded-lg border text-sm">{tr('Batal', 'Cancel')}</button>
                            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold">{tr('Buat', 'Create')}</button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
