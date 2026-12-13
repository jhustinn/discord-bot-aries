import React, { useEffect, useState } from 'react';
import { ChannelItem, ChatMember, ChatMessage, ChatRole, CustomEmoji, MessageReaction } from './types';
import DiscordMarkdown from './DiscordMarkdown';
import DiscordEmojiPicker from './DiscordEmojiPicker';
import { useLanguage } from '../../../context/LanguageContext';

interface DiscordMessageItemProps {
    message: ChatMessage;
    isGrouped: boolean;
    isHighlighted: boolean;
    botUserId?: string | null;
    membersById: Map<string, ChatMember>;
    rolesById: Map<string, ChatRole>;
    channelsById: Map<string, ChannelItem>;
    customEmojis: CustomEmoji[];
    serverName?: string;
    isEditing: boolean;
    onStartEdit: (msg: ChatMessage) => void;
    onCancelEdit: () => void;
    onSaveEdit: (msgId: string, newContent: string) => void;
    onReply: (msg: ChatMessage) => void;
    onToggleReaction: (msgId: string, emojiKey: string, action: 'add' | 'remove') => void;
    onTogglePin: (msg: ChatMessage) => void;
    onDelete: (msgId: string) => void;
    onJumpToMessage: (msgId: string) => void;
    onClickUser: (userId: string, fallbackAuthor: ChatMessage['author'], anchorEl: HTMLElement) => void;
    onClickChannel: (channelId: string) => void;
    onOpenLightbox: (url: string, alt?: string) => void;
}

function formatBytes(bytes: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
}

