import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import CustomSelect, { CustomSelectOption } from '../ui/select/CustomSelect';

export interface HookServerItem {
    id: string;
    name: string;
    icon?: string | null;
    is_default: boolean;
}

export interface HookChannelItem {
    id: string;
    name: string;
    type: number;
}

export interface HookRoleItem {
    id: string;
    name: string;
    color: string;
    managed?: boolean;
}

export interface HookMemberItem {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    isBot?: boolean;
}

export interface HookEmojiItem {
    id: string;
    name: string;
    animated: boolean;
    url: string;
}

interface AutocompleteItem {
    id: string;
    kind: 'everyone' | 'role' | 'member' | 'channel' | 'custom_emoji' | 'unicode_emoji';
    label: string;
    sublabel?: string;
    insertText: string;
    avatar?: string;
    color?: string;
    emojiUrl?: string;
    unicodeChar?: string;
    icon?: string;
}

const QUICK_UNICODE_EMOJIS: Array<{ char: string; name: string }> = [
    { char: '🔥', name: 'fire' },
    { char: '⚔️', name: 'war' },
    { char: '🎉', name: 'party' },
    { char: '👋', name: 'wave' },
    { char: '✅', name: 'check' },
    { char: '❌', name: 'cross' },
    { char: '⚠️', name: 'warn' },
    { char: '🔔', name: 'bell' },
    { char: '📢', name: 'megaphone' },
    { char: '🏆', name: 'trophy' },
    { char: '🚢', name: 'ship' },
    { char: '🚀', name: 'rocket' },
    { char: '⭐', name: 'star' },
    { char: '🛡️', name: 'shield' },
    { char: '⏰', name: 'clock' },
    { char: '🎯', name: 'target' },
    { char: '💎', name: 'gem' },
    { char: '👑', name: 'crown' },
    { char: '❤️', name: 'heart' },
    { char: '👍', name: 'thumbsup' },
    { char: '🎮', name: 'game' },
    { char: '📌', name: 'pin' },
    { char: '💬', name: 'chat' },
    { char: '⚡', name: 'zap' },
];

export interface HookCatalogMeta {
    icon: string;
    label_id: string;
    label_en: string;
    desc_id: string;
    desc_en: string;
    is_custom?: boolean;
    trigger_mode?: 'webhook' | 'schedule' | 'manual';
    custom_event_id?: string;
}

export interface HookFormData {
    name: string;
    discord_guilds_id: string;
    event_type: string;
    action_type: string;
    channel_id: string;
    role_id: string;
    webhook_url: string;
    webhook_secret: string;
    clear_webhook_secret: boolean;
    message_template: string;
    filter_config: {
        keywords: string[];
        match_mode: 'contains' | 'exact' | 'starts_with';
        source_channel_id?: string;
        emoji?: string;
        message_id?: string;
        voice_channel_id?: string;
        trigger_role_id?: string;
        attachment_type?: 'any' | 'image';
    };
    embed_config: {
        title: string;
        color: string;
        footer: string;
        image_url: string;
        thumbnail_mode: 'user_avatar' | 'server_icon' | 'custom' | 'none';
        thumbnail_url: string;
        mention_user: boolean;
    };
    is_enabled: boolean;
}

export interface EditingHookMeta {
    id: string;
    name: string;
    has_webhook_secret: boolean;
    webhook_secret_preview?: string | null;
}

export interface HookGuildResources {
    channels: HookChannelItem[];
    voiceChannels: HookChannelItem[];
    roles: HookRoleItem[];
    members?: HookMemberItem[];
    emojis?: HookEmojiItem[];
    error?: string | null;
}

interface HookFormModalProps {
    open: boolean;
    onClose: () => void;
    editing: EditingHookMeta | null;
    data: HookFormData;
    setData: <K extends keyof HookFormData>(key: K, value: HookFormData[K]) => void;
    errors: Partial<Record<string, string>>;
    processing: boolean;
    onSubmit: (keywords: string[]) => void;
    onApplyPreset: (preset: 'welcome' | 'farewell' | 'autorole' | 'keyword' | 'webhook') => void;
    servers: HookServerItem[];
    activeGuildId?: string | null;
    guildResources?: Record<string, HookGuildResources>;
    channels?: HookChannelItem[];
    voiceChannels?: HookChannelItem[];
    roles?: HookRoleItem[];
    discordError?: string | null;
    onReloadResources?: () => void;
    eventCatalog: Record<string, HookCatalogMeta>;
    actionCatalog: Record<string, HookCatalogMeta>;
    onCreateCustomEvent?: () => void;
}

const COLOR_SWATCHES = [
    { hex: '#435ebe', name: 'Indigo' },
    { hex: '#5865F2', name: 'Blurple' },
    { hex: '#10b981', name: 'Emerald' },
    { hex: '#0ea5e9', name: 'Sky' },
    { hex: '#f59e0b', name: 'Amber' },
    { hex: '#ef4444', name: 'Rose' },
    { hex: '#8b5cf6', name: 'Violet' },
    { hex: '#475569', name: 'Slate' },
];

const BASIC_VARS = [
    { token: '{user}', labelId: 'Mention Member', labelEn: 'Mention User' },
    { token: '{display_name}', labelId: 'Nama Member', labelEn: 'Display Name' },
    { token: '{server}', labelId: 'Nama Server', labelEn: 'Server Name' },
    { token: '{member_count}', labelId: 'Jumlah Member', labelEn: 'Member Count' },
    { token: '{clan}', labelId: 'Nama Clan', labelEn: 'Clan Name' },
];

const EXTRA_VARS = [
    { token: '{username}', labelId: 'Username', labelEn: 'Username' },
    { token: '{channel}', labelId: 'Nama Channel', labelEn: 'Channel Name' },
    { token: '{message}', labelId: 'Isi Pesan', labelEn: 'Message Content' },
    { token: '{emoji}', labelId: 'Emoji', labelEn: 'Emoji' },
    { token: '{role_name}', labelId: 'Nama Role', labelEn: 'Role Name' },
    { token: '{voice_channel}', labelId: 'Voice Channel', labelEn: 'Voice Channel' },
    { token: '{attachment_url}', labelId: 'URL Lampiran', labelEn: 'Attachment URL' },
    { token: '{event_name}', labelId: 'Nama Event', labelEn: 'Event Name' },
    { token: '{ticket_id}', labelId: 'ID Tiket', labelEn: 'Ticket ID' },
    { token: '{player_name}', labelId: 'Nama Player', labelEn: 'Player Name' },
    { token: '{timestamp}', labelId: 'Waktu', labelEn: 'Timestamp' },
];

