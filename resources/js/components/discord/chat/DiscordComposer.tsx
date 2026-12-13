import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChannelItem, ChatMember, ChatMessage, ChatRole, CustomEmoji } from './types';
import DiscordEmojiPicker, { EmojiPickSelection, UNICODE_EMOJI_CATEGORIES } from './DiscordEmojiPicker';
import { useLanguage } from '../../../context/LanguageContext';

interface DiscordComposerProps {
    channel: ChannelItem;
    serverName?: string;
    members: ChatMember[];
    roles: ChatRole[];
    channels: ChannelItem[];
    customEmojis: CustomEmoji[];
    replyingTo: ChatMessage | null;
    replyPing: boolean;
    onToggleReplyPing: () => void;
    onCancelReply: () => void;
    stagedFiles: File[];
    onAddFiles: (files: File[]) => void;
    onRemoveFile: (index: number) => void;
    externalInsertToken?: { token: string; seq: number } | null;
    sending: boolean;
    onSend: (payload: {
        content: string;
        embed?: { title: string; description: string; color: string; footer?: string; image?: string } | null;
    }) => void;
    onEditLastBotMessage?: () => void;
}

interface AutocompleteItem {
    id: string;
    kind: 'everyone' | 'member' | 'role' | 'channel' | 'custom_emoji' | 'unicode_emoji';
    label: string;
    sublabel?: string;
    insertText: string;
    avatar?: string;
    color?: string;
    emojiUrl?: string;
    unicodeChar?: string;
    icon?: string;
}

const EMBED_SWATCHES = ['#5865F2', '#435ebe', '#23a55a', '#f0b232', '#da373c', '#9b59b6', '#0ea5e9', '#99aab5'];

