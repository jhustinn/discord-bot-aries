import React, { useMemo, useState } from 'react';
import { CustomEmoji } from './types';
import { useLanguage } from '../../../context/LanguageContext';

export interface EmojiPickSelection {
    unicode?: string;
    custom?: CustomEmoji;
}

interface DiscordEmojiPickerProps {
    customEmojis: CustomEmoji[];
    serverName?: string;
    onSelect: (selection: EmojiPickSelection) => void;
    onClose: () => void;
    align?: 'left' | 'right';
}

export const UNICODE_EMOJI_CATEGORIES: {
    id: string;
    icon: string;
    labelId: string;
    labelEn: string;
    emojis: { char: string; name: string }[];
}[] = [
    {
        id: 'popular',
        icon: '⭐',
        labelId: 'Populer',
        labelEn: 'Popular',
        emojis: [
            { char: '👍', name: 'thumbsup' },
            { char: '❤️', name: 'heart' },
            { char: '🔥', name: 'fire' },
            { char: '😂', name: 'joy' },
            { char: '🎉', name: 'tada' },
            { char: '✅', name: 'white_check_mark' },
            { char: '❌', name: 'x' },
            { char: '👀', name: 'eyes' },
            { char: '🚀', name: 'rocket' },
            { char: '💯', name: '100' },
            { char: '🫡', name: 'saluting_face' },
            { char: '🙏', name: 'pray' },
            { char: '😭', name: 'sob' },
            { char: '😎', name: 'sunglasses' },
            { char: '🤔', name: 'thinking' },
            { char: '👏', name: 'clap' },
        ],
    },
    {
        id: 'smileys',
        icon: '😀',
        labelId: 'Ekspresi',
        labelEn: 'Smileys',
        emojis: [
            { char: '😀', name: 'grinning' },
            { char: '😁', name: 'grin' },
            { char: '😅', name: 'sweat_smile' },
            { char: '🤣', name: 'rofl' },
            { char: '😊', name: 'blush' },
            { char: '😍', name: 'heart_eyes' },
            { char: '🤩', name: 'star_struck' },
            { char: '🥳', name: 'partying_face' },
            { char: '😤', name: 'triumph' },
            { char: '😡', name: 'rage' },
            { char: '🤯', name: 'exploding_head' },
            { char: '🥺', name: 'pleading_face' },
            { char: '😴', name: 'sleeping' },
            { char: '🤡', name: 'clown' },
            { char: '💀', name: 'skull' },
            { char: '👾', name: 'space_invader' },
        ],
    },
    {
        id: 'hands',
        icon: '👋',
        labelId: 'Tangan',
        labelEn: 'Gestures',
        emojis: [
            { char: '👋', name: 'wave' },
            { char: '👌', name: 'ok_hand' },
            { char: '✌️', name: 'v' },
            { char: '🤞', name: 'crossed_fingers' },
            { char: '💪', name: 'muscle' },
            { char: '🤙', name: 'call_me' },
            { char: '👇', name: 'point_down' },
            { char: '👆', name: 'point_up' },
            { char: '👉', name: 'point_right' },
            { char: '👎', name: 'thumbsdown' },
            { char: '🤝', name: 'handshake' },
            { char: '🙌', name: 'raised_hands' },
        ],
    },
    {
        id: 'gaming',
        icon: '🎮',
        labelId: 'Game & Clan',
        labelEn: 'Gaming & Clan',
        emojis: [
            { char: '🎮', name: 'video_game' },
            { char: '🏆', name: 'trophy' },
            { char: '🥇', name: 'first_place' },
            { char: '⚔️', name: 'crossed_swords' },
            { char: '🛡️', name: 'shield' },
            { char: '💣', name: 'bomb' },
            { char: '🎯', name: 'dart' },
            { char: '👑', name: 'crown' },
            { char: '💎', name: 'gem' },
            { char: '⚡', name: 'zap' },
            { char: '🚢', name: 'ship' },
            { char: '⚓', name: 'anchor' },
        ],
    },
    {
        id: 'symbols',
        icon: '🔔',
        labelId: 'Simbol',
        labelEn: 'Symbols',
        emojis: [
            { char: '📢', name: 'loudspeaker' },
            { char: '🔔', name: 'bell' },
            { char: '📌', name: 'pushpin' },
            { char: '⚠️', name: 'warning' },
            { char: '🚫', name: 'no_entry_sign' },
            { char: '✨', name: 'sparkles' },
            { char: '💬', name: 'speech_balloon' },
            { char: '🔒', name: 'lock' },
            { char: '🔓', name: 'unlock' },
            { char: '❓', name: 'question' },
            { char: '❗', name: 'exclamation' },
            { char: '🟢', name: 'green_circle' },
            { char: '🔴', name: 'red_circle' },
            { char: '🟡', name: 'yellow_circle' },
            { char: '🔵', name: 'blue_circle' },
        ],
    },
];