function formatSmartTime(iso: string, locale: string, todayLabel: string, yesterdayLabel: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
        d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const isYesterday =
        d.getFullYear() === yest.getFullYear() && d.getMonth() === yest.getMonth() && d.getDate() === yest.getDate();

    const time = d.toLocaleTimeString(locale === 'en' ? 'en-US' : 'id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });

    if (sameDay) return `${todayLabel} ${time}`;
    if (isYesterday) return `${yesterdayLabel} ${time}`;
    return d.toLocaleString(locale === 'en' ? 'en-US' : 'id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function reactionToKey(r: MessageReaction): string {
    return r.emoji.id ? `${r.emoji.name}:${r.emoji.id}` : r.emoji.name;
}

export default function DiscordMessageItem({
    message,
    isGrouped,
    isHighlighted,
    botUserId,
    membersById,
    rolesById,
    channelsById,
    customEmojis,
    serverName,
    isEditing,
    onStartEdit,
    onCancelEdit,
    onSaveEdit,
    onReply,
    onToggleReaction,
    onTogglePin,
    onDelete,
    onJumpToMessage,
    onClickUser,
    onClickChannel,
    onOpenLightbox,
}: DiscordMessageItemProps) {
    const { tr, locale } = useLanguage();
    const [editDraft, setEditDraft] = useState(message.content);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [copiedId, setCopiedId] = useState(false);

    useEffect(() => {
        if (isEditing) {
            setEditDraft(message.content);
        }
    }, [isEditing, message.id, message.content]);

    const authorMember = membersById.get(message.author.id);
    const authorNameColor = authorMember?.topRoleColor || undefined;
    const canEdit = Boolean(botUserId && message.author.id === botUserId);

    const mentionsBotOrEveryone =
        Boolean(message.mentionEveryone) ||
        Boolean(botUserId && message.mentions?.some((m) => m.id === botUserId));

    const shortTime = (() => {
        const d = new Date(message.timestamp);
        return Number.isNaN(d.getTime())
            ? ''
            : d.toLocaleTimeString(locale === 'en' ? 'en-US' : 'id-ID', { hour: '2-digit', minute: '2-digit' });
    })();

    const imageAttachments = message.attachments.filter((a) => a.contentType?.startsWith('image/'));
    const otherAttachments = message.attachments.filter((a) => !a.contentType?.startsWith('image/'));

    const refMsg = message.referencedMessage;
    const refMember = refMsg?.author?.id ? membersById.get(refMsg.author.id) : undefined;
    const refColor = refMember?.topRoleColor || undefined;

    return (
        <div
            id={`msg-${message.id}`}
            className={`group relative px-4 transition-colors ${
                isGrouped ? 'py-0.5' : 'mt-3.5 pt-1 pb-0.5'
            } ${
                isHighlighted
                    ? 'bg-[#5865F2]/20 ring-1 ring-[#5865F2]/40'
                    : mentionsBotOrEveryone
                    ? 'bg-[#f0b232]/10 border-l-2 border-[#f0b232] hover:bg-[#f0b232]/15'
                    : 'hover:bg-[#2e3035]'
            }`}
        >
            {/* Floating Hover Action Toolbar */}
            {!isEditing && (
                <div className="hidden group-hover:flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-[#2b2d31] border border-[#1e1f22] shadow-lg absolute -top-4 right-4 z-20">
                    {['👍', '❤️', '🔥'].map((em) => (
                        <button
                            key={em}
                            type="button"
                            onClick={() => {
                                const existing = message.reactions?.find((r) => !r.emoji.id && r.emoji.name === em);
                                onToggleReaction(message.id, em, existing?.me ? 'remove' : 'add');
                            }}
                            className="w-7 h-7 rounded hover:bg-[#404249] flex items-center justify-center text-sm transition-transform hover:scale-110"
                            title={tr(`Reaksi ${em}`, `React with ${em}`)}
                        >
                            {em}
                        </button>
                    ))}
                    <div className="w-px h-4 bg-[#3f4147] mx-0.5" />
                    <button
                        type="button"
                        onClick={() => setPickerOpen((v) => !v)}
                        className="w-7 h-7 rounded hover:bg-[#404249] text-[#b5bac1] hover:text-white flex items-center justify-center text-xs"
                        title={tr('Tambah Reaksi', 'Add Reaction')}
                    >
                        ☺+
                    </button>
                    <button
                        type="button"
                        onClick={() => onReply(message)}
                        className="w-7 h-7 rounded hover:bg-[#404249] text-[#b5bac1] hover:text-white flex items-center justify-center text-xs"
                        title={tr('Balas Pesan (Reply)', 'Reply')}
                    >
                        ↩️
                    </button>
                    {canEdit && (
                        <button
                            type="button"
                            onClick={() => onStartEdit(message)}
                            className="w-7 h-7 rounded hover:bg-[#404249] text-[#b5bac1] hover:text-white flex items-center justify-center text-xs"
                            title={tr('Edit Pesan Bot', 'Edit Message')}
                        >
                            ✏️
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => onTogglePin(message)}
                        className={`w-7 h-7 rounded hover:bg-[#404249] flex items-center justify-center text-xs ${
                            message.pinned ? 'text-amber-400' : 'text-[#b5bac1] hover:text-white'
                        }`}
                        title={message.pinned ? tr('Lepas Pin', 'Unpin Message') : tr('Pin Pesan', 'Pin Message')}
                    >
                        📌
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            navigator.clipboard?.writeText(message.content || message.id);
                            setCopiedId(true);
                            setTimeout(() => setCopiedId(false), 1200);
                        }}
                        className="w-7 h-7 rounded hover:bg-[#404249] text-[#b5bac1] hover:text-white flex items-center justify-center text-xs"
                        title={copiedId ? 'Copied!' : tr('Salin Teks / ID', 'Copy Text / ID')}
                    >
                        {copiedId ? '✓' : '📋'}
                    </button>
                    <button
                        type="button"
                        onClick={() => onDelete(message.id)}
                        className="w-7 h-7 rounded hover:bg-[#da373c] text-[#f23f43] hover:text-white flex items-center justify-center text-xs transition-colors"
                        title={tr('Hapus Pesan', 'Delete Message')}
                    >
                        🗑️
                    </button>
                </div>
            )}

            {/* Emoji Picker Popover */}
            {pickerOpen && (
                <div className="absolute right-4 top-5 z-40">
                    <DiscordEmojiPicker
                        customEmojis={customEmojis}
                        serverName={serverName}
                        onSelect={(sel) => {
                            const key = sel.custom ? `${sel.custom.name}:${sel.custom.id}` : sel.unicode || '';
                            if (key) onToggleReaction(message.id, key, 'add');
                        }}
                        onClose={() => setPickerOpen(false)}
                    />
                </div>
            )}

            {/* Reply Spine Header */}
            {refMsg && (
                <div className="flex items-center gap-1.5 ml-5 mb-1 text-xs text-[#b5bac1] select-none">
                    {/* Curved Discord Reply Spine */}
                    <div className="w-8 h-3 border-l-2 border-t-2 border-[#4e5058] rounded-tl-md mt-2 shrink-0" />
                    {refMsg.deleted || !refMsg.author ? (
                        <span className="italic text-[#949ba4]">
                            🗑️ {tr('Pesan asli telah dihapus atau tidak termuat', 'Original message was deleted')}
                        </span>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onJumpToMessage(refMsg.id)}
                            className="flex items-center gap-1.5 min-w-0 hover:text-white transition-colors text-left"
                        >
                            <img
                                src={refMsg.author.avatar}
                                alt={refMsg.author.username}
                                className="w-4 h-4 rounded-full object-cover shrink-0"
                            />
                            <span
                                className="font-semibold shrink-0 hover:underline"
                                style={refColor ? { color: refColor } : { color: '#dbdee1' }}
                            >
                                @{refMsg.author.displayName}
                            </span>
                            <span className="truncate text-[#949ba4] max-w-md">
                                {refMsg.content
                                    ? refMsg.content.replace(/<@!?(\d+)>/g, (_, id) => `@${membersById.get(id)?.displayName || id}`)
                                    : refMsg.hasAttachments
                                    ? `🖼️ ${tr('Klik untuk melihat lampiran', 'Click to see attachment')}`
                                    : '...'}
                            </span>
                        </button>
                    )}
                </div>
            )}

            <div className="flex items-start gap-4">
                {/* Left Avatar or Compact Timestamp */}
                {isGrouped ? (
                    <div className="w-10 shrink-0 text-[10px] text-[#949ba4] text-right pr-1 pt-1 opacity-0 group-hover:opacity-100 select-none tabular-nums">
                        {shortTime}
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={(e) => onClickUser(message.author.id, message.author, e.currentTarget)}
                        className="shrink-0 mt-0.5 rounded-full hover:opacity-90 focus:outline-none"
                    >
                        <img
                            src={message.author.avatar}
                            alt={message.author.username}
                            className="w-10 h-10 rounded-full object-cover"
                            loading="lazy"
                        />
                    </button>
                )}

                {/* Right Body */}
                <div className="flex-1 min-w-0">
                    {!isGrouped && (
                        <div className="flex items-center flex-wrap gap-1.5 mb-0.5">
                            <button
                                type="button"
                                onClick={(e) => onClickUser(message.author.id, message.author, e.currentTarget)}
                                className="text-[15px] font-semibold hover:underline leading-snug text-left"
                                style={{ color: authorNameColor || '#f2f3f5' }}
                            >
                                {message.author.displayName}
                            </button>
                            {message.author.isBot && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#5865F2] text-white text-[10px] font-bold uppercase tracking-wide">
                                    ✓ APP
                                </span>
                            )}
                            <span className="text-[11px] text-[#949ba4] ml-0.5">
                                {formatSmartTime(
                                    message.timestamp,
                                    locale,
                                    tr('Hari ini pukul', 'Today at'),
                                    tr('Kemarin pukul', 'Yesterday at')
                                )}
                            </span>
                            {message.pinned && (
                                <span
                                    className="text-[11px] text-amber-400"
                                    title={tr('Pesan disematkan', 'Pinned message')}
                                >
                                    📌
                                </span>
                            )}
                        </div>
                    )}

                    {/* Inline Editor OR Message Markdown */}
                    {isEditing ? (
                        <div className="my-1.5 space-y-1.5">
                            <textarea
                                autoFocus
                                rows={Math.min(8, Math.max(2, editDraft.split('\n').length))}
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        e.preventDefault();
                                        onCancelEdit();
                                    } else if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        if (editDraft.trim()) onSaveEdit(message.id, editDraft);
                                    }
                                }}
                                className="w-full px-3 py-2 rounded-lg bg-[#383a40] text-sm text-[#dbdee1] border border-[#5865F2] focus:outline-none resize-y"
                            />
                            <div className="flex items-center gap-2 text-[11px] text-[#949ba4]">
                                <span>
                                    Esc {tr('untuk batal', 'to cancel')} • Enter {tr('untuk simpan', 'to save')}
                                </span>
                                <button
                                    type="button"
                                    onClick={onCancelEdit}
                                    className="text-[#00a8fc] hover:underline font-medium"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => editDraft.trim() && onSaveEdit(message.id, editDraft)}
                                    className="px-2 py-0.5 rounded bg-[#5865F2] text-white font-semibold"
                                >
                                    {tr('Simpan', 'Save')}
                                </button>
                            </div>
                        </div>
                    ) : (
                        message.content && (
                            <div className="text-[14.5px] text-[#dbdee1]">
                                <DiscordMarkdown
                                    text={message.content}
                                    membersById={membersById}
                                    rolesById={rolesById}
                                    channelsById={channelsById}
                                    messageMentions={message.mentions}
                                    onClickMentionUser={(uid, el) => {
                                        const m = membersById.get(uid);
                                        const mm = message.mentions?.find((x) => x.id === uid);
                                        onClickUser(
                                            uid,
                                            {
                                                id: uid,
                                                username: m?.username || mm?.username || uid,
                                                displayName: m?.displayName || mm?.displayName || uid,
                                                avatar: m?.avatar || mm?.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png',
                                                isBot: m?.isBot || false,
                                            },
                                            el
                                        );
                                    }}
                                    onClickMentionChannel={onClickChannel}
                                    onClickImage={onOpenLightbox}
                                />
                                {message.editedTimestamp && (
                                    <span
                                        className="text-[10px] text-[#949ba4] ml-1.5 select-none"
                                        title={new Date(message.editedTimestamp).toLocaleString()}
                                    >
                                        ({tr('diedit', 'edited')})
                                    </span>
                                )}
                            </div>
                        )
                    )}

                    {/* Stickers */}
                    {message.stickers && message.stickers.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-1.5">
                            {message.stickers.map((st) =>
                                st.formatType !== 3 ? (
                                    <img
                                        key={st.id}
                                        src={`https://media.discordapp.net/stickers/${st.id}.png?size=160`}
                                        alt={st.name}
                                        title={st.name}
                                        className="w-32 h-32 object-contain"
                                        loading="lazy"
                                    />
                                ) : (
                                    <span
                                        key={st.id}
                                        className="px-2.5 py-1 rounded bg-[#2b2d31] text-xs text-[#949ba4] border border-[#1e1f22]"
                                    >
                                        🎨 {st.name}
                                    </span>
                                )
                            )}
                        </div>
                    )}

                    {/* Image Attachments Grid */}
                    {imageAttachments.length > 0 && (
                        <div
                            className={`mt-2 grid gap-1.5 ${
                                imageAttachments.length === 1 ? 'grid-cols-1 max-w-md' : 'grid-cols-2 max-w-lg'
                            }`}
                        >
                            {imageAttachments.map((a) => (
                                <button
                                    key={a.id}
                                    type="button"
                                    onClick={() => onOpenLightbox(a.url, a.name)}
                                    className="group/img relative overflow-hidden rounded-lg border border-[#1e1f22] bg-[#2b2d31] text-left focus:outline-none"
                                >
                                    <img
                                        src={a.url}
                                        alt={a.name}
                                        className="max-h-72 w-full object-cover group-hover/img:scale-[1.01] transition-transform"
                                        loading="lazy"
                                    />
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Video / Audio / Generic File Attachments */}
                    {otherAttachments.length > 0 && (
                        <div className="mt-2 space-y-1.5 max-w-lg">
                            {otherAttachments.map((a) => {
                                if (a.contentType?.startsWith('video/')) {
                                    return (
                                        <video
                                            key={a.id}
                                            src={a.url}
                                            controls
                                            className="max-h-72 w-full rounded-lg border border-[#1e1f22] bg-black"
                                        />
                                    );
                                }
                                if (a.contentType?.startsWith('audio/')) {
                                    return (
                                        <div
                                            key={a.id}
                                            className="p-2.5 rounded-lg bg-[#2b2d31] border border-[#1e1f22] space-y-1"
                                        >
                                            <p className="text-xs text-[#dbdee1] font-medium truncate">🎵 {a.name}</p>
                                            <audio src={a.url} controls className="w-full h-8" />
                                        </div>
                                    );
                                }
                                return (
                                    <a
                                        key={a.id}
                                        href={a.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#2b2d31] border border-[#1e1f22] hover:border-[#4e5058] transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="text-xl shrink-0">📄</span>
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-[#00a8fc] truncate">{a.name}</p>
                                                {a.size > 0 && (
                                                    <p className="text-[11px] text-[#949ba4]">{formatBytes(a.size)}</p>
                                                )}
                                            </div>
                                        </div>
                                        <span className="text-xs text-[#b5bac1] shrink-0">⬇️</span>
                                    </a>
                                );
                            })}
                        </div>
                    )}

                    {/* Rich Discord Embeds */}
                    {message.embeds.length > 0 && (
                        <div className="mt-1.5 space-y-2 max-w-xl">
                            {message.embeds.map((e, i) => (
                                <div
                                    key={i}
                                    className="rounded bg-[#2b2d31] p-3.5 border-l-4 space-y-2 shadow-xs"
                                    style={{ borderLeftColor: e.color || '#5865F2' }}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0 flex-1 space-y-1.5">
                                            {e.author?.name && (
                                                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                                                    {e.author.iconUrl && (
                                                        <img
                                                            src={e.author.iconUrl}
                                                            alt={e.author.name}
                                                            className="w-5 h-5 rounded-full object-cover"
                                                        />
                                                    )}
                                                    {e.author.url ? (
                                                        <a
                                                            href={e.author.url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="hover:underline"
                                                        >
                                                            {e.author.name}
                                                        </a>
                                                    ) : (
                                                        <span>{e.author.name}</span>
                                                    )}
                                                </div>
                                            )}

                                            {e.title &&
                                                (e.url ? (
                                                    <a
                                                        href={e.url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="block text-[15px] font-bold text-[#00a8fc] hover:underline"
                                                    >
                                                        {e.title}
                                                    </a>
                                                ) : (
                                                    <p className="text-[15px] font-bold text-white">{e.title}</p>
                                                ))}

                                            {e.description && (
                                                <div className="text-[13.5px] text-[#dbdee1]">
                                                    <DiscordMarkdown
                                                        text={e.description}
                                                        membersById={membersById}
                                                        rolesById={rolesById}
                                                        channelsById={channelsById}
                                                        onClickMentionChannel={onClickChannel}
                                                        compact
                                                    />
                                                </div>
                                            )}

                                            {e.fields && e.fields.length > 0 && (
                                                <div className="grid grid-cols-12 gap-2.5 pt-1">
                                                    {e.fields.map((f, fi) => (
                                                        <div key={fi} className={f.inline ? 'col-span-4' : 'col-span-12'}>
                                                            <p className="text-xs font-bold text-white">{f.name}</p>
                                                            <div className="text-xs text-[#dbdee1] mt-0.5">
                                                                <DiscordMarkdown
                                                                    text={f.value}
                                                                    membersById={membersById}
                                                                    rolesById={rolesById}
                                                                    channelsById={channelsById}
                                                                    onClickMentionChannel={onClickChannel}
                                                                    compact
                                                                />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {e.thumbnail && (
                                            <button
                                                type="button"
                                                onClick={() => onOpenLightbox(e.thumbnail!, e.title || 'Embed Thumbnail')}
                                                className="shrink-0"
                                            >
                                                <img
                                                    src={e.thumbnail}
                                                    alt="Thumbnail"
                                                    className="w-16 h-16 rounded-md object-cover"
                                                    loading="lazy"
                                                />
                                            </button>
                                        )}
                                    </div>

                                    {e.image && (
                                        <button
                                            type="button"
                                            onClick={() => onOpenLightbox(e.image!, e.title || 'Embed Image')}
                                            className="block pt-1"
                                        >
                                            <img
                                                src={e.image}
                                                alt="Embed Banner"
                                                className="max-h-64 rounded-md object-cover"
                                                loading="lazy"
                                            />
                                        </button>
                                    )}

                                    {(e.footer?.text || e.timestamp) && (
                                        <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[#949ba4]">
                                            {e.footer?.iconUrl && (
                                                <img src={e.footer.iconUrl} alt="" className="w-4 h-4 rounded-full object-cover" />
                                            )}
                                            {e.footer?.text && <span>{e.footer.text}</span>}
                                            {e.footer?.text && e.timestamp && <span>•</span>}
                                            {e.timestamp && <span>{new Date(e.timestamp).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID')}</span>}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Interactive Reactions Row */}
                    {message.reactions && message.reactions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {message.reactions.map((r, idx) => {
                                const key = reactionToKey(r);
                                const customUrl = r.emoji.id
                                    ? `https://cdn.discordapp.com/emojis/${r.emoji.id}.${r.emoji.animated ? 'gif' : 'webp'}?size=32`
                                    : null;
                                return (
                                    <button
                                        key={key + idx}
                                        type="button"
                                        onClick={() => onToggleReaction(message.id, key, r.me ? 'remove' : 'add')}
                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-semibold border transition-colors ${
                                            r.me
                                                ? 'bg-[#5865F2]/25 border-[#5865F2] text-white'
                                                : 'bg-[#2b2d31] border-transparent hover:border-[#4e5058] text-[#b5bac1]'
                                        }`}
                                        title={`:${r.emoji.name}:`}
                                    >
                                        {customUrl ? (
                                            <img src={customUrl} alt={r.emoji.name} className="w-4 h-4 object-contain" />
                                        ) : (
                                            <span>{r.emoji.name}</span>
                                        )}
                                        <span className="tabular-nums">{r.count}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