export default function DiscordComposer({
    channel,
    serverName,
    members,
    roles,
    channels,
    customEmojis,
    replyingTo,
    replyPing,
    onToggleReplyPing,
    onCancelReply,
    stagedFiles,
    onAddFiles,
    onRemoveFile,
    externalInsertToken,
    sending,
    onSend,
    onEditLastBotMessage,
}: DiscordComposerProps) {
    const { tr } = useLanguage();
    const [text, setText] = useState('');
    const [cursorPos, setCursorPos] = useState(0);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [embedOpen, setEmbedOpen] = useState(false);
    const [embedTitle, setEmbedTitle] = useState('');
    const [embedDesc, setEmbedDesc] = useState('');
    const [embedColor, setEmbedColor] = useState('#5865F2');
    const [embedFooter, setEmbedFooter] = useState('');
    const [embedImage, setEmbedImage] = useState('');
    const [acIndex, setAcIndex] = useState(0);

    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Previews for staged image files (revoked cleanly on change)
    const filePreviews = useMemo(() => {
        return stagedFiles.map((f) => ({
            file: f,
            isImage: f.type.startsWith('image/'),
            url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '',
        }));
    }, [stagedFiles]);

    useEffect(() => {
        return () => {
            filePreviews.forEach((p) => {
                if (p.url) URL.revokeObjectURL(p.url);
            });
        };
    }, [filePreviews]);

    // Insert external mention (e.g. clicking "@ Mention" in a member popover)
    useEffect(() => {
        if (!externalInsertToken?.token) return;
        const token = externalInsertToken.token;
        setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token} `);
        requestAnimationFrame(() => textareaRef.current?.focus());
    }, [externalInsertToken?.seq]);

    // Focus textarea when starting a reply
    useEffect(() => {
        if (replyingTo) {
            requestAnimationFrame(() => textareaRef.current?.focus());
        }
    }, [replyingTo?.id]);

    // Auto-resize textarea height
    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(180, Math.max(24, el.scrollHeight))}px`;
    }, [text]);

    // Detect `@`, `#`, `:emoji` trigger token right before cursor
    const triggerMatch = useMemo(() => {
        const before = text.slice(0, cursorPos);
        const m = before.match(/(?:^|\s)([@#:])([^\s@#:]*)$/);
        if (!m) return null;
        const symbol = m[1] as '@' | '#' | ':';
        const query = m[2].toLowerCase();
        if (symbol === ':' && query.length < 2) return null;
        const startOffset = before.length - m[2].length - 1;
        return { symbol, query, startOffset, endOffset: cursorPos };
    }, [text, cursorPos]);

    const autocompleteItems = useMemo<AutocompleteItem[]>(() => {
        if (!triggerMatch) return [];
        const { symbol, query } = triggerMatch;

        if (symbol === '@') {
            const list: AutocompleteItem[] = [];
            if ('everyone'.includes(query)) {
                list.push({
                    id: 'everyone',
                    kind: 'everyone',
                    label: '@everyone',
                    sublabel: tr('Notifikasi semua member server', 'Notify everyone in this server'),
                    insertText: '@everyone ',
                    color: '#f0b232',
                });
            }
            if ('here'.includes(query)) {
                list.push({
                    id: 'here',
                    kind: 'everyone',
                    label: '@here',
                    sublabel: tr('Notifikasi member yang sedang online', 'Notify online members here'),
                    insertText: '@here ',
                    color: '#f0b232',
                });
            }

            members
                .filter(
                    (m) =>
                        !query ||
                        m.displayName.toLowerCase().includes(query) ||
                        m.username.toLowerCase().includes(query)
                )
                .slice(0, 8)
                .forEach((m) => {
                    list.push({
                        id: `u-${m.id}`,
                        kind: 'member',
                        label: m.displayName,
                        sublabel: `@${m.username}`,
                        insertText: `<@${m.id}> `,
                        avatar: m.avatar,
                        color: m.topRoleColor || undefined,
                    });
                });

            roles
                .filter((r) => r.name !== '@everyone' && (!query || r.name.toLowerCase().includes(query)))
                .slice(0, 6)
                .forEach((r) => {
                    list.push({
                        id: `r-${r.id}`,
                        kind: 'role',
                        label: `@${r.name}`,
                        sublabel: 'Role',
                        insertText: `<@&${r.id}> `,
                        color: r.color || '#99AAB5',
                    });
                });

            return list.slice(0, 12);
        }

        if (symbol === '#') {
            return channels
                .filter((c) => c.type !== 4 && (!query || c.name.toLowerCase().includes(query)))
                .slice(0, 12)
                .map((c) => ({
                    id: `c-${c.id}`,
                    kind: 'channel',
                    label: c.name,
                    sublabel: c.parent || undefined,
                    insertText: `<#${c.id}> `,
                    icon: c.type === 2 ? '🔊' : c.type === 5 ? '📢' : '#',
                }));
        }

        if (symbol === ':') {
            const list: AutocompleteItem[] = [];
            customEmojis
                .filter((e) => e.name.toLowerCase().includes(query))
                .slice(0, 8)
                .forEach((e) => {
                    list.push({
                        id: `ce-${e.id}`,
                        kind: 'custom_emoji',
                        label: `:${e.name}:`,
                        sublabel: serverName || 'Server Emoji',
                        insertText: `<${e.animated ? 'a' : ''}:${e.name}:${e.id}> `,
                        emojiUrl: e.url,
                    });
                });

            UNICODE_EMOJI_CATEGORIES.flatMap((c) => c.emojis)
                .filter((e) => e.name.includes(query))
                .slice(0, 8)
                .forEach((e) => {
                    list.push({
                        id: `ue-${e.char}-${e.name}`,
                        kind: 'unicode_emoji',
                        label: `:${e.name}:`,
                        insertText: `${e.char} `,
                        unicodeChar: e.char,
                    });
                });

            return list.slice(0, 12);
        }

        return [];
    }, [triggerMatch, members, roles, channels, customEmojis, serverName]);

    useEffect(() => {
        setAcIndex(0);
    }, [triggerMatch?.symbol, triggerMatch?.query]);

    const applyAutocomplete = (item: AutocompleteItem) => {
        if (!triggerMatch) return;
        const next = text.slice(0, triggerMatch.startOffset) + item.insertText + text.slice(triggerMatch.endOffset);
        const newPos = triggerMatch.startOffset + item.insertText.length;
        setText(next);
        setCursorPos(newPos);
        requestAnimationFrame(() => {
            const el = textareaRef.current;
            if (el) {
                el.focus();
                el.setSelectionRange(newPos, newPos);
            }
        });
    };

    const insertEmojiSelection = (sel: EmojiPickSelection) => {
        const snippet = sel.custom
            ? `<${sel.custom.animated ? 'a' : ''}:${sel.custom.name}:${sel.custom.id}> `
            : `${sel.unicode || ''} `;
        const el = textareaRef.current;
        const start = el?.selectionStart ?? text.length;
        const end = el?.selectionEnd ?? text.length;
        const next = text.slice(0, start) + snippet + text.slice(end);
        const pos = start + snippet.length;
        setText(next);
        setCursorPos(pos);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(pos, pos);
            }
        });
    };

    const hasEmbedData = embedOpen && (embedTitle.trim() !== '' || embedDesc.trim() !== '');
    const canSend = !sending && (text.trim().length > 0 || stagedFiles.length > 0 || hasEmbedData) && text.length <= 2000;

    const triggerSubmit = () => {
        if (!canSend) return;
        onSend({
            content: text,
            embed: hasEmbedData
                ? {
                      title: embedTitle.trim(),
                      description: embedDesc.trim(),
                      color: embedColor,
                      footer: embedFooter.trim() || undefined,
                      image: embedImage.trim() || undefined,
                  }
                : null,
        });
        setText('');
        setCursorPos(0);
        if (hasEmbedData) {
            setEmbedTitle('');
            setEmbedDesc('');
            setEmbedFooter('');
            setEmbedImage('');
            setEmbedOpen(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (autocompleteItems.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setAcIndex((i) => (i + 1) % autocompleteItems.length);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setAcIndex((i) => (i - 1 + autocompleteItems.length) % autocompleteItems.length);
                return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                applyAutocomplete(autocompleteItems[acIndex] || autocompleteItems[0]);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                setCursorPos(-1);
                return;
            }
        }

        if (e.key === 'ArrowUp' && text === '' && onEditLastBotMessage) {
            e.preventDefault();
            onEditLastBotMessage();
            return;
        }

        if (e.key === 'Enter' && !e.shiftKey && !embedOpen) {
            e.preventDefault();
            triggerSubmit();
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        const pastedFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file') {
                const f = item.getAsFile();
                if (f) pastedFiles.push(f);
            }
        }
        if (pastedFiles.length > 0) {
            e.preventDefault();
            onAddFiles(pastedFiles);
        }
    };

    return (
        <div className="px-4 pb-4 pt-1 relative shrink-0">
            {/* Live @Mention / #Channel / :Emoji: Autocomplete Popup */}
            {autocompleteItems.length > 0 && (
                <div className="absolute bottom-full left-4 right-4 mb-2 rounded-xl bg-[#2b2d31] border border-[#1e1f22] shadow-2xl overflow-hidden z-30 max-h-64 overflow-y-auto custom-scrollbar">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#949ba4] bg-[#232428] border-b border-[#1e1f22]">
                        {triggerMatch?.symbol === '@'
                            ? tr('Mention Member atau Role', 'Members & Roles')
                            : triggerMatch?.symbol === '#'
                            ? tr('Channel Teks & Voice', 'Text & Voice Channels')
                            : tr('Emoji', 'Emojis')}
                    </div>
                    <div className="p-1.5 space-y-0.5">
                        {autocompleteItems.map((item, idx) => (
                            <button
                                key={item.id}
                                type="button"
                                onMouseEnter={() => setAcIndex(idx)}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    applyAutocomplete(item);
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                                    idx === acIndex ? 'bg-[#404249] text-white' : 'text-[#dbdee1] hover:bg-[#35373c]'
                                }`}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    {item.avatar && (
                                        <img src={item.avatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                                    )}
                                    {item.kind === 'role' && (
                                        <span
                                            className="w-3.5 h-3.5 rounded-full shrink-0"
                                            style={{ backgroundColor: item.color || '#99aab5' }}
                                        />
                                    )}
                                    {item.kind === 'everyone' && (
                                        <span className="w-6 h-6 rounded-full bg-[#f0b232]/20 text-[#f0b232] flex items-center justify-center font-bold shrink-0">
                                            @
                                        </span>
                                    )}
                                    {item.icon && <span className="w-5 text-center text-[#949ba4] shrink-0">{item.icon}</span>}
                                    {item.emojiUrl && <img src={item.emojiUrl} alt="" className="w-5 h-5 object-contain shrink-0" />}
                                    {item.unicodeChar && <span className="text-base leading-none shrink-0">{item.unicodeChar}</span>}

                                    <span
                                        className="font-semibold truncate"
                                        style={item.color ? { color: item.color } : undefined}
                                    >
                                        {item.label}
                                    </span>
                                </div>
                                {item.sublabel && (
                                    <span className="text-[11px] text-[#949ba4] truncate shrink-0">{item.sublabel}</span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Emoji Picker Popup */}
            {emojiOpen && (
                <div className="absolute bottom-full right-4 mb-2 z-40">
                    <DiscordEmojiPicker
                        customEmojis={customEmojis}
                        serverName={serverName}
                        onSelect={insertEmojiSelection}
                        onClose={() => setEmojiOpen(false)}
                    />
                </div>
            )}

            {/* Collapsible Rich Embed Builder Drawer */}
            {embedOpen && (
                <div className="mb-2 p-3.5 rounded-xl bg-[#2b2d31] border border-[#1e1f22] space-y-2.5">
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>✨</span>
                            <span>{tr('Rich Embed Builder', 'Rich Embed Builder')}</span>
                        </p>
                        <button
                            type="button"
                            onClick={() => setEmbedOpen(false)}
                            className="text-xs text-[#949ba4] hover:text-white"
                        >
                            ✕
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                            type="text"
                            value={embedTitle}
                            onChange={(e) => setEmbedTitle(e.target.value)}
                            placeholder={tr('Judul Embed...', 'Embed Title...')}
                            className="sm:col-span-2 px-3 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                        />
                        <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#1e1f22]">
                            {EMBED_SWATCHES.map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    onClick={() => setEmbedColor(hex)}
                                    className={`w-4 h-4 rounded-full transition-transform ${
                                        embedColor === hex ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                />
                            ))}
                            <input
                                type="color"
                                value={embedColor}
                                onChange={(e) => setEmbedColor(e.target.value)}
                                className="w-5 h-5 bg-transparent border-0 cursor-pointer ml-auto"
                            />
                        </div>
                    </div>
                    <textarea
                        rows={2}
                        value={embedDesc}
                        onChange={(e) => setEmbedDesc(e.target.value)}
                        placeholder={tr('Deskripsi embed (mendukung Markdown & @mention)...', 'Embed description (supports Markdown & @mentions)...')}
                        className="w-full px-3 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                            type="text"
                            value={embedFooter}
                            onChange={(e) => setEmbedFooter(e.target.value)}
                            placeholder={tr('Footer (opsional)', 'Footer text (optional)')}
                            className="px-3 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none"
                        />
                        <input
                            type="url"
                            value={embedImage}
                            onChange={(e) => setEmbedImage(e.target.value)}
                            placeholder={tr('URL Gambar Banner (opsional)', 'Banner Image URL (optional)')}
                            className="px-3 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none"
                        />
                    </div>
                </div>
            )}

            {/* Unified Discord Composer Box */}
            <div className="rounded-xl bg-[#383a40] border border-[#2b2d31] overflow-hidden shadow-inner">
                {/* Active Reply Banner */}
                {replyingTo && (
                    <div className="px-3.5 py-2 bg-[#2b2d31] border-b border-[#1e1f22] flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[#949ba4]">↩️ {tr('Membalas ke', 'Replying to')}</span>
                            <strong className="text-white truncate">@{replyingTo.author.displayName}</strong>
                            {replyingTo.content && (
                                <span className="text-[#949ba4] truncate hidden sm:inline">
                                    — {replyingTo.content.slice(0, 60)}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={onToggleReplyPing}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                                    replyPing
                                        ? 'bg-[#5865F2] text-white'
                                        : 'bg-[#1e1f22] text-[#949ba4] hover:text-white'
                                }`}
                                title={tr('Aktif/matikan ping mention ke pengirim', 'Toggle mention ping to author')}
                            >
                                @ {replyPing ? 'ON' : 'OFF'}
                            </button>
                            <button
                                type="button"
                                onClick={onCancelReply}
                                className="w-5 h-5 rounded-full bg-[#1e1f22] text-[#b5bac1] hover:text-white flex items-center justify-center"
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                )}

                {/* Staged File Previews Strip */}
                {filePreviews.length > 0 && (
                    <div className="px-3.5 py-2.5 border-b border-[#2b2d31] flex flex-wrap gap-2.5 bg-[#2e3035]">
                        {filePreviews.map((p, idx) => (
                            <div
                                key={p.file.name + idx}
                                className="relative w-32 rounded-lg bg-[#2b2d31] border border-[#1e1f22] p-1.5 flex flex-col gap-1"
                            >
                                <button
                                    type="button"
                                    onClick={() => onRemoveFile(idx)}
                                    className="w-5 h-5 rounded-md bg-[#1e1f22] hover:bg-[#da373c] text-[#f23f43] hover:text-white text-[11px] font-bold flex items-center justify-center absolute -top-1.5 -right-1.5 shadow"
                                >
                                    ✕
                                </button>
                                {p.isImage ? (
                                    <img src={p.url} alt={p.file.name} className="w-full h-20 object-cover rounded" />
                                ) : (
                                    <div className="w-full h-20 rounded bg-[#1e1f22] flex items-center justify-center text-2xl">
                                        📄
                                    </div>
                                )}
                                <p className="text-[11px] text-[#dbdee1] truncate font-medium" title={p.file.name}>
                                    {p.file.name}
                                </p>
                            </div>
                        ))}
                    </div>
                )}

                {/* Main Input Row */}
                <div className="px-3 py-2 flex items-end gap-2">
                    <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length > 0) onAddFiles(files);
                            e.target.value = '';
                        }}
                    />

                    {/* Upload + Button */}
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-7 h-7 mb-0.5 rounded-full bg-[#b5bac1] hover:bg-white text-[#313338] flex items-center justify-center font-extrabold text-lg leading-none transition-colors shrink-0"
                        title={tr('Lampirkan file / gambar (maks 5 file @8MB)', 'Attach files / images (max 5 files @8MB)')}
                    >
                        +
                    </button>

                    {/* Auto-growing Textarea */}
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        value={text}
                        onChange={(e) => {
                            setText(e.target.value);
                            setCursorPos(e.target.selectionStart ?? e.target.value.length);
                        }}
                        onClick={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
                        onKeyUp={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
                        onKeyDown={handleKeyDown}
                        onPaste={handlePaste}
                        placeholder={tr(
                            `Kirim pesan ke #${channel.name} • ketik @ untuk tag, # untuk channel, : untuk emoji`,
                            `Message #${channel.name} • type @ to mention, # for channels, : for emojis`
                        )}
                        className="flex-1 bg-transparent text-[14.5px] text-[#dbdee1] placeholder-[#949ba4] focus:outline-none resize-none py-1 leading-relaxed max-h-44"
                    />

                    {/* Right Composer Action Icons */}
                    <div className="flex items-center gap-1.5 mb-0.5 shrink-0">
                        {text.length >= 1600 && (
                            <span
                                className={`text-[11px] font-mono tabular-nums ${
                                    text.length > 2000 ? 'text-[#f23f43] font-bold' : 'text-[#f0b232]'
                                }`}
                            >
                                {2000 - text.length}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => setEmbedOpen((v) => !v)}
                            className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                                embedOpen
                                    ? 'bg-[#5865F2] text-white'
                                    : 'text-[#b5bac1] hover:text-white hover:bg-white/10'
                            }`}
                            title={tr('Rich Embed Builder', 'Rich Embed Builder')}
                        >
                            ✨
                        </button>
                        <button
                            type="button"
                            onClick={() => setEmojiOpen((v) => !v)}
                            className={`w-7 h-7 rounded-md flex items-center justify-center text-base transition-colors ${
                                emojiOpen ? 'bg-[#5865F2] text-white' : 'text-[#b5bac1] hover:text-white hover:bg-white/10'
                            }`}
                            title={tr('Pilih Emoji', 'Pick Emoji')}
                        >
                            ☺
                        </button>
                        <button
                            type="button"
                            disabled={!canSend}
                            onClick={triggerSubmit}
                            className="px-3 py-1 rounded-md bg-[#5865F2] hover:bg-[#4752c4] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
                        >
                            {sending ? '...' : tr('Kirim', 'Send')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