export default function DiscordEmojiPicker({
    customEmojis,
    serverName = 'Server',
    onSelect,
    onClose,
    align = 'right',
}: DiscordEmojiPickerProps) {
    const { tr, locale } = useLanguage();
    const [search, setSearch] = useState('');
    const [activeCat, setActiveCat] = useState<string>(customEmojis.length > 0 ? 'custom' : 'popular');

    const q = search.trim().toLowerCase();

    const filteredCustom = useMemo(() => {
        if (!q) return customEmojis;
        return customEmojis.filter((e) => e.name.toLowerCase().includes(q));
    }, [customEmojis, q]);

    const filteredUnicode = useMemo(() => {
        if (!q) {
            return UNICODE_EMOJI_CATEGORIES.find((c) => c.id === activeCat)?.emojis || [];
        }
        return UNICODE_EMOJI_CATEGORIES.flatMap((c) => c.emojis).filter((e) => e.name.includes(q));
    }, [q, activeCat]);

    return (
        <div
            className={`w-72 sm:w-80 rounded-xl bg-[#2b2d31] border border-[#1e1f22] shadow-2xl overflow-hidden flex flex-col z-50 ${
                align === 'left' ? 'origin-bottom-left' : 'origin-bottom-right'
            }`}
            onClick={(e) => e.stopPropagation()}
        >
            {/* Search Header */}
            <div className="p-2.5 border-b border-[#1e1f22] flex items-center gap-2">
                <input
                    type="text"
                    autoFocus
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={tr('Cari emoji...', 'Find the perfect emoji...')}
                    className="flex-1 px-2.5 py-1.5 rounded-md bg-[#1e1f22] text-xs text-[#dbdee1] placeholder-[#949ba4] focus:outline-none focus:ring-1 focus:ring-[#5865F2]"
                />
                <button
                    type="button"
                    onClick={onClose}
                    className="w-6 h-6 rounded text-[#949ba4] hover:text-white hover:bg-white/10 text-xs flex items-center justify-center"
                >
                    ✕
                </button>
            </div>

            {/* Category Rail */}
            {!q && (
                <div className="px-2 py-1.5 bg-[#232428] border-b border-[#1e1f22] flex items-center gap-1 overflow-x-auto">
                    {customEmojis.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setActiveCat('custom')}
                            title={serverName}
                            className={`px-2 py-1 rounded text-xs font-semibold transition-colors shrink-0 ${
                                activeCat === 'custom'
                                    ? 'bg-[#404249] text-white'
                                    : 'text-[#949ba4] hover:bg-white/5 hover:text-white'
                            }`}
                        >
                            🏰 {customEmojis.length}
                        </button>
                    )}
                    {UNICODE_EMOJI_CATEGORIES.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => setActiveCat(c.id)}
                            title={locale === 'en' ? c.labelEn : c.labelId}
                            className={`px-2 py-1 rounded text-sm transition-colors shrink-0 ${
                                activeCat === c.id
                                    ? 'bg-[#404249] text-white'
                                    : 'opacity-75 hover:opacity-100 hover:bg-white/5'
                            }`}
                        >
                            {c.icon}
                        </button>
                    ))}
                </div>
            )}

            {/* Grid Body */}
            <div className="p-2.5 h-56 overflow-y-auto custom-scrollbar space-y-3">
                {/* Custom Server Emojis section (shown when searching or when activeCat === 'custom') */}
                {(q || activeCat === 'custom') && filteredCustom.length > 0 && (
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#949ba4] mb-1.5">
                            {serverName}
                        </p>
                        <div className="grid grid-cols-7 gap-1">
                            {filteredCustom.map((ce) => (
                                <button
                                    key={ce.id}
                                    type="button"
                                    title={`:${ce.name}:`}
                                    onClick={() => {
                                        onSelect({ custom: ce });
                                        onClose();
                                    }}
                                    className="w-9 h-9 rounded-lg hover:bg-[#404249] flex items-center justify-center transition-colors p-1"
                                >
                                    <img src={ce.url} alt={ce.name} className="w-6 h-6 object-contain" />
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Unicode Emojis */}
                {(q || activeCat !== 'custom') && (
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#949ba4] mb-1.5">
                            {q
                                ? tr('Hasil Pencarian', 'Search Results')
                                : (() => {
                                      const cat = UNICODE_EMOJI_CATEGORIES.find((c) => c.id === activeCat);
                                      return cat ? (locale === 'en' ? cat.labelEn : cat.labelId) : '';
                                  })()}
                        </p>
                        <div className="grid grid-cols-8 gap-1">
                            {filteredUnicode.map((em) => (
                                <button
                                    key={em.char + em.name}
                                    type="button"
                                    title={`:${em.name}:`}
                                    onClick={() => {
                                        onSelect({ unicode: em.char });
                                        onClose();
                                    }}
                                    className="w-8 h-8 rounded-lg hover:bg-[#404249] flex items-center justify-center text-lg transition-colors"
                                >
                                    {em.char}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {q && filteredCustom.length === 0 && filteredUnicode.length === 0 && (
                    <p className="text-center text-xs text-[#949ba4] py-8">
                        {tr('Emoji tidak ditemukan.', 'No emojis match your search.')}
                    </p>
                )}
            </div>
        </div>
    );
}
