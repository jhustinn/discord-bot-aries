export interface GuildItem {
    id: string;
    name: string;
    icon: string | null;
}

export interface ChannelItem {
    id: string;
    name: string;
    type: number;
    parentId: string | null;
    parent: string | null;
    position: number;
    topic: string;
    rateLimitPerUser?: number;
}

export interface ChatAuthor {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    isBot: boolean;
}

export interface ChatRole {
    id: string;
    name: string;
    color: string;
    position: number;
    hoist: boolean;
    mentionable?: boolean;
}

export interface ChatMember {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    isBot: boolean;
    roles: {
        id: string;
        name: string;
        color: string;
        position?: number;
        hoist?: boolean;
    }[];
    topRoleColor?: string | null;
    topRoleName?: string | null;
    topRolePosition?: number;
}

export interface CustomEmoji {
    id: string;
    name: string;
    animated: boolean;
    available?: boolean;
    url: string;
}

export interface MessageAttachment {
    id: string;
    name: string;
    url: string;
    contentType: string;
    size: number;
    width?: number | null;
    height?: number | null;
}

export interface MessageEmbedField {
    name: string;
    value: string;
    inline?: boolean;
}

export interface MessageEmbed {
    title?: string | null;
    url?: string | null;
    description?: string | null;
    color?: string | null;
    author?: {
        name: string;
        iconUrl?: string | null;
        url?: string | null;
    } | null;
    thumbnail?: string | null;
    image?: string | null;
    fields?: MessageEmbedField[];
    footer?: {
        text: string;
        iconUrl?: string | null;
    } | null;
    timestamp?: string | null;
}

export interface MessageReaction {
    emoji: {
        id: string | null;
        name: string;
        animated?: boolean;
    };
    count: number;
    me: boolean;
}

export interface ReferencedMessage {
    id: string;
    author: ChatAuthor | null;
    content: string;
    hasAttachments: boolean;
    deleted?: boolean;
}

export interface ChatMessage {
    id: string;
    channelId?: string;
    type?: number;
    content: string;
    author: ChatAuthor;
    timestamp: string;
    editedTimestamp?: string | null;
    pinned?: boolean;
    referencedMessage?: ReferencedMessage | null;
    mentions?: {
        id: string;
        username: string;
        displayName: string;
        avatar: string;
    }[];
    mentionRoles?: string[];
    mentionEveryone?: boolean;
    reactions?: MessageReaction[];
    attachments: MessageAttachment[];
    embeds: MessageEmbed[];
    stickers?: {
        id: string;
        name: string;
        formatType?: number;
    }[];
}

export interface BotUserInfo {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
}