export default function HookFormModal({
    open,
    onClose,
    editing,
    data,
    setData,
    errors,
    processing,
    onSubmit,
    onApplyPreset,
    servers,
    activeGuildId,
    guildResources,
    channels,
    voiceChannels,
    roles,
    discordError = null,
    onReloadResources,
    eventCatalog,
    actionCatalog,
    onCreateCustomEvent,
}: HookFormModalProps) {
    const { tr, locale } = useLanguage();
    const [step, setStep] = useState<1 | 2 | 3>(1);
    const [keywordDraft, setKeywordDraft] = useState('');
    const [keywords, setKeywords] = useState<string[]>(data.filter_config?.keywords || []);
    const [showManualChannelId, setShowManualChannelId] = useState(false);
    const [showAdvancedEmbed, setShowAdvancedEmbed] = useState(false);
    const [showExtraVars, setShowExtraVars] = useState(false);
    const [showWebhookSecret, setShowWebhookSecret] = useState(false);
    const [cursorPos, setCursorPos] = useState(0);
    const [acIndex, setAcIndex] = useState(0);
    const [emojiPopoverOpen, setEmojiPopoverOpen] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    // Sync local keyword pills whenever modal opens or preset changes
    useEffect(() => {
        if (open) {
            setKeywords(data.filter_config?.keywords || []);
            setKeywordDraft('');
        }
    }, [open, editing?.id, data.event_type, data.action_type]);

    useEffect(() => {
        if (open) {
            setStep(1);
            setShowManualChannelId(false);
            setEmojiPopoverOpen(false);
            setShowAdvancedEmbed(
                Boolean(data.embed_config?.footer || data.embed_config?.image_url || data.embed_config?.thumbnail_mode === 'custom')
            );
            setShowWebhookSecret(Boolean(editing?.has_webhook_secret));
        }
    }, [open, editing?.id]);

    const serverOptions = useMemo<CustomSelectOption<string>[]>(
        () => [
            {
                value: '',
                label: tr('Semua Server Aktif', 'All Active Servers'),
                subtitle: tr('Berlaku otomatis di semua server yang terhubung', 'Runs across all connected servers'),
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

    const isLoadingResources = guildResources === undefined && channels === undefined;

    const allKnownResources = useMemo(() => {
        const serverNameById: Record<string, string> = {};
        servers.forEach((s) => {
            serverNameById[s.id] = s.name;
        });
        const roleMap = new Map<string, HookRoleItem & { guildId: string; serverName: string }>();
        const memberMap = new Map<string, HookMemberItem & { guildId: string; serverName: string }>();
        const channelMap = new Map<string, HookChannelItem & { guildId: string; serverName: string }>();

        if (guildResources) {
            Object.entries(guildResources).forEach(([gid, b]) => {
                const sName = serverNameById[gid] || gid;
                (b?.roles || []).forEach((r) => {
                    if (!roleMap.has(r.id)) roleMap.set(r.id, { ...r, guildId: gid, serverName: sName });
                });
                (b?.members || []).forEach((m) => {
                    if (!memberMap.has(m.id)) memberMap.set(m.id, { ...m, guildId: gid, serverName: sName });
                });
                [...(b?.channels || []), ...(b?.voiceChannels || [])].forEach((c) => {
                    if (!channelMap.has(c.id)) channelMap.set(c.id, { ...c, guildId: gid, serverName: sName });
                });
            });
        }
        (roles || []).forEach((r) => {
            if (!roleMap.has(r.id)) {
                roleMap.set(r.id, {
                    ...r,
                    guildId: activeGuildId || '',
                    serverName: (activeGuildId && serverNameById[activeGuildId]) || '',
                });
            }
        });
        [...(channels || []), ...(voiceChannels || [])].forEach((c) => {
            if (!channelMap.has(c.id)) {
                channelMap.set(c.id, {
                    ...c,
                    guildId: activeGuildId || '',
                    serverName: (activeGuildId && serverNameById[activeGuildId]) || '',
                });
            }
        });

        return { roleMap, memberMap, channelMap, serverNameById };
    }, [guildResources, roles, channels, voiceChannels, servers, activeGuildId]);

    const resolvedResources = useMemo(() => {
        const serverNameById = allKnownResources.serverNameById;
        const inferredGuildId =
            !data.discord_guilds_id && data.channel_id
                ? allKnownResources.channelMap.get(data.channel_id)?.guildId || ''
                : '';
        const guildId = data.discord_guilds_id || inferredGuildId;

        if (guildId) {
            const bundle = guildResources?.[guildId];
            if (bundle) {
                return {
                    effectiveGuildId: guildId,
                    channels: data.discord_guilds_id
                        ? bundle.channels.map((c) => ({ ...c, serverName: serverNameById[guildId] }))
                        : Object.entries(guildResources || {}).flatMap(([gid, b]) =>
                              (b?.channels || []).map((c) => ({ ...c, serverName: serverNameById[gid] || gid }))
                          ),
                    voiceChannels: bundle.voiceChannels.map((c) => ({ ...c, serverName: serverNameById[guildId] })),
                    roles: bundle.roles.filter((r) => !r.managed).map((r) => ({ ...r, serverName: serverNameById[guildId] })),
                    allRoles: bundle.roles.map((r) => ({ ...r, serverName: serverNameById[guildId] })),
                    members: (bundle.members || []).map((m) => ({ ...m, serverName: serverNameById[guildId] })),
                    emojis: bundle.emojis || [],
                    error: bundle.error || null,
                    multiServer: !data.discord_guilds_id && Object.keys(guildResources || {}).length > 1,
                };
            }
            if (guildId === activeGuildId) {
                return {
                    effectiveGuildId: guildId,
                    channels: (channels || []).map((c) => ({ ...c, serverName: serverNameById[guildId] })),
                    voiceChannels: (voiceChannels || []).map((c) => ({ ...c, serverName: serverNameById[guildId] })),
                    roles: (roles || []).filter((r) => !r.managed).map((r) => ({ ...r, serverName: serverNameById[guildId] })),
                    allRoles: (roles || []).map((r) => ({ ...r, serverName: serverNameById[guildId] })),
                    members: [] as Array<HookMemberItem & { serverName?: string }>,
                    emojis: [] as HookEmojiItem[],
                    error: discordError || null,
                    multiServer: false,
                };
            }
            return {
                effectiveGuildId: guildId,
                channels: (channels || []).map((c) => ({ ...c, serverName: activeGuildId ? serverNameById[activeGuildId] : undefined })),
                voiceChannels: (voiceChannels || []).map((c) => ({ ...c, serverName: activeGuildId ? serverNameById[activeGuildId] : undefined })),
                roles: (roles || []).filter((r) => !r.managed).map((r) => ({ ...r, serverName: activeGuildId ? serverNameById[activeGuildId] : undefined })),
                allRoles: (roles || []).map((r) => ({ ...r, serverName: activeGuildId ? serverNameById[activeGuildId] : undefined })),
                members: [] as Array<HookMemberItem & { serverName?: string }>,
                emojis: [] as HookEmojiItem[],
                error: discordError || null,
                multiServer: false,
            };
        }

        // "All Active Servers" (and no channel chosen yet): merge across all guildResources
        if (guildResources && Object.keys(guildResources).length > 0) {
            const guildKeys = Object.keys(guildResources);
            const multiServer = guildKeys.length > 1;
            const mergedChannels: Array<HookChannelItem & { serverName?: string }> = [];
            const mergedVoice: Array<HookChannelItem & { serverName?: string }> = [];
            const mergedRoles: Array<HookRoleItem & { serverName?: string }> = [];
            const mergedAllRoles: Array<HookRoleItem & { serverName?: string }> = [];
            const mergedMembers: Array<HookMemberItem & { serverName?: string }> = [];
            const mergedEmojis: HookEmojiItem[] = [];
            const seenCh = new Set<string>();
            const seenVc = new Set<string>();
            const seenRl = new Set<string>();
            const seenMb = new Set<string>();
            const seenEm = new Set<string>();
            let firstError: string | null = null;

            guildKeys.forEach((gid) => {
                const b = guildResources[gid];
                const sName = serverNameById[gid] || gid;
                if (!firstError && b?.error) firstError = b.error;
                (b?.channels || []).forEach((c) => {
                    if (!seenCh.has(c.id)) {
                        seenCh.add(c.id);
                        mergedChannels.push({ ...c, serverName: sName });
                    }
                });
                (b?.voiceChannels || []).forEach((c) => {
                    if (!seenVc.has(c.id)) {
                        seenVc.add(c.id);
                        mergedVoice.push({ ...c, serverName: sName });
                    }
                });
                (b?.roles || []).forEach((r) => {
                    if (!seenRl.has(r.id)) {
                        seenRl.add(r.id);
                        mergedAllRoles.push({ ...r, serverName: sName });
                        if (!r.managed) {
                            mergedRoles.push({ ...r, serverName: sName });
                        }
                    }
                });
                (b?.members || []).forEach((m) => {
                    if (!seenMb.has(m.id)) {
                        seenMb.add(m.id);
                        mergedMembers.push({ ...m, serverName: sName });
                    }
                });
                (b?.emojis || []).forEach((em) => {
                    if (!seenEm.has(em.id)) {
                        seenEm.add(em.id);
                        mergedEmojis.push(em);
                    }
                });
            });

            return {
                effectiveGuildId: '',
                channels: mergedChannels,
                voiceChannels: mergedVoice,
                roles: mergedRoles,
                allRoles: mergedAllRoles,
                members: mergedMembers,
                emojis: mergedEmojis,
                error: mergedChannels.length === 0 ? firstError || discordError : null,
                multiServer,
            };
        }

        return {
            effectiveGuildId: activeGuildId || '',
            channels: (channels || []).map((c) => ({ ...c, serverName: undefined })),
            voiceChannels: (voiceChannels || []).map((c) => ({ ...c, serverName: undefined })),
            roles: (roles || []).filter((r) => !r.managed).map((r) => ({ ...r, serverName: undefined })),
            allRoles: (roles || []).map((r) => ({ ...r, serverName: undefined })),
            members: [] as Array<HookMemberItem & { serverName?: string }>,
            emojis: [] as HookEmojiItem[],
            error: discordError || null,
            multiServer: false,
        };
    }, [data.discord_guilds_id, data.channel_id, guildResources, activeGuildId, channels, voiceChannels, roles, allKnownResources, discordError]);

    const channelOptions = useMemo<CustomSelectOption<string>[]>(() => {
        const opts: CustomSelectOption<string>[] = resolvedResources.channels.map((c) => ({
            value: c.id,
            label: `#${c.name}`,
            subtitle: resolvedResources.multiServer && c.serverName ? `${c.serverName} • ${c.id}` : c.id,
            icon: c.type === 5 ? '📢' : '💬',
        }));
        if (data.channel_id && !opts.some((o) => o.value === data.channel_id)) {
            opts.unshift({
                value: data.channel_id,
                label: `#${data.channel_id}`,
                subtitle: tr('ID channel tersimpan', 'Saved channel ID'),
                icon: '💬',
            });
        }
        return opts;
    }, [resolvedResources, data.channel_id, locale]);

    const voiceChannelOptions = useMemo<CustomSelectOption<string>[]>(() => {
        const opts: CustomSelectOption<string>[] = resolvedResources.voiceChannels.map((c) => ({
            value: c.id,
            label: `🔊 ${c.name}`,
            subtitle: resolvedResources.multiServer && c.serverName ? `${c.serverName} • ${c.id}` : c.id,
            icon: '🎙️',
        }));
        const savedVcId = data.filter_config?.voice_channel_id;
        if (savedVcId && !opts.some((o) => o.value === savedVcId)) {
            opts.unshift({
                value: savedVcId,
                label: `🔊 ${savedVcId}`,
                subtitle: tr('ID voice tersimpan', 'Saved voice channel ID'),
                icon: '🎙️',
            });
        }
        return opts;
    }, [resolvedResources, data.filter_config?.voice_channel_id, locale]);

    const roleOptions = useMemo<CustomSelectOption<string>[]>(() => {
        const opts: CustomSelectOption<string>[] = resolvedResources.roles.map((r) => ({
            value: r.id,
            label: `@${r.name}`,
            subtitle: resolvedResources.multiServer && r.serverName ? `${r.serverName} • ${r.id}` : r.id,
            color: r.color || '#5865F2',
        }));
        if (data.role_id && !opts.some((o) => o.value === data.role_id)) {
            opts.unshift({
                value: data.role_id,
                label: `@${data.role_id}`,
                subtitle: tr('ID role tersimpan', 'Saved role ID'),
                color: '#5865F2',
            });
        }
        return opts;
    }, [resolvedResources, data.role_id, locale]);

    const effectiveKeywords = useMemo(() => {
        const draftItems = keywordDraft
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        return Array.from(new Set([...keywords, ...draftItems]));
    }, [keywords, keywordDraft]);

    // Detect `@`, `#`, `:` trigger token right before cursor in Message Content
    const triggerMatch = useMemo(() => {
        if (!open || step !== 3) return null;
        const tpl = data.message_template || '';
        const safeCursor = Math.min(cursorPos, tpl.length);
        const before = tpl.slice(0, safeCursor);
        const m = before.match(/(?:^|\s)([@#:])([^\s@#:]*)$/);
        if (!m) return null;
        const symbol = m[1] as '@' | '#' | ':';
        const query = m[2].toLowerCase();
        if (symbol === ':' && query.length < 1) return null;
        const startOffset = before.length - m[2].length - 1;
        return { symbol, query, startOffset, endOffset: safeCursor };
    }, [open, step, data.message_template, cursorPos]);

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

            resolvedResources.allRoles
                .filter((r) => !query || r.name.toLowerCase().includes(query))
                .slice(0, 12)
                .forEach((r) => {
                    list.push({
                        id: `role:${r.id}`,
                        kind: 'role',
                        label: `@${r.name}`,
                        sublabel: resolvedResources.multiServer && r.serverName ? `ROLE • ${r.serverName}` : 'ROLE',
                        insertText: `<@&${r.id}> `,
                        color: r.color || '#5865F2',
                    });
                });

            resolvedResources.members
                .filter(
                    (m) =>
                        !query ||
                        m.displayName.toLowerCase().includes(query) ||
                        m.username.toLowerCase().includes(query)
                )
                .slice(0, 15)
                .forEach((m) => {
                    list.push({
                        id: `member:${m.id}`,
                        kind: 'member',
                        label: m.displayName,
                        sublabel: `@${m.username}${m.isBot ? ' • BOT' : ''}`,
                        insertText: `<@${m.id}> `,
                        avatar: m.avatar,
                    });
                });

            return list;
        }

        if (symbol === '#') {
            const allChannels = [...resolvedResources.channels, ...resolvedResources.voiceChannels];
            return allChannels
                .filter((c) => !query || c.name.toLowerCase().includes(query))
                .slice(0, 20)
                .map((c) => ({
                    id: `ch:${c.id}`,
                    kind: 'channel',
                    label: `#${c.name}`,
                    sublabel: resolvedResources.multiServer && c.serverName ? c.serverName : c.id,
                    insertText: `<#${c.id}> `,
                    icon: c.type === 2 || c.type === 13 ? '🔊' : c.type === 5 ? '📢' : '💬',
                }));
        }

        // ':' emoji autocomplete (custom server emojis + curated unicode)
        const emojiList: AutocompleteItem[] = [];
        resolvedResources.emojis
            .filter((e) => e.name.toLowerCase().includes(query))
            .slice(0, 12)
            .forEach((e) => {
                emojiList.push({
                    id: `emoji:${e.id}`,
                    kind: 'custom_emoji',
                    label: `:${e.name}:`,
                    sublabel: tr('Emoji Server', 'Server Emoji'),
                    insertText: `<${e.animated ? 'a' : ''}:${e.name}:${e.id}> `,
                    emojiUrl: e.url,
                });
            });
        QUICK_UNICODE_EMOJIS.filter((e) => e.name.includes(query))
            .slice(0, 10)
            .forEach((e) => {
                emojiList.push({
                    id: `uni:${e.name}`,
                    kind: 'unicode_emoji',
                    label: `:${e.name}:`,
                    insertText: `${e.char} `,
                    unicodeChar: e.char,
                });
            });
        return emojiList;
    }, [triggerMatch, resolvedResources, locale]);

    useEffect(() => {
        setAcIndex(0);
    }, [triggerMatch?.symbol, triggerMatch?.query]);

    const detectedMentions = useMemo(() => {
        const tpl = data.message_template || '';
        const matches = tpl.match(/<@&\d+>|<@!?\d+>|<#\d+>/g) || [];
        const unique = Array.from(new Set(matches));
        const targetGuild = resolvedResources.effectiveGuildId;

        return unique.map((raw) => {
            if (raw.startsWith('<@&')) {
                const id = raw.slice(3, -1);
                const localRole = resolvedResources.allRoles.find((r) => r.id === id);
                const anyRole = allKnownResources.roleMap.get(id);
                const role = localRole || anyRole;
                const hex = role?.color && role.color.toLowerCase() !== '#000000' && role.color.toUpperCase() !== '#99AAB5'
                    ? role.color
                    : '#c9cdfb';
                const mismatch = Boolean(!localRole && anyRole && targetGuild && anyRole.guildId && anyRole.guildId !== targetGuild);
                return {
                    raw,
                    kind: 'role' as const,
                    id,
                    label: role ? `@${role.name}` : `@role-${id.slice(-4)}`,
                    color: hex,
                    found: Boolean(role),
                    mismatch,
                    actualServer: anyRole?.serverName || '',
                };
            }
            if (raw.startsWith('<#')) {
                const id = raw.slice(2, -1);
                const localCh = [...resolvedResources.channels, ...resolvedResources.voiceChannels].find((c) => c.id === id);
                const anyCh = allKnownResources.channelMap.get(id);
                const ch = localCh || anyCh;
                const mismatch = Boolean(!localCh && anyCh && targetGuild && anyCh.guildId && anyCh.guildId !== targetGuild);
                return {
                    raw,
                    kind: 'channel' as const,
                    id,
                    label: ch ? `#${ch.name}` : `#${id.slice(-4)}`,
                    color: '#c9cdfb',
                    found: Boolean(ch),
                    mismatch,
                    actualServer: anyCh?.serverName || '',
                };
            }
            const id = raw.replace(/^<@!?/, '').slice(0, -1);
            const localMb = resolvedResources.members.find((m) => m.id === id);
            const anyMb = allKnownResources.memberMap.get(id);
            const mb = localMb || anyMb;
            return {
                raw,
                kind: 'user' as const,
                id,
                label: mb ? `@${mb.displayName}` : `@user-${id.slice(-4)}`,
                color: '#c9cdfb',
                found: Boolean(mb),
                mismatch: false,
                actualServer: anyMb?.serverName || '',
            };
        });
    }, [data.message_template, resolvedResources, allKnownResources]);

    const mismatchedMentions = useMemo(
        () => detectedMentions.filter((m) => m.mismatch),
        [detectedMentions]
    );

    // Close popup/autocomplete first on Escape, otherwise close modal
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (autocompleteItems.length > 0) {
                    setCursorPos(0);
                } else if (emojiPopoverOpen) {
                    setEmojiPopoverOpen(false);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose, autocompleteItems.length, emojiPopoverOpen]);

    if (!open) return null;

    const addKeywordsFromText = (raw: string) => {
        const items = raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        if (items.length === 0) return;
        const next = Array.from(new Set([...keywords, ...items]));
        setKeywords(next);
        setData('filter_config', { ...data.filter_config, keywords: next });
        setKeywordDraft('');
    };

    const removeKeyword = (kw: string) => {
        const next = keywords.filter((k) => k !== kw);
        setKeywords(next);
        setData('filter_config', { ...data.filter_config, keywords: next });
    };

    const insertVarAtCursor = (token: string) => {
        const el = textareaRef.current;
        const current = data.message_template || '';
        if (!el) {
            const next = `${current}${current ? ' ' : ''}${token}`;
            setData('message_template', next);
            setCursorPos(next.length);
            return;
        }
        const start = el.selectionStart ?? current.length;
        const end = el.selectionEnd ?? current.length;
        const next = current.slice(0, start) + token + current.slice(end);
        const pos = start + token.length;
        setData('message_template', next);
        setCursorPos(pos);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(pos, pos);
        });
    };

    const applyAutocomplete = (item: AutocompleteItem) => {
        if (!triggerMatch) return;
        const el = textareaRef.current;
        const current = data.message_template || '';
        const next =
            current.slice(0, triggerMatch.startOffset) +
            item.insertText +
            current.slice(triggerMatch.endOffset);
        const pos = triggerMatch.startOffset + item.insertText.length;
        setData('message_template', next);
        setCursorPos(pos);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(pos, pos);
            }
        });
    };

    const triggerQuickPrefix = (prefix: '@' | '#') => {
        setEmojiPopoverOpen(false);
        const el = textareaRef.current;
        const current = data.message_template || '';
        const start = el?.selectionStart ?? current.length;
        const end = el?.selectionEnd ?? current.length;
        const prevChar = start > 0 ? current[start - 1] : '';
        const needsSpace = prevChar !== '' && !/\s/.test(prevChar);
        const chunk = `${needsSpace ? ' ' : ''}${prefix}`;
        const next = current.slice(0, start) + chunk + current.slice(end);
        const pos = start + chunk.length;
        setData('message_template', next);
        setCursorPos(pos);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(pos, pos);
            }
        });
    };

    const selectedServer = servers.find((s) => s.id === data.discord_guilds_id);
    const previewServerName =
        selectedServer?.name ||
        servers.find((s) => s.id === activeGuildId)?.name ||
        servers[0]?.name ||
        'ARIES Server';

    const selectedChannel = resolvedResources.channels.find((c) => c.id === data.channel_id);
    const selectedRole = resolvedResources.roles.find((r) => r.id === data.role_id);

    const eventMeta = eventCatalog[data.event_type];
    const actionMeta = actionCatalog[data.action_type];
    const eventLabel = eventMeta ? (locale === 'en' ? eventMeta.label_en : eventMeta.label_id) : data.event_type;
    const actionLabel = actionMeta ? (locale === 'en' ? actionMeta.label_en : actionMeta.label_id) : data.action_type;

    const renderPreviewText = (tpl: string) =>
        (tpl || '')
            .replace(/\{user\}/g, '@CommanderDemo')
            .replace(/\{display_name\}/g, 'Commander Demo')
            .replace(/\{username\}/g, 'commanderdemo')
            .replace(/\{server\}/g, previewServerName)
            .replace(/\{member_count\}/g, '128')
            .replace(/\{clan\}/g, 'ARIES')
            .replace(/\{channel\}/g, selectedChannel ? `#${selectedChannel.name}` : '#welcome')
            .replace(/\{message\}/g, effectiveKeywords[0] ? `Hi ${effectiveKeywords[0]}!` : 'Hi there!')
            .replace(/\{ticket_id\}/g, 'TKT-204')
            .replace(/\{player_name\}/g, 'CommanderDemo')
            .replace(/\{timestamp\}/g, new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

    const normalizeRolePreviewColor = (hex?: string | null) => {
        if (!hex) return '#c9cdfb';
        const lower = hex.toLowerCase();
        if (lower === '#000000' || lower === '#99aab5') return '#c9cdfb';
        return hex;
    };

    const renderReadablePreviewText = (tpl: string) =>
        renderPreviewText(tpl)
            .replace(/<@&(\d+)>/g, (_, rid) => {
                const role =
                    resolvedResources.allRoles.find((r) => r.id === rid) || allKnownResources.roleMap.get(rid);
                return role ? `@${role.name}` : `@role-${rid.slice(-4)}`;
            })
            .replace(/<@!?(\d+)>/g, (_, uid) => {
                const mb =
                    resolvedResources.members.find((m) => m.id === uid) || allKnownResources.memberMap.get(uid);
                return mb ? `@${mb.displayName}` : `@user-${uid.slice(-4)}`;
            })
            .replace(/<#(\d+)>/g, (_, cid) => {
                const ch =
                    [...resolvedResources.channels, ...resolvedResources.voiceChannels].find((c) => c.id === cid) ||
                    allKnownResources.channelMap.get(cid);
                return ch ? `#${ch.name}` : `#${cid.slice(-4)}`;
            });

    const renderDiscordMarkdown = (text: string, depth = 0): React.ReactNode => {
        const rendered = depth === 0 ? renderPreviewText(text) : text;
        const tokenRe =
            /(<@&\d+>|<@!?\d+>|<#\d+>|<a?:[a-zA-Z0-9_]+:\d+>|@everyone|@here|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\*[^*\n]+\*|@CommanderDemo)/g;
        const parts = rendered.split(tokenRe);
        const allCh = [...resolvedResources.channels, ...resolvedResources.voiceChannels];

        return parts.map((part, idx) => {
            if (!part) return null;
            if (part.startsWith('<@&') && part.endsWith('>')) {
                const rid = part.slice(3, -1);
                const role =
                    resolvedResources.allRoles.find((r) => r.id === rid) || allKnownResources.roleMap.get(rid);
                const color = normalizeRolePreviewColor(role?.color);
                return (
                    <span
                        key={`${depth}-${idx}`}
                        className="px-1 rounded font-medium inline-block"
                        style={{ backgroundColor: `${color}2E`, color }}
                    >
                        @{role ? role.name : `role-${rid.slice(-4)}`}
                    </span>
                );
            }
            if ((part.startsWith('<@!') || part.startsWith('<@')) && part.endsWith('>')) {
                const uid = part.replace(/^<@!?/, '').slice(0, -1);
                const member =
                    resolvedResources.members.find((m) => m.id === uid) || allKnownResources.memberMap.get(uid);
                return (
                    <span key={`${depth}-${idx}`} className="px-1 rounded bg-[#5865F2]/30 text-[#c9cdfb] font-medium">
                        @{member ? member.displayName : `user-${uid.slice(-4)}`}
                    </span>
                );
            }
            if (part.startsWith('<#') && part.endsWith('>')) {
                const cid = part.slice(2, -1);
                const ch = allCh.find((c) => c.id === cid) || allKnownResources.channelMap.get(cid);
                return (
                    <span key={`${depth}-${idx}`} className="px-1 rounded bg-[#5865F2]/25 text-[#c9cdfb] font-medium">
                        #{ch ? ch.name : cid.slice(-4)}
                    </span>
                );
            }
            const customEmojiMatch = part.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
            if (customEmojiMatch) {
                const animated = customEmojiMatch[1] === 'a';
                const name = customEmojiMatch[2];
                const id = customEmojiMatch[3];
                const ext = animated ? 'gif' : 'webp';
                return (
                    <img
                        key={`${depth}-${idx}`}
                        src={`https://cdn.discordapp.com/emojis/${id}.${ext}?size=32`}
                        alt={`:${name}:`}
                        title={`:${name}:`}
                        className="inline-block w-5 h-5 align-text-bottom mx-0.5"
                    />
                );
            }
            if (part === '@everyone' || part === '@here') {
                return (
                    <span key={`${depth}-${idx}`} className="px-1 rounded bg-[#f0b232]/25 text-[#fbd37d] font-semibold">
                        {part}
                    </span>
                );
            }
            if (part.startsWith('**') && part.endsWith('**') && part.length > 4 && depth < 3) {
                return (
                    <strong key={`${depth}-${idx}`} className="font-semibold text-white">
                        {renderDiscordMarkdown(part.slice(2, -2), depth + 1)}
                    </strong>
                );
            }
            if (part.startsWith('__') && part.endsWith('__') && part.length > 4 && depth < 3) {
                return (
                    <span key={`${depth}-${idx}`} className="underline">
                        {renderDiscordMarkdown(part.slice(2, -2), depth + 1)}
                    </span>
                );
            }
            if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4 && depth < 3) {
                return (
                    <span key={`${depth}-${idx}`} className="line-through opacity-80">
                        {renderDiscordMarkdown(part.slice(2, -2), depth + 1)}
                    </span>
                );
            }
            if (part.startsWith('*') && part.endsWith('*') && part.length > 2 && depth < 3) {
                return (
                    <em key={`${depth}-${idx}`} className="italic">
                        {renderDiscordMarkdown(part.slice(1, -1), depth + 1)}
                    </em>
                );
            }
            if (part.startsWith('`') && part.endsWith('`')) {
                return (
                    <code key={`${depth}-${idx}`} className="px-1 py-0.5 rounded bg-[#1e1f22] text-[11px] font-mono text-gray-200">
                        {part.slice(1, -1)}
                    </code>
                );
            }
            if (part === '@CommanderDemo') {
                return (
                    <span key={`${depth}-${idx}`} className="px-1 rounded bg-[#5865F2]/30 text-[#c9cdfb] font-medium">
                        @CommanderDemo
                    </span>
                );
            }
            return <React.Fragment key={`${depth}-${idx}`}>{part}</React.Fragment>;
        });
    };

    const handleFormSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(effectiveKeywords);
    };

    const step1Ready = Boolean(data.name.trim()) && (data.event_type !== 'message_keyword' || effectiveKeywords.length > 0);
    const step2Ready =
        data.action_type === 'send_dm' ||
        (data.action_type === 'assign_role' && Boolean(data.role_id)) ||
        (data.action_type === 'http_webhook' && Boolean(data.webhook_url.trim())) ||
        ((data.action_type === 'send_embed' || data.action_type === 'send_message') &&
            (Boolean(data.channel_id) || data.event_type === 'message_keyword'));

    const allErrorMessages = Object.values(errors).filter(Boolean) as string[];

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
            onClick={onClose}
        >
            <div
                className="w-full max-w-5xl rounded-2xl bg-white dark:bg-[#0f172a] border border-gray-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* ─── TOP HEADER ─── */}
                <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-800 bg-gradient-to-r from-[#435ebe]/8 via-transparent to-indigo-500/5 flex items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#435ebe] text-white flex items-center justify-center text-lg shadow-sm shrink-0">
                            {editing ? '✏️' : '⚡'}
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white truncate">
                                {editing
                                    ? `${tr('Edit Event Hook', 'Edit Event Hook')}: ${editing.name}`
                                    : tr('Buat Otomatisasi Discord Baru', 'Create Discord Automation Hook')}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                                {tr(
                                    'Atur dalam 3 langkah mudah — pilih pemicu, pilih aksi, lalu lihat preview langsung di sebelah kanan.',
                                    'Set up in 3 simple steps — pick a trigger, choose an action, and preview live on the right.'
                                )}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                        aria-label="Close"
                    >
                        ✕
                    </button>
                </div>

                {/* ─── QUICK PRESETS BAR (Create Mode Only) ─── */}
                {!editing && (
                    <div className="px-5 py-2.5 bg-gray-50/80 dark:bg-slate-900/70 border-b border-gray-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
                        <span className="text-[11px] font-semibold text-gray-400 dark:text-slate-400 whitespace-nowrap">
                            ✨ {tr('Template Cepat:', 'Quick Templates:')}
                        </span>
                        {[
                            { id: 'welcome', icon: '👋', label: tr('Welcome Member', 'Welcome Member') },
                            { id: 'keyword', icon: '💬', label: tr('Auto-Reply Chat', 'Keyword Auto-Reply') },
                            { id: 'autorole', icon: '🏷️', label: tr('Auto-Role', 'Auto-Role') },
                            { id: 'farewell', icon: '🚪', label: tr('Member Keluar', 'Farewell Log') },
                            { id: 'webhook', icon: '🔗', label: tr('HTTP Webhook', 'HTTP Webhook') },
                        ].map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => onApplyPreset(p.id as any)}
                                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-[#435ebe] hover:text-[#435ebe] dark:hover:border-[#435ebe] text-[11px] font-semibold text-gray-700 dark:text-slate-200 whitespace-nowrap transition-all flex items-center gap-1 shadow-2xs"
                            >
                                <span>{p.icon}</span>
                                <span>{p.label}</span>
                            </button>
                        ))}
                    </div>
                )}

                {/* ─── STEPPER NAVIGATION ─── */}
                <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-white dark:bg-[#0f172a] shrink-0">
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            {
                                num: 1 as const,
                                title: tr('1. Pemicu (Kapan)', '1. Trigger (When)'),
                                sub: eventLabel,
                                ready: step1Ready,
                            },
                            {
                                num: 2 as const,
                                title: tr('2. Aksi & Target', '2. Action & Target'),
                                sub: actionLabel,
                                ready: step2Ready,
                            },
                            {
                                num: 3 as const,
                                title: tr('3. Pesan & Tampilan', '3. Message & Style'),
                                sub:
                                    data.action_type === 'assign_role'
                                        ? tr('Siap diaktifkan', 'Ready to enable')
                                        : data.action_type === 'send_embed'
                                        ? tr('Embed & warna', 'Embed & color')
                                        : tr('Template teks', 'Text template'),
                                ready: true,
                            },
                        ].map((s) => {
                            const active = step === s.num;
                            return (
                                <button
                                    key={s.num}
                                    type="button"
                                    onClick={() => setStep(s.num)}
                                    className={`text-left px-3 py-2 rounded-xl border transition-all flex items-center gap-2.5 ${
                                        active
                                            ? 'bg-[#435ebe]/8 dark:bg-[#435ebe]/20 border-[#435ebe] shadow-2xs'
                                            : 'bg-gray-50/60 dark:bg-slate-900/50 border-gray-200/70 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700'
                                    }`}
                                >
                                    <span
                                        className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                                            active
                                                ? 'bg-[#435ebe] text-white'
                                                : s.ready
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-gray-200 dark:bg-slate-800 text-gray-500'
                                        }`}
                                    >
                                        {!active && s.ready && s.num < step ? '✓' : s.num}
                                    </span>
                                    <div className="min-w-0">
                                        <p
                                            className={`text-xs font-bold truncate ${
                                                active ? 'text-[#435ebe] dark:text-indigo-300' : 'text-gray-800 dark:text-slate-200'
                                            }`}
                                        >
                                            {s.title}
                                        </p>
                                        <p className="text-[11px] text-gray-500 dark:text-slate-400 truncate hidden sm:block">{s.sub}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ─── MAIN 2-COLUMN BODY ─── */}
                <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-gray-100 dark:divide-slate-800">
                        {/* LEFT COLUMN: FORM CONTROLS */}
                        <div className="lg:col-span-7 p-5 space-y-5">
                            {allErrorMessages.length > 0 && (
                                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300 space-y-1">
                                    <p className="font-bold">⚠️ {tr('Mohon periksa kembali isian berikut:', 'Please check the following fields:')}</p>
                                    <ul className="list-disc list-inside space-y-0.5">
                                        {allErrorMessages.map((msg, i) => (
                                            <li key={i}>{msg}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* ══════ STEP 1: TRIGGER & SERVER ══════ */}
                            {step === 1 && (
                                <div className="space-y-5">
                                    {/* Name + Server */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                                {tr('Nama Otomatisasi *', 'Hook Name *')}
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={data.name}
                                                onChange={(e) => setData('name', e.target.value)}
                                                placeholder={tr('Contoh: Sambutan Member Baru', 'e.g. Welcome New Member')}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]/30 focus:border-[#435ebe]"
                                            />
                                        </div>
                                        <div>
                                            <CustomSelect
                                                label={tr('Berlaku di Server', 'Target Discord Server')}
                                                options={serverOptions}
                                                value={data.discord_guilds_id}
                                                onChange={(val: string) => setData('discord_guilds_id', val)}
                                                size="md"
                                            />
                                        </div>
                                    </div>

                                    {/* Visual Event Trigger Cards */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <label className="text-xs font-bold text-gray-700 dark:text-slate-200">
                                                🎯 {tr('Pilih Kejadian Pemicu (Trigger) *', 'Choose Trigger Event *')}
                                            </label>
                                            <span className="text-[11px] text-gray-400">
                                                {tr('Klik salah satu kartu', 'Click one card')}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {Object.entries(eventCatalog).map(([key, meta]) => {
                                                const selected = data.event_type === key;
                                                return (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        onClick={() => setData('event_type', key)}
                                                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                                                            selected
                                                                ? 'bg-[#435ebe]/10 dark:bg-[#435ebe]/20 border-[#435ebe] ring-1 ring-[#435ebe]'
                                                                : 'bg-white dark:bg-slate-900/60 border-gray-200 dark:border-slate-800 hover:border-[#435ebe]/50'
                                                        }`}
                                                    >
                                                        <span className="text-lg leading-none mt-0.5 shrink-0">{meta.icon}</span>
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center justify-between gap-1">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                                                        {locale === 'en' ? meta.label_en : meta.label_id}
                                                                    </p>
                                                                    {meta.is_custom && (
                                                                        <span className="px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-[9px] font-bold uppercase shrink-0">
                                                                            {meta.trigger_mode === 'schedule' ? '⏰ CRON' : 'CUSTOM'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {selected && (
                                                                    <span className="text-[10px] font-bold text-[#435ebe] dark:text-indigo-300 shrink-0">
                                                                        ✓
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-[11px] text-gray-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                                                                {locale === 'en' ? meta.desc_en : meta.desc_id}
                                                            </p>
                                                        </div>
                                                    </button>
                                                );
                                            })}

                                            {/* + Create Own Custom Event Card */}
                                            {onCreateCustomEvent && (
                                                <button
                                                    type="button"
                                                    onClick={onCreateCustomEvent}
                                                    className="p-3 rounded-xl border-2 border-dashed border-[#435ebe]/40 hover:border-[#435ebe] bg-[#435ebe]/5 hover:bg-[#435ebe]/10 text-left transition-all flex items-center gap-2.5"
                                                >
                                                    <span className="w-8 h-8 rounded-lg bg-[#435ebe]/15 text-[#435ebe] dark:text-indigo-300 flex items-center justify-center text-base font-bold shrink-0">
                                                        +
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-[#435ebe] dark:text-indigo-300">
                                                            {tr('Buat Event Sendiri', 'Create Custom Event')}
                                                        </p>
                                                        <p className="text-[11px] text-gray-500 dark:text-slate-400 leading-snug">
                                                            {tr('Webhook URL, Jadwal Cron, atau Manual', 'Webhook URL, Schedule, or Manual')}
                                                        </p>
                                                    </div>
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Interactive Keyword Pill Builder */}
                                    {data.event_type === 'message_keyword' && (
                                        <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 space-y-3">
                                            <div>
                                                <label className="block text-xs font-bold text-sky-900 dark:text-sky-200 mb-1">
                                                    🔑 {tr('Kata Kunci Pemicu *', 'Trigger Keywords *')}
                                                </label>
                                                <p className="text-[11px] text-sky-700/80 dark:text-sky-300/80 mb-2">
                                                    {tr(
                                                        'Ketik kata lalu tekan Enter atau koma (,). Tidak sensitif huruf besar/kecil.',
                                                        'Type a word and press Enter or comma (,). Case-insensitive.'
                                                    )}
                                                </p>

                                                {/* Tag Container */}
                                                <div className="min-h-[44px] p-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-1.5 focus-within:ring-2 focus-within:ring-sky-400/40">
                                                    {keywords.map((kw) => (
                                                        <span
                                                            key={kw}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 text-xs font-semibold"
                                                        >
                                                            {kw}
                                                            <button
                                                                type="button"
                                                                onClick={() => removeKeyword(kw)}
                                                                className="text-sky-500 hover:text-red-500 font-bold leading-none ml-0.5"
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))}
                                                    <input
                                                        type="text"
                                                        value={keywordDraft}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (val.includes(',')) {
                                                                addKeywordsFromText(val);
                                                            } else {
                                                                setKeywordDraft(val);
                                                            }
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault();
                                                                addKeywordsFromText(keywordDraft);
                                                            } else if (e.key === 'Backspace' && keywordDraft === '' && keywords.length > 0) {
                                                                removeKeyword(keywords[keywords.length - 1]);
                                                            }
                                                        }}
                                                        onBlur={() => {
                                                            if (keywordDraft.trim()) addKeywordsFromText(keywordDraft);
                                                        }}
                                                        placeholder={
                                                            keywords.length === 0
                                                                ? tr('Contoh: halo, help, daftar...', 'e.g. hi, help, join...')
                                                                : tr('Tambah kata lain...', 'Add another word...')
                                                        }
                                                        className="flex-1 min-w-[120px] bg-transparent border-0 text-xs text-gray-900 dark:text-white focus:outline-none px-1 py-1"
                                                    />
                                                </div>
                                            </div>

                                            {/* Match Mode Segmented Control */}
                                            <div>
                                                <label className="block text-[11px] font-bold text-sky-900 dark:text-sky-200 mb-1.5">
                                                    {tr('Cara Pencocokan Kata', 'Match Mode')}
                                                </label>
                                                <div className="grid grid-cols-3 gap-1.5">
                                                    {[
                                                        {
                                                            id: 'contains',
                                                            label: tr('Mengandung', 'Contains'),
                                                            hint: tr('"hi butuh help" → ✅', '"hi need help" → ✅'),
                                                        },
                                                        {
                                                            id: 'starts_with',
                                                            label: tr('Diawali', 'Starts With'),
                                                            hint: tr('"hi semua" → ✅', '"hi everyone" → ✅'),
                                                        },
                                                        {
                                                            id: 'exact',
                                                            label: tr('Sama Persis', 'Exact'),
                                                            hint: tr('"hi" saja → ✅', '"hi" only → ✅'),
                                                        },
                                                    ].map((m) => {
                                                        const active = data.filter_config.match_mode === m.id;
                                                        return (
                                                            <button
                                                                key={m.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    setData('filter_config', {
                                                                        ...data.filter_config,
                                                                        match_mode: m.id as any,
                                                                    })
                                                                }
                                                                className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                                                                    active
                                                                        ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                                                        : 'bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800/60 text-gray-700 dark:text-slate-300 hover:border-sky-400'
                                                                }`}
                                                            >
                                                                <p className="text-[11px] font-bold">{m.label}</p>
                                                                <p className={`text-[10px] ${active ? 'text-sky-100' : 'text-gray-400'}`}>
                                                                    {m.hint}
                                                                </p>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* Optional Channel Restriction for message_keyword */}
                                            <div>
                                                <CustomSelect
                                                    label={tr('Batasi di Channel Tertentu (Opsional)', 'Restrict to Specific Channel (Optional)')}
                                                    options={channelOptions}
                                                    value={data.filter_config.source_channel_id || ''}
                                                    onChange={(val: string) =>
                                                        setData('filter_config', {
                                                            ...data.filter_config,
                                                            source_channel_id: val,
                                                        })
                                                    }
                                                    placeholder={tr('Semua channel teks', 'Any text channel')}
                                                    searchable
                                                    clearable
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Reaction Filter (for message_reaction_add) */}
                                    {data.event_type === 'message_reaction_add' && (
                                        <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-800/50 space-y-3">
                                            <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                                                ❤️ {tr('Kondisi Filter Reaction (Opsional)', 'Reaction Filter Conditions (Optional)')}
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-rose-900 dark:text-rose-200 mb-1">
                                                        {tr('Emoji Pemicu (kosong = emoji apapun)', 'Trigger Emoji (empty = any emoji)')}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={data.filter_config.emoji || ''}
                                                        onChange={(e) =>
                                                            setData('filter_config', { ...data.filter_config, emoji: e.target.value })
                                                        }
                                                        placeholder="✅"
                                                        className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                    />
                                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                                        {['✅', '❤️', '🔥', '⭐', '🎮', '👍'].map((em) => (
                                                            <button
                                                                key={em}
                                                                type="button"
                                                                onClick={() =>
                                                                    setData('filter_config', { ...data.filter_config, emoji: em })
                                                                }
                                                                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-xs hover:scale-110 transition-transform"
                                                            >
                                                                {em}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-rose-900 dark:text-rose-200 mb-1">
                                                        {tr('Message ID Tertentu (Opsional)', 'Specific Message ID (Optional)')}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={data.filter_config.message_id || ''}
                                                        onChange={(e) =>
                                                            setData('filter_config', { ...data.filter_config, message_id: e.target.value })
                                                        }
                                                        placeholder="1234567890123456789"
                                                        className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs font-mono text-gray-900 dark:text-white"
                                                    />
                                                    <p className="text-[10px] text-rose-700/80 dark:text-rose-300/80 mt-1">
                                                        {tr('Cocok untuk Reaction Role pada pesan Rules tertentu.', 'Ideal for Reaction Roles on a specific Rules message.')}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Voice Channel Filter (for voice_join / voice_leave) */}
                                    {(data.event_type === 'voice_join' || data.event_type === 'voice_leave') && (
                                        <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-800/50 space-y-2">
                                            <CustomSelect
                                                label={`🎙️ ${tr('Filter Voice Channel Tertentu (Opsional)', 'Filter Specific Voice Channel (Optional)')}`}
                                                options={voiceChannelOptions}
                                                value={data.filter_config.voice_channel_id || ''}
                                                onChange={(val: string) =>
                                                    setData('filter_config', { ...data.filter_config, voice_channel_id: val })
                                                }
                                                placeholder={tr('Semua Voice Channel', 'Any Voice Channel')}
                                                searchable
                                                clearable
                                            />
                                        </div>
                                    )}

                                    {/* Role Trigger Filter (for member_role_add / member_role_remove) */}
                                    {(data.event_type === 'member_role_add' || data.event_type === 'member_role_remove') && (
                                        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 space-y-2">
                                            <CustomSelect
                                                label={`🎖️ ${tr('Filter Role Tertentu (Opsional)', 'Filter Specific Role (Optional)')}`}
                                                options={roleOptions}
                                                value={data.filter_config.trigger_role_id || ''}
                                                onChange={(val: string) =>
                                                    setData('filter_config', { ...data.filter_config, trigger_role_id: val })
                                                }
                                                placeholder={tr('Role Discord apapun', 'Any Discord role')}
                                                searchable
                                                clearable
                                            />
                                        </div>
                                    )}

                                    {/* Attachment Filter (for message_attachment) */}
                                    {data.event_type === 'message_attachment' && (
                                        <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <CustomSelect
                                                label={`📎 ${tr('Filter Channel (Opsional)', 'Filter Channel (Optional)')}`}
                                                options={channelOptions}
                                                value={data.filter_config.source_channel_id || ''}
                                                onChange={(val: string) =>
                                                    setData('filter_config', { ...data.filter_config, source_channel_id: val })
                                                }
                                                placeholder={tr('Semua channel teks', 'Any text channel')}
                                                searchable
                                                clearable
                                            />
                                            <div>
                                                <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1.5">
                                                    {tr('Tipe Lampiran', 'Attachment Type')}
                                                </label>
                                                <select
                                                    value={data.filter_config.attachment_type || 'any'}
                                                    onChange={(e) =>
                                                        setData('filter_config', {
                                                            ...data.filter_config,
                                                            attachment_type: e.target.value as 'any' | 'image',
                                                        })
                                                    }
                                                    className="w-full px-3 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                >
                                                    <option value="any">{tr('Semua file & gambar', 'All files & images')}</option>
                                                    <option value="image">{tr('Hanya gambar (PNG/JPG/WEBP)', 'Images only (PNG/JPG/WEBP)')}</option>
                                                </select>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ══════ STEP 2: ACTION & TARGET ══════ */}
                            {step === 2 && (
                                <div className="space-y-5">
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <label className="text-xs font-bold text-gray-700 dark:text-slate-200">
                                                ⚡ {tr('Pilih Aksi yang Dijalankan Bot *', 'Choose Bot Action *')}
                                            </label>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {Object.entries(actionCatalog).map(([key, meta]) => {
                                                const selected = data.action_type === key;
                                                return (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        onClick={() => setData('action_type', key)}
                                                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                                                            selected
                                                                ? 'bg-[#435ebe]/10 dark:bg-[#435ebe]/20 border-[#435ebe] ring-1 ring-[#435ebe]'
                                                                : 'bg-white dark:bg-slate-900/60 border-gray-200 dark:border-slate-800 hover:border-[#435ebe]/50'
                                                        }`}
                                                    >
                                                        <span className="text-lg leading-none mt-0.5 shrink-0">{meta.icon}</span>
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center justify-between gap-1">
                                                                <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                                                    {locale === 'en' ? meta.label_en : meta.label_id}
                                                                </p>
                                                                {selected && (
                                                                    <span className="text-[10px] font-bold text-[#435ebe] dark:text-indigo-300 shrink-0">
                                                                        ✓
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-[11px] text-gray-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                                                                {locale === 'en' ? meta.desc_en : meta.desc_id}
                                                            </p>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Target Channel (for send_embed / send_message) */}
                                    {(data.action_type === 'send_embed' || data.action_type === 'send_message') && (
                                        <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-900/70 border border-gray-200/80 dark:border-slate-800 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-bold text-gray-800 dark:text-slate-200">
                                                    📢 {tr('Channel Tujuan di Discord', 'Target Discord Channel')}
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowManualChannelId((v) => !v)}
                                                    className="text-[11px] font-semibold text-[#435ebe] hover:underline"
                                                >
                                                    {showManualChannelId
                                                        ? tr('Pilih dari daftar channel', 'Pick from channel list')
                                                        : tr('Isi ID manual?', 'Enter ID manually?')}
                                                </button>
                                            </div>

                                            {!showManualChannelId ? (
                                                <div className="space-y-2">
                                                    <CustomSelect
                                                        options={channelOptions}
                                                        value={data.channel_id}
                                                        onChange={(val: string) => setData('channel_id', val)}
                                                        placeholder={
                                                            isLoadingResources
                                                                ? tr('⏳ Memuat channel dari Discord...', '⏳ Loading channels from Discord...')
                                                                : data.event_type === 'message_keyword'
                                                                ? tr('Kosongkan = balas di channel asal chat member', 'Leave empty = reply in the same channel')
                                                                : tr('Pilih channel teks...', 'Select a text channel...')
                                                        }
                                                        searchable
                                                        clearable
                                                    />
                                                    {isLoadingResources && (
                                                        <p className="text-[11px] text-indigo-600 dark:text-indigo-300 animate-pulse">
                                                            ⏳ {tr('Sedang mengambil daftar channel server Discord...', 'Fetching Discord server channels...')}
                                                        </p>
                                                    )}
                                                    {!isLoadingResources && resolvedResources.channels.length === 0 && (
                                                        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 space-y-2">
                                                            <p>
                                                                ⚠️{' '}
                                                                {resolvedResources.error ||
                                                                    tr(
                                                                        'Daftar channel belum tersedia untuk server ini. Pastikan bot sudah berada di server & punya izin View Channels.',
                                                                        'No channels loaded for this server yet. Ensure the bot is in this server with View Channels permission.'
                                                                    )}
                                                            </p>
                                                            <div className="flex flex-wrap gap-2">
                                                                {onReloadResources && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={onReloadResources}
                                                                        className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                                                                    >
                                                                        🔄 {tr('Muat Ulang Channel', 'Reload Channels')}
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setShowManualChannelId(true)}
                                                                    className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-700 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40"
                                                                >
                                                                    ✏️ {tr('Isi ID Manual', 'Enter ID Manually')}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <input
                                                    type="text"
                                                    value={data.channel_id}
                                                    onChange={(e) => setData('channel_id', e.target.value)}
                                                    placeholder="123456789012345678"
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-gray-900 dark:text-white"
                                                />
                                            )}

                                            <p className="text-[11px] text-gray-500 dark:text-slate-400">
                                                {data.event_type === 'message_keyword'
                                                    ? tr(
                                                          '💡 Tips: Jika dikosongkan, bot akan membalas langsung di channel tempat member mengirim pesan.',
                                                          '💡 Tip: Leave empty to reply directly in whichever channel the member typed.'
                                                      )
                                                    : tr(
                                                          '💡 Pastikan bot memiliki izin "Send Messages" & "Embed Links" di channel ini.',
                                                          '💡 Make sure the bot has "Send Messages" & "Embed Links" permission in this channel.'
                                                      )}
                                            </p>
                                        </div>
                                    )}

                                    {/* Target Role (for assign_role) */}
                                    {data.action_type === 'assign_role' && (
                                        <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 space-y-2.5">
                                            <CustomSelect
                                                label={`🏷️ ${tr('Role Discord yang Diberikan Otomatis *', 'Discord Role to Auto-Assign *')}`}
                                                options={roleOptions}
                                                value={data.role_id}
                                                onChange={(val: string) => setData('role_id', val)}
                                                placeholder={tr('Pilih role Discord...', 'Select a Discord role...')}
                                                searchable
                                            />
                                            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                                                💡{' '}
                                                {tr(
                                                    'Di pengaturan Server Discord → Roles, pastikan posisi role Bot berada di atas role yang dipilih.',
                                                    'In Discord Server Settings → Roles, ensure the Bot role is positioned above this role.'
                                                )}
                                            </p>
                                        </div>
                                    )}

                                    {/* Direct Message Info (for send_dm) */}
                                    {data.action_type === 'send_dm' && (
                                        <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/50 flex items-start gap-3">
                                            <span className="text-xl">📩</span>
                                            <div className="text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
                                                <p className="font-bold">
                                                    {tr('Kirim Pesan Pribadi (Direct Message)', 'Send Direct Message (DM)')}
                                                </p>
                                                <p className="text-indigo-700/85 dark:text-indigo-300/85">
                                                    {tr(
                                                        'Tidak perlu memilih channel. Bot akan mengirim DM langsung ke member yang memicu event (selama pengaturan DM member terbuka).',
                                                        'No channel needed. The bot will DM the triggering member directly (if their DMs are open).'
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Outgoing HTTP Webhook */}
                                    {data.action_type === 'http_webhook' && (
                                        <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-3">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-800 dark:text-slate-200 mb-1.5">
                                                    🔗 {tr('URL Tujuan Webhook (POST JSON) *', 'Webhook Endpoint URL (POST JSON) *')}
                                                </label>
                                                <input
                                                    type="url"
                                                    required
                                                    value={data.webhook_url}
                                                    onChange={(e) => setData('webhook_url', e.target.value)}
                                                    placeholder="https://n8n.domain.com/webhook/... atau https://discord.com/api/webhooks/..."
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 text-xs font-mono text-gray-900 dark:text-white"
                                                />
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => setShowWebhookSecret((v) => !v)}
                                                className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline flex items-center gap-1"
                                            >
                                                <span>{showWebhookSecret ? '▾' : '▸'}</span>
                                                <span>
                                                    🔐 {tr('Keamanan HMAC-SHA256 Secret (Opsional)', 'HMAC-SHA256 Signing Secret (Optional)')}
                                                </span>
                                            </button>

                                            {showWebhookSecret && (
                                                <div>
                                                    <input
                                                        type="password"
                                                        value={data.webhook_secret}
                                                        onChange={(e) => setData('webhook_secret', e.target.value)}
                                                        placeholder={
                                                            editing?.has_webhook_secret
                                                                ? tr('Kosongkan jika tidak ingin mengganti secret', 'Leave blank to keep existing secret')
                                                                : 'whsec_...'
                                                        }
                                                        className="w-full px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                    />
                                                    <p className="text-[10px] text-amber-800/80 dark:text-amber-300/80 mt-1">
                                                        {tr(
                                                            'Signature dikirim melalui header X-ARIES-Signature.',
                                                            'Signature is sent in the X-ARIES-Signature header.'
                                                        )}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ══════ STEP 3: MESSAGE & STYLING ══════ */}
                            {step === 3 && (
                                <div className="space-y-5">
                                    {data.action_type === 'assign_role' ? (
                                        <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 text-center space-y-2">
                                            <div className="text-3xl">🎉</div>
                                            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                                                {tr('Tidak perlu setting pesan untuk Auto-Role!', 'No message needed for Auto-Role!')}
                                            </p>
                                            <p className="text-xs text-emerald-700 dark:text-emerald-300 max-w-md mx-auto">
                                                {tr(
                                                    'Otomatisasi ini langsung memberikan role secara diam-diam saat event terjadi. Kamu bisa langsung klik Simpan.',
                                                    'This automation silently assigns the selected role when the event fires. You are ready to save!'
                                                )}
                                            </p>
                                        </div>
                                    ) : (
                                        <>
                                            {/* Embed Title & Color Swatches */}
                                            {data.action_type === 'send_embed' && (
                                                <div className="space-y-4">
                                                    <div>
                                                        <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                                            ✨ {tr('Judul Kartu Embed', 'Embed Card Title')}
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={data.embed_config.title}
                                                            onChange={(e) =>
                                                                setData('embed_config', { ...data.embed_config, title: e.target.value })
                                                            }
                                                            placeholder={tr('Contoh: 👋 Selamat Datang, {display_name}!', 'e.g. 👋 Welcome, {display_name}!')}
                                                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]/30 focus:border-[#435ebe]"
                                                        />
                                                        {/<@&?\d+>|<@!\d+>/.test(data.embed_config.title || '') && (
                                                            <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-300 mt-1">
                                                                ⚠️ {tr('Discord tidak merender mention (@role/@user) di Judul Embed — pindahkan ke Isi Pesan.', 'Discord does not render @role/@user mentions inside Embed Titles — move them to Message Content.')}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Color Swatches + Mention Toggle */}
                                                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900/70 border border-gray-200/80 dark:border-slate-800">
                                                        <div>
                                                            <p className="text-[11px] font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                                                🎨 {tr('Warna Garis Embed', 'Embed Accent Color')}
                                                            </p>
                                                            <div className="flex items-center gap-1.5">
                                                                {COLOR_SWATCHES.map((sw) => {
                                                                    const active =
                                                                        (data.embed_config.color || '').toLowerCase() === sw.hex.toLowerCase();
                                                                    return (
                                                                        <button
                                                                            key={sw.hex}
                                                                            type="button"
                                                                            title={sw.name}
                                                                            onClick={() =>
                                                                                setData('embed_config', { ...data.embed_config, color: sw.hex })
                                                                            }
                                                                            className={`w-6 h-6 rounded-full transition-transform ${
                                                                                active
                                                                                    ? 'scale-115 ring-2 ring-offset-2 ring-[#435ebe] dark:ring-offset-slate-900'
                                                                                    : 'hover:scale-110'
                                                                            }`}
                                                                            style={{ backgroundColor: sw.hex }}
                                                                        />
                                                                    );
                                                                })}
                                                                <label
                                                                    title={tr('Warna kustom', 'Custom color')}
                                                                    className="w-6 h-6 rounded-full border border-dashed border-gray-400 dark:border-slate-600 flex items-center justify-center text-[10px] cursor-pointer overflow-hidden relative"
                                                                >
                                                                    <span>+</span>
                                                                    <input
                                                                        type="color"
                                                                        value={data.embed_config.color || '#435ebe'}
                                                                        onChange={(e) =>
                                                                            setData('embed_config', {
                                                                                ...data.embed_config,
                                                                                color: e.target.value,
                                                                            })
                                                                        }
                                                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                                                    />
                                                                </label>
                                                            </div>
                                                        </div>

                                                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                                            <span className="text-xs font-semibold text-gray-700 dark:text-slate-200">
                                                                🔔 {tr('Tag {user} di atas embed', 'Ping {user} above embed')}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                role="switch"
                                                                aria-checked={data.embed_config.mention_user}
                                                                onClick={() =>
                                                                    setData('embed_config', {
                                                                        ...data.embed_config,
                                                                        mention_user: !data.embed_config.mention_user,
                                                                    })
                                                                }
                                                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                                                                    data.embed_config.mention_user
                                                                        ? 'bg-[#435ebe]'
                                                                        : 'bg-gray-300 dark:bg-slate-700'
                                                                }`}
                                                            >
                                                                <span
                                                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                                                                        data.embed_config.mention_user ? 'translate-x-4.5' : 'translate-x-0.5'
                                                                    }`}
                                                                />
                                                            </button>
                                                        </label>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Message Template + Friendly Variable Chips */}
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <label className="text-xs font-bold text-gray-700 dark:text-slate-200">
                                                        💬{' '}
                                                        {data.action_type === 'http_webhook'
                                                            ? tr('Pesan Ringkasan Payload', 'Payload Summary Message')
                                                            : tr('Isi Pesan', 'Message Content')}
                                                    </label>
                                                    <span className="text-[11px] text-gray-400">
                                                        {tr('Ketik @ # : atau **tebal** `kode`', 'Type @ # : or **bold** `code`')}
                                                    </span>
                                                </div>

                                                {/* Quick Mention & Emoji Toolbar */}
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => triggerQuickPrefix('@')}
                                                        className="px-2 py-1 rounded-lg bg-[#5865F2]/10 hover:bg-[#5865F2] text-[#5865F2] hover:text-white dark:bg-[#5865F2]/20 dark:text-[#c9cdfb] text-[11px] font-semibold transition-colors"
                                                    >
                                                        @ {tr('Member / Role', 'Member / Role')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => insertVarAtCursor('@everyone ')}
                                                        className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500 text-amber-700 hover:text-white dark:text-amber-300 text-[11px] font-semibold transition-colors"
                                                    >
                                                        @everyone
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => insertVarAtCursor('@here ')}
                                                        className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500 text-amber-700 hover:text-white dark:text-amber-300 text-[11px] font-semibold transition-colors"
                                                    >
                                                        @here
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => triggerQuickPrefix('#')}
                                                        className="px-2 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-600 text-sky-700 hover:text-white dark:text-sky-300 text-[11px] font-semibold transition-colors"
                                                    >
                                                        # Channel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEmojiPopoverOpen((v) => !v)}
                                                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                                            emojiPopoverOpen
                                                                ? 'bg-emerald-600 text-white'
                                                                : 'bg-emerald-500/10 hover:bg-emerald-600 text-emerald-700 hover:text-white dark:text-emerald-300'
                                                        }`}
                                                    >
                                                        😀 Emoji
                                                    </button>
                                                </div>

                                                <div className="relative">
                                                    {/* Floating Discord @ / # / : Autocomplete Popup */}
                                                    {autocompleteItems.length > 0 && (
                                                        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-xl bg-white dark:bg-[#1e1f22] border border-gray-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                                                            <div className="px-3 py-1.5 bg-gray-50 dark:bg-[#2b2d31] border-b border-gray-100 dark:border-slate-700/80 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                                                                <span>
                                                                    {triggerMatch?.symbol === '@'
                                                                        ? tr('Tag Member / Role', 'Mention Member / Role')
                                                                        : triggerMatch?.symbol === '#'
                                                                        ? tr('Tag Channel', 'Mention Channel')
                                                                        : tr('Sisipkan Emoji', 'Insert Emoji')}
                                                                </span>
                                                                <span>{tr('↑↓ pilih • Enter sisipkan • Esc tutup', '↑↓ pick • Enter insert • Esc close')}</span>
                                                            </div>
                                                            <div className="max-h-56 overflow-y-auto py-1">
                                                                {autocompleteItems.map((item, idx) => {
                                                                    const active = idx === acIndex;
                                                                    return (
                                                                        <button
                                                                            key={item.id}
                                                                            type="button"
                                                                            onMouseEnter={() => setAcIndex(idx)}
                                                                            onMouseDown={(e) => {
                                                                                e.preventDefault();
                                                                                applyAutocomplete(item);
                                                                            }}
                                                                            className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition-colors ${
                                                                                active
                                                                                    ? 'bg-[#435ebe]/15 dark:bg-[#404249] text-gray-900 dark:text-white'
                                                                                    : 'text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-[#35373c]'
                                                                            }`}
                                                                        >
                                                                            {item.kind === 'member' && item.avatar && (
                                                                                <img
                                                                                    src={item.avatar}
                                                                                    alt={item.label}
                                                                                    className="w-6 h-6 rounded-full object-cover shrink-0"
                                                                                />
                                                                            )}
                                                                            {item.kind === 'role' && (
                                                                                <span
                                                                                    className="w-3 h-3 rounded-full shrink-0"
                                                                                    style={{ backgroundColor: item.color || '#5865F2' }}
                                                                                />
                                                                            )}
                                                                            {item.kind === 'everyone' && (
                                                                                <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold text-xs shrink-0">
                                                                                    @
                                                                                </span>
                                                                            )}
                                                                            {item.kind === 'channel' && (
                                                                                <span className="text-sm shrink-0">{item.icon}</span>
                                                                            )}
                                                                            {item.kind === 'custom_emoji' && item.emojiUrl && (
                                                                                <img
                                                                                    src={item.emojiUrl}
                                                                                    alt={item.label}
                                                                                    className="w-5 h-5 object-contain shrink-0"
                                                                                />
                                                                            )}
                                                                            {item.kind === 'unicode_emoji' && (
                                                                                <span className="text-base leading-none shrink-0">{item.unicodeChar}</span>
                                                                            )}

                                                                            <span
                                                                                className="font-semibold truncate"
                                                                                style={item.kind === 'role' ? { color: item.color } : undefined}
                                                                            >
                                                                                {item.label}
                                                                            </span>
                                                                            {item.sublabel && (
                                                                                <span className="ml-auto text-[10px] text-gray-400 truncate max-w-[160px]">
                                                                                    {item.sublabel}
                                                                                </span>
                                                                            )}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Inline Emoji Quick-Picker */}
                                                    {emojiPopoverOpen && (
                                                        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-xl bg-white dark:bg-[#1e1f22] border border-gray-200 dark:border-slate-700 shadow-2xl p-3 space-y-2.5">
                                                            <div className="flex items-center justify-between">
                                                                <span className="text-[11px] font-bold text-gray-700 dark:text-slate-200">
                                                                    😀 {tr('Pilih Emoji Cepat', 'Quick Emoji Picker')}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEmojiPopoverOpen(false)}
                                                                    className="text-xs text-gray-400 hover:text-gray-700 dark:hover:text-white"
                                                                >
                                                                    ✕
                                                                </button>
                                                            </div>
                                                            {resolvedResources.emojis.length > 0 && (
                                                                <div className="space-y-1">
                                                                    <p className="text-[10px] font-bold uppercase text-gray-400">
                                                                        {tr('Emoji Server Discord', 'Server Custom Emojis')}
                                                                    </p>
                                                                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                                                                        {resolvedResources.emojis.map((em) => (
                                                                            <button
                                                                                key={em.id}
                                                                                type="button"
                                                                                title={`:${em.name}:`}
                                                                                onClick={() => {
                                                                                    insertVarAtCursor(`<${em.animated ? 'a' : ''}:${em.name}:${em.id}> `);
                                                                                    setEmojiPopoverOpen(false);
                                                                                }}
                                                                                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#2b2d31]"
                                                                            >
                                                                                <img src={em.url} alt={em.name} className="w-6 h-6 object-contain" />
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                            <div className="space-y-1">
                                                                <p className="text-[10px] font-bold uppercase text-gray-400">
                                                                    {tr('Emoji Populer', 'Popular Emojis')}
                                                                </p>
                                                                <div className="flex flex-wrap gap-1">
                                                                    {QUICK_UNICODE_EMOJIS.map((em) => (
                                                                        <button
                                                                            key={em.name}
                                                                            type="button"
                                                                            title={`:${em.name}:`}
                                                                            onClick={() => {
                                                                                insertVarAtCursor(`${em.char} `);
                                                                                setEmojiPopoverOpen(false);
                                                                            }}
                                                                            className="w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-[#2b2d31] text-lg flex items-center justify-center"
                                                                        >
                                                                            {em.char}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <textarea
                                                        ref={textareaRef}
                                                        rows={4}
                                                        value={data.message_template}
                                                        onChange={(e) => {
                                                            setData('message_template', e.target.value);
                                                            setCursorPos(e.target.selectionStart ?? e.target.value.length);
                                                        }}
                                                        onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? 0)}
                                                        onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? 0)}
                                                        onKeyDown={(e) => {
                                                            if (autocompleteItems.length === 0) return;
                                                            if (e.key === 'ArrowDown') {
                                                                e.preventDefault();
                                                                setAcIndex((i) => (i + 1) % autocompleteItems.length);
                                                            } else if (e.key === 'ArrowUp') {
                                                                e.preventDefault();
                                                                setAcIndex((i) => (i - 1 + autocompleteItems.length) % autocompleteItems.length);
                                                            } else if (e.key === 'Enter' || e.key === 'Tab') {
                                                                e.preventDefault();
                                                                applyAutocomplete(autocompleteItems[acIndex] ?? autocompleteItems[0]);
                                                            } else if (e.key === 'Escape') {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                                setCursorPos(0);
                                                            }
                                                        }}
                                                        placeholder={tr(
                                                            'Halo @role atau @member! Cek #channel untuk info terbaru 🎉',
                                                            'Hey @role or @member! Check #channel for the latest update 🎉'
                                                        )}
                                                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]/30 focus:border-[#435ebe] leading-relaxed"
                                                    />
                                                </div>

                                                {/* Live Visual Mention Decoder Strip + Cross-Server Warning */}
                                                {detectedMentions.length > 0 && (
                                                    <div className="p-2.5 rounded-xl bg-[#5865F2]/8 dark:bg-[#5865F2]/12 border border-[#5865F2]/25 space-y-1.5">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5865F2] dark:text-[#c9cdfb]">
                                                                ✨ {tr('Terbaca di Discord:', 'Renders in Discord as:')}
                                                            </span>
                                                            {detectedMentions.map((m) => (
                                                                <span
                                                                    key={m.raw}
                                                                    title={`${m.raw}${m.actualServer ? ` (${m.actualServer})` : ''}`}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border"
                                                                    style={{
                                                                        backgroundColor: m.mismatch ? 'rgba(245, 158, 11, 0.16)' : `${m.color}24`,
                                                                        borderColor: m.mismatch ? 'rgba(245, 158, 11, 0.5)' : `${m.color}55`,
                                                                        color: m.mismatch ? '#f59e0b' : m.color,
                                                                    }}
                                                                >
                                                                    <span>{m.label}</span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const cleaned = (data.message_template || '')
                                                                                .replaceAll(m.raw, '')
                                                                                .replace(/\s{2,}/g, ' ')
                                                                                .trimStart();
                                                                            setData('message_template', cleaned);
                                                                        }}
                                                                        className="opacity-70 hover:opacity-100 leading-none ml-0.5"
                                                                        title={tr('Hapus tag ini', 'Remove this tag')}
                                                                    >
                                                                        ×
                                                                    </button>
                                                                </span>
                                                            ))}
                                                        </div>
                                                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                                            {tr(
                                                                'Kode seperti <@&ID> di kotak teks adalah format ping resmi Discord dan otomatis berubah menjadi @NamaRole saat dikirim.',
                                                                'Codes like <@&ID> inside the box are Discord\'s official ping format and automatically display as @RoleName when sent.'
                                                            )}
                                                        </p>
                                                        {mismatchedMentions.length > 0 && (
                                                            <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                                ⚠️{' '}
                                                                {mismatchedMentions
                                                                    .map((m) =>
                                                                        tr(
                                                                            `${m.label} berasal dari server "${m.actualServer}" — mungkin tampil sebagai @deleted-role di server tujuan!`,
                                                                            `${m.label} belongs to server "${m.actualServer}" — it may show as @deleted-role in the target server!`
                                                                        )
                                                                    )
                                                                    .join(' • ')}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Clickable Smart Variable Chips */}
                                                <div className="space-y-1.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-[11px] font-semibold text-gray-400">
                                                            {tr('Sisipkan otomatis:', 'Insert dynamic tag:')}
                                                        </span>
                                                        {BASIC_VARS.map((v) => (
                                                            <button
                                                                key={v.token}
                                                                type="button"
                                                                onClick={() => insertVarAtCursor(v.token)}
                                                                title={v.token}
                                                                className="px-2 py-1 rounded-lg bg-[#435ebe]/8 hover:bg-[#435ebe] text-[#435ebe] hover:text-white dark:bg-[#435ebe]/20 dark:text-indigo-300 dark:hover:bg-[#435ebe] dark:hover:text-white text-[11px] font-semibold transition-colors"
                                                            >
                                                                + {locale === 'en' ? v.labelEn : v.labelId}
                                                            </button>
                                                        ))}
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowExtraVars((v) => !v)}
                                                            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-white"
                                                        >
                                                            {showExtraVars ? tr('Sembunyikan', 'Less') : tr('Lainnya ▾', 'More ▾')}
                                                        </button>
                                                    </div>

                                                    {showExtraVars && (
                                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                                            {EXTRA_VARS.map((v) => (
                                                                <button
                                                                    key={v.token}
                                                                    type="button"
                                                                    onClick={() => insertVarAtCursor(v.token)}
                                                                    title={v.token}
                                                                    className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-[11px] font-mono text-gray-600 dark:text-slate-300"
                                                                >
                                                                    {v.token}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Collapsible Advanced Embed Options */}
                                            {data.action_type === 'send_embed' && (
                                                <div className="rounded-xl border border-gray-200/80 dark:border-slate-800 overflow-hidden">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowAdvancedEmbed((v) => !v)}
                                                        className="w-full px-3.5 py-2.5 bg-gray-50/70 dark:bg-slate-900/70 flex items-center justify-between text-xs font-bold text-gray-700 dark:text-slate-300 hover:bg-gray-100/70 dark:hover:bg-slate-800/70 transition-colors"
                                                    >
                                                        <span>🖼️ {tr('Opsi Tambahan Embed (Thumbnail, Footer, Banner)', 'Extra Embed Options (Thumbnail, Footer, Banner)')}</span>
                                                        <span className="text-gray-400">{showAdvancedEmbed ? '▴' : '▾'}</span>
                                                    </button>

                                                    {showAdvancedEmbed && (
                                                        <div className="p-3.5 space-y-3 bg-white dark:bg-[#0f172a]">
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="block text-[11px] font-semibold text-gray-600 dark:text-slate-300 mb-1">
                                                                        Thumbnail
                                                                    </label>
                                                                    <select
                                                                        value={data.embed_config.thumbnail_mode}
                                                                        onChange={(e) =>
                                                                            setData('embed_config', {
                                                                                ...data.embed_config,
                                                                                thumbnail_mode: e.target.value as any,
                                                                            })
                                                                        }
                                                                        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                                    >
                                                                        <option value="user_avatar">👤 {tr('Avatar Member', 'Member Avatar')}</option>
                                                                        <option value="server_icon">🏰 {tr('Ikon Server', 'Server Icon')}</option>
                                                                        <option value="custom">🖼️ Custom URL</option>
                                                                        <option value="none">{tr('Tanpa Thumbnail', 'None')}</option>
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="block text-[11px] font-semibold text-gray-600 dark:text-slate-300 mb-1">
                                                                        Footer
                                                                    </label>
                                                                    <input
                                                                        type="text"
                                                                        value={data.embed_config.footer}
                                                                        onChange={(e) =>
                                                                            setData('embed_config', { ...data.embed_config, footer: e.target.value })
                                                                        }
                                                                        placeholder="{server} • Powered by {clan}"
                                                                        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                                    />
                                                                </div>
                                                            </div>

                                                            {data.embed_config.thumbnail_mode === 'custom' && (
                                                                <div>
                                                                    <label className="block text-[11px] font-semibold text-gray-600 dark:text-slate-300 mb-1">
                                                                        {tr('Custom Thumbnail URL', 'Custom Thumbnail URL')}
                                                                    </label>
                                                                    <input
                                                                        type="url"
                                                                        value={data.embed_config.thumbnail_url}
                                                                        onChange={(e) =>
                                                                            setData('embed_config', {
                                                                                ...data.embed_config,
                                                                                thumbnail_url: e.target.value,
                                                                            })
                                                                        }
                                                                        placeholder="https://..."
                                                                        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                                    />
                                                                </div>
                                                            )}

                                                            <div>
                                                                <label className="block text-[11px] font-semibold text-gray-600 dark:text-slate-300 mb-1">
                                                                    {tr('Banner Image URL (opsional)', 'Banner Image URL (optional)')}
                                                                </label>
                                                                <input
                                                                    type="url"
                                                                    value={data.embed_config.image_url}
                                                                    onChange={(e) =>
                                                                        setData('embed_config', { ...data.embed_config, image_url: e.target.value })
                                                                    }
                                                                    placeholder="https://..."
                                                                    className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* RIGHT COLUMN: LIVE SUMMARY & REALISTIC PREVIEW */}
                        <div className="lg:col-span-5 p-5 bg-gray-50/70 dark:bg-slate-950/50 space-y-4">
                            {/* Natural-Language Rule Summary */}
                            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-gray-200/80 dark:border-slate-800 space-y-2.5 shadow-2xs">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                                    🧭 {tr('Ringkasan Otomatisasi', 'Automation Summary')}
                                </p>
                                <div className="space-y-2 text-xs text-gray-700 dark:text-slate-300">
                                    <div className="flex items-start gap-2">
                                        <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-[10px] font-bold uppercase shrink-0 mt-0.5">
                                            {tr('KETIKA', 'WHEN')}
                                        </span>
                                        <div className="min-w-0">
                                            <span className="font-bold text-gray-900 dark:text-white">
                                                {eventMeta?.icon} {eventLabel}
                                            </span>
                                            <span className="text-gray-500 dark:text-slate-400">
                                                {' '}
                                                {tr('di', 'in')}{' '}
                                                <strong className="text-gray-800 dark:text-slate-200">
                                                    {selectedServer ? selectedServer.name : tr('Semua Server', 'All Servers')}
                                                </strong>
                                            </span>
                                            {data.event_type === 'message_keyword' && effectiveKeywords.length > 0 && (
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {effectiveKeywords.map((kw) => (
                                                        <span
                                                            key={kw}
                                                            className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-[10px] font-mono text-sky-700 dark:text-sky-300"
                                                        >
                                                            "{kw}"
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-2">
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-[#435ebe] dark:text-indigo-300 text-[10px] font-bold uppercase shrink-0 mt-0.5">
                                            {tr('MAKA', 'THEN')}
                                        </span>
                                        <div className="min-w-0">
                                            <span className="font-bold text-gray-900 dark:text-white">
                                                {actionMeta?.icon} {actionLabel}
                                            </span>
                                            {(data.action_type === 'send_embed' || data.action_type === 'send_message') && (
                                                <span className="text-gray-500 dark:text-slate-400">
                                                    {' '}
                                                    →{' '}
                                                    <strong className="text-gray-800 dark:text-slate-200">
                                                        {selectedChannel
                                                            ? `#${selectedChannel.name}`
                                                            : data.channel_id
                                                            ? `#${data.channel_id}`
                                                            : data.event_type === 'message_keyword'
                                                            ? tr('Channel asal pesan', 'Originating channel')
                                                            : tr('(Belum dipilih)', '(Not selected)')}
                                                    </strong>
                                                </span>
                                            )}
                                            {data.action_type === 'assign_role' && (
                                                <span className="text-gray-500 dark:text-slate-400">
                                                    {' '}
                                                    →{' '}
                                                    <strong className="text-gray-800 dark:text-slate-200">
                                                        {selectedRole ? `@${selectedRole.name}` : tr('(Pilih role)', '(Select role)')}
                                                    </strong>
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Realistic Live Preview */}
                            <div className="space-y-2">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                                    👀 {tr('Live Preview Hasil', 'Live Result Preview')}
                                </p>

                                {/* Preview: Discord Embed / Message / DM */}
                                {(data.action_type === 'send_embed' ||
                                    data.action_type === 'send_message' ||
                                    data.action_type === 'send_dm') && (
                                    <div className="rounded-xl bg-[#313338] text-gray-100 p-4 space-y-3 shadow-inner border border-slate-800">
                                        {/* Simulated trigger user message for keyword hooks */}
                                        {data.event_type === 'message_keyword' && (
                                            <div className="flex items-start gap-2.5 pb-2.5 border-b border-white/10 opacity-85">
                                                <div className="w-7 h-7 rounded-full bg-emerald-500/80 flex items-center justify-center text-xs font-bold shrink-0">
                                                    CD
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs font-semibold text-white">Commander Demo</span>
                                                        <span className="text-[10px] text-gray-400">Today</span>
                                                    </div>
                                                    <p className="text-xs text-gray-300">
                                                        {effectiveKeywords[0]
                                                            ? `Hi, ${effectiveKeywords[0]}!`
                                                            : tr('Halo, ada yang bisa bantu?', 'Hi, can anyone help?')}
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                        {/* Bot Message */}
                                        <div className="flex items-start gap-2.5">
                                            <div className="w-8 h-8 rounded-full bg-[#435ebe] flex items-center justify-center text-sm font-bold text-white shrink-0">
                                                🤖
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-1.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs font-semibold text-white">ARIES Bot</span>
                                                    <span className="px-1 py-0.2 rounded bg-[#5865F2] text-[9px] font-bold text-white uppercase">
                                                        APP
                                                    </span>
                                                    {data.action_type === 'send_dm' && (
                                                        <span className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] text-gray-300">
                                                            DM
                                                        </span>
                                                    )}
                                                    <span className="text-[10px] text-gray-400">Today</span>
                                                </div>

                                                {data.action_type === 'send_embed' ? (
                                                    <>
                                                        {data.embed_config.mention_user && (
                                                            <p className="text-xs">
                                                                <span className="px-1 rounded bg-[#5865F2]/30 text-[#c9cdfb] font-medium">
                                                                    @CommanderDemo
                                                                </span>
                                                            </p>
                                                        )}
                                                        <div
                                                            className="rounded-md bg-[#2b2d31] p-3 border-l-4 space-y-2"
                                                            style={{ borderLeftColor: data.embed_config.color || '#435ebe' }}
                                                        >
                                                            <div className="flex items-start justify-between gap-2.5">
                                                                <div className="space-y-1 min-w-0 flex-1">
                                                                    <p className="text-[13px] font-bold text-white break-words">
                                                                        {renderReadablePreviewText(data.embed_config.title || data.name || tr('Judul Embed', 'Embed Title'))}
                                                                    </p>
                                                                    <p className="text-xs text-gray-300 whitespace-pre-wrap leading-relaxed break-words">
                                                                        {data.message_template
                                                                            ? renderDiscordMarkdown(data.message_template)
                                                                            : tr('Isi pesan embed akan tampil di sini...', 'Embed description will appear here...')}
                                                                    </p>
                                                                </div>
                                                                {data.embed_config.thumbnail_mode !== 'none' && (
                                                                    <div className="w-11 h-11 rounded-lg bg-[#5865F2]/80 flex items-center justify-center text-base shrink-0">
                                                                        {data.embed_config.thumbnail_mode === 'server_icon' ? '🏰' : '👤'}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            {data.embed_config.image_url && (
                                                                <img
                                                                    src={data.embed_config.image_url}
                                                                    alt="Banner"
                                                                    className="w-full max-h-32 object-cover rounded"
                                                                    onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                                                                />
                                                            )}
                                                            {data.embed_config.footer && (
                                                                <p className="text-[10px] text-gray-400 pt-0.5">
                                                                    {renderReadablePreviewText(data.embed_config.footer)}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <p className="text-xs text-gray-200 whitespace-pre-wrap leading-relaxed break-words">
                                                        {data.message_template
                                                            ? renderDiscordMarkdown(data.message_template)
                                                            : tr('Isi pesan teks akan tampil di sini...', 'Plain text message will appear here...')}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Preview: Auto-Role */}
                                {data.action_type === 'assign_role' && (
                                    <div className="rounded-xl bg-[#2b2d31] text-gray-100 p-4 space-y-3 border border-slate-800">
                                        <div className="flex items-center gap-3">
                                            <div className="w-11 h-11 rounded-full bg-[#5865F2] flex items-center justify-center text-lg font-bold">
                                                CD
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-white">Commander Demo</p>
                                                <p className="text-[11px] text-gray-400">@commanderdemo</p>
                                            </div>
                                        </div>
                                        <div className="pt-2 border-t border-white/10">
                                            <p className="text-[10px] font-bold uppercase text-gray-400 mb-1.5">ROLES</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#1e1f22] text-xs font-medium text-white border border-white/10">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full"
                                                        style={{ backgroundColor: selectedRole?.color || '#10b981' }}
                                                    />
                                                    {selectedRole ? selectedRole.name : tr('Pilih Role...', 'Select Role...')}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Preview: HTTP Webhook JSON */}
                                {data.action_type === 'http_webhook' && (
                                    <div className="rounded-xl bg-[#0b1120] text-slate-200 p-3.5 border border-slate-800 font-mono text-[11px] overflow-x-auto">
                                        <div className="flex items-center justify-between text-[10px] text-slate-400 pb-2 mb-2 border-b border-slate-800">
                                            <span>POST {data.webhook_url || 'https://your-endpoint.com/webhook'}</span>
                                            <span className="text-emerald-400">JSON</span>
                                        </div>
                                        <pre className="leading-relaxed whitespace-pre-wrap break-all text-sky-300">
                                            {JSON.stringify(
                                                {
                                                    event: data.event_type,
                                                    server: previewServerName,
                                                    user: 'commanderdemo',
                                                    message: renderReadablePreviewText(data.message_template || 'Event triggered'),
                                                },
                                                null,
                                                2
                                            )}
                                        </pre>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ─── STICKY FOOTER ─── */}
                    <div className="px-5 py-3.5 border-t border-gray-100 dark:border-slate-800 bg-white dark:bg-[#0f172a] flex flex-wrap items-center justify-between gap-3 shrink-0">
                        {/* Enable Switch */}
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <button
                                type="button"
                                role="switch"
                                aria-checked={data.is_enabled}
                                onClick={() => setData('is_enabled', !data.is_enabled)}
                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                                    data.is_enabled ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-slate-700'
                                }`}
                            >
                                <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                                        data.is_enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                                    }`}
                                />
                            </button>
                            <span className="text-xs font-semibold text-gray-700 dark:text-slate-300">
                                {data.is_enabled
                                    ? tr('Aktif langsung (Real-time)', 'Active immediately (Real-time)')
                                    : tr('Simpan sebagai Nonaktif (Draft)', 'Save as Paused (Draft)')}
                            </span>
                        </label>

                        {/* Step & Save Controls */}
                        <div className="flex items-center gap-2">
                            {step > 1 ? (
                                <button
                                    type="button"
                                    onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
                                    className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                                >
                                    ← {tr('Sebelumnya', 'Back')}
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                                >
                                    {tr('Batal', 'Cancel')}
                                </button>
                            )}

                            {step < 3 ? (
                                <button
                                    type="button"
                                    onClick={() => setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : 3))}
                                    className="px-4 py-2 rounded-xl bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm transition-colors"
                                >
                                    {tr('Lanjut', 'Next')} →
                                </button>
                            ) : null}

                            <button
                                type="submit"
                                disabled={processing}
                                className={`px-5 py-2 rounded-xl text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 ${
                                    step === 3
                                        ? 'bg-[#435ebe] hover:bg-[#3a51a8] text-white'
                                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                            >
                                {processing
                                    ? tr('Menyimpan...', 'Saving...')
                                    : editing
                                    ? tr('💾 Simpan Perubahan', '💾 Save Changes')
                                    : tr('🚀 Simpan Hook', '🚀 Save Hook')}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
