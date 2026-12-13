import React, { useState } from 'react';
import { ChannelItem, ChatMember, ChatRole, CustomEmoji } from './types';

interface DiscordMarkdownProps {
    text: string;
    membersById: Map<string, ChatMember>;
    rolesById: Map<string, ChatRole>;
    channelsById: Map<string, ChannelItem>;
    customEmojisById?: Map<string, CustomEmoji>;
    messageMentions?: { id: string; username: string; displayName: string; avatar: string }[];
    onClickMentionUser?: (userId: string, anchorEl: HTMLElement) => void;
    onClickMentionChannel?: (channelId: string) => void;
    onClickImage?: (url: string, alt?: string) => void;
    compact?: boolean;
}

function SpoilerSpan({ children }: { children: React.ReactNode }) {
    const [revealed, setRevealed] = useState(false);
    return (
        <span
            onClick={() => setRevealed((r) => !r)}
            className={`px-1 rounded cursor-pointer transition-colors ${
                revealed
                    ? 'bg-white/10 text-[#dbdee1]'
                    : 'bg-[#1e1f22] text-transparent select-none hover:bg-[#1e1f22]/80'
            }`}
            title={revealed ? undefined : 'Click to reveal spoiler'}
        >
            <span className={revealed ? '' : 'opacity-0'}>{children}</span>
        </span>
    );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <div className="my-1.5 rounded-md bg-[#2b2d31] border border-[#1e1f22] overflow-hidden max-w-2xl">
            <div className="px-3 py-1 bg-[#1e1f22]/70 flex items-center justify-between text-[10px] text-[#949ba4]">
                <span className="font-mono uppercase">{lang || 'text'}</span>
                <button
                    type="button"
                    onClick={() => {
                        navigator.clipboard?.writeText(code);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                    }}
                    className="hover:text-white transition-colors font-semibold"
                >
                    {copied ? '✓ Copied' : 'Copy'}
                </button>
            </div>
            <pre className="p-2.5 text-xs font-mono text-[#dbdee1] overflow-x-auto leading-relaxed whitespace-pre">
                <code>{code}</code>
            </pre>
        </div>
    );
}

function formatDiscordTimestamp(unixStr: string, style?: string): string {
    const unix = parseInt(unixStr, 10);
    if (Number.isNaN(unix)) return `<t:${unixStr}>`;
    const date = new Date(unix * 1000);
    if (style === 'R') {
        const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
        const abs = Math.abs(diffSec);
        if (abs < 60) return diffSec >= 0 ? `in ${abs}s` : `${abs}s ago`;
        const mins = Math.round(abs / 60);
        if (mins < 60) return diffSec >= 0 ? `in ${mins}m` : `${mins}m ago`;
        const hrs = Math.round(mins / 60);
        if (hrs < 24) return diffSec >= 0 ? `in ${hrs}h` : `${hrs}h ago`;
        const days = Math.round(hrs / 24);
        return diffSec >= 0 ? `in ${days}d` : `${days}d ago`;
    }
    if (style === 't') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (style === 'T') return date.toLocaleTimeString();
    if (style === 'd') return date.toLocaleDateString();
    if (style === 'D') return date.toLocaleDateString(undefined, { dateStyle: 'long' });
    return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function DiscordMarkdown({
    text,
    membersById,
    rolesById,
    channelsById,
    messageMentions = [],
    onClickMentionUser,
    onClickMentionChannel,
    compact = false,
}: DiscordMarkdownProps) {
    if (!text) return null;

    const mentionLookup = new Map<string, { displayName: string; username: string }>();
    messageMentions.forEach((m) => mentionLookup.set(m.id, { displayName: m.displayName, username: m.username }));

    // Check if the entire message consists purely of 1..5 custom emojis / Unicode emojis -> jumbo size
    const strippedEmojis = text.replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, '').trim();
    const isJumbo = !compact && strippedEmojis === '' && (text.match(/<a?:[a-zA-Z0-9_]+:\d+>/g)?.length ?? 0) <= 5;

    const renderInline = (input: string, keyPrefix: string): React.ReactNode[] => {
        // Order matters: code spans, masked links, custom emojis, user/role/channel mentions, timestamps, @everyone/@here, bold, italic, underline, strike, spoiler, bare URLs
        const pattern =
            /(`[^`\n]+`)|(\[[^\]]+\]\(https?:\/\/[^\s)]+\))|(<a?:[a-zA-Z0-9_]+:\d+>)|(<@!?\d+>)|(<@&\d+>)|(<#\d+>)|(<t:\d+(?::[tTdDfFR])?>)|(@everyone|@here)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(~~[^~\n]+~~)|(\|\|[^|\n]+\|\|)|(\*[^*\n]+\*|_[^_\n]+_)|(https?:\/\/[^\s<>()]+)/g;

        const nodes: React.ReactNode[] = [];
        let lastIdx = 0;
        let match: RegExpExecArray | null;
        let partIdx = 0;

        while ((match = pattern.exec(input)) !== null) {
            if (match.index > lastIdx) {
                nodes.push(input.slice(lastIdx, match.index));
            }
            const token = match[0];
            const k = `${keyPrefix}-${partIdx++}`;

            if (match[1]) {
                // Inline code
                nodes.push(
                    <code key={k} className="px-1.5 py-0.5 mx-0.5 rounded bg-[#1e1f22] text-[12px] font-mono text-[#e3e5e8]">
                        {token.slice(1, -1)}
                    </code>
                );
            } else if (match[2]) {
                // Masked link [label](url)
                const innerMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
                if (innerMatch) {
                    nodes.push(
                        <a
                            key={k}
                            href={innerMatch[2]}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#00a8fc] hover:underline"
                        >
                            {innerMatch[1]}
                        </a>
                    );
                } else {
                    nodes.push(token);
                }
            } else if (match[3]) {
                // Custom emoji <:name:id> or <a:name:id>
                const emMatch = token.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
                if (emMatch) {
                    const animated = emMatch[1] === 'a';
                    const name = emMatch[2];
                    const id = emMatch[3];
                    const ext = animated ? 'gif' : 'webp';
                    const sizeClass = isJumbo ? 'w-11 h-11' : 'w-5 h-5 align-text-bottom';
                    nodes.push(
                        <img
                            key={k}
                            src={`https://cdn.discordapp.com/emojis/${id}.${ext}?size=64`}
                            alt={`:${name}:`}
                            title={`:${name}:`}
                            className={`inline-block object-contain mx-0.5 ${sizeClass}`}
                            loading="lazy"
                        />
                    );
                } else {
                    nodes.push(token);
                }
            } else if (match[4]) {
                // User mention <@123> or <@!123>
                const userId = token.replace(/[<@!>]/g, '');
                const member = membersById.get(userId);
                const msgMention = mentionLookup.get(userId);
                const label = member?.displayName || msgMention?.displayName || member?.username || msgMention?.username || userId;
                nodes.push(
                    <button
                        key={k}
                        type="button"
                        onClick={(e) => onClickMentionUser?.(userId, e.currentTarget)}
                        className="inline-flex items-center px-1 rounded bg-[#5865F2]/30 hover:bg-[#5865F2] text-[#c9cdfb] hover:text-white font-medium transition-colors mx-0.5 cursor-pointer"
                    >
                        @{label}
                    </button>
                );
            } else if (match[5]) {
                // Role mention <@&roleId>
                const roleId = token.replace(/[<@&>]/g, '');
                const role = rolesById.get(roleId);
                const roleColor = role?.color && role.color !== '#99AAB5' ? role.color : '#c9cdfb';
                nodes.push(
                    <span
                        key={k}
                        className="inline-flex items-center px-1 rounded font-medium mx-0.5"
                        style={{
                            color: roleColor,
                            backgroundColor: `${roleColor}26`,
                        }}
                    >
                        @{role?.name || `role:${roleId}`}
                    </span>
                );
            } else if (match[6]) {
                // Channel mention <#channelId>
                const channelId = token.replace(/[<#>]/g, '');
                const ch = channelsById.get(channelId);
                nodes.push(
                    <button
                        key={k}
                        type="button"
                        onClick={() => onClickMentionChannel?.(channelId)}
                        className="inline-flex items-center px-1 rounded bg-[#5865F2]/25 hover:bg-[#5865F2] text-[#c9cdfb] hover:text-white font-medium transition-colors mx-0.5 cursor-pointer"
                    >
                        {ch ? (ch.type === 2 ? `🔊${ch.name}` : `#${ch.name}`) : '#deleted-channel'}
                    </button>
                );
            } else if (match[7]) {
                // Discord timestamp <t:123:R>
                const tsMatch = token.match(/^<t:(\d+)(?::([tTdDfFR]))?>$/);
                const formatted = tsMatch ? formatDiscordTimestamp(tsMatch[1], tsMatch[2]) : token;
                nodes.push(
                    <span key={k} className="px-1 py-0.2 rounded bg-white/10 text-[#dbdee1] text-xs font-medium">
                        {formatted}
                    </span>
                );
            } else if (match[8]) {
                // @everyone or @here
                nodes.push(
                    <span
                        key={k}
                        className="inline-flex items-center px-1 rounded bg-[#f0b232]/25 text-[#f0b232] font-semibold mx-0.5"
                    >
                        {token}
                    </span>
                );
            } else if (match[9]) {
                nodes.push(
                    <strong key={k} className="font-bold text-white">
                        {renderInline(token.slice(2, -2), `${k}-b`)}
                    </strong>
                );
            } else if (match[10]) {
                nodes.push(
                    <u key={k} className="underline">
                        {renderInline(token.slice(2, -2), `${k}-u`)}
                    </u>
                );
            } else if (match[11]) {
                nodes.push(
                    <s key={k} className="line-through text-[#949ba4]">
                        {renderInline(token.slice(2, -2), `${k}-s`)}
                    </s>
                );
            } else if (match[12]) {
                nodes.push(<SpoilerSpan key={k}>{renderInline(token.slice(2, -2), `${k}-sp`)}</SpoilerSpan>);
            } else if (match[13]) {
                nodes.push(
                    <em key={k} className="italic">
                        {renderInline(token.slice(1, -1), `${k}-i`)}
                    </em>
                );
            } else if (match[14]) {
                nodes.push(
                    <a
                        key={k}
                        href={token}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#00a8fc] hover:underline break-all"
                    >
                        {token}
                    </a>
                );
            } else {
                nodes.push(token);
            }

            lastIdx = pattern.lastIndex;
        }

        if (lastIdx < input.length) {
            nodes.push(input.slice(lastIdx));
        }

        return nodes;
    };

    // Split by fenced code blocks first: ```lang\n...\n```
    const segments = text.split(/(```[a-zA-Z0-9_-]*\n?[\s\S]*?```)/g);

    return (
        <div className="space-y-0.5 break-words leading-[1.375rem]">
            {segments.map((seg, sIdx) => {
                if (!seg) return null;
                if (seg.startsWith('```') && seg.endsWith('```') && seg.length >= 6) {
                    const inner = seg.slice(3, -3);
                    const nlIdx = inner.indexOf('\n');
                    const lang = nlIdx !== -1 ? inner.slice(0, nlIdx).trim() : '';
                    const code = nlIdx !== -1 ? inner.slice(nlIdx + 1) : inner;
                    return <CodeBlock key={sIdx} lang={lang} code={code.replace(/\n$/, '')} />;
                }

                // Split lines to support blockquotes (`> `), headings (`# `, `## `, `### `), and subtext (`-# `)
                const lines = seg.split('\n');
                return (
                    <React.Fragment key={sIdx}>
                        {lines.map((line, lIdx) => {
                            const key = `${sIdx}-${lIdx}`;
                            if (line.startsWith('> ')) {
                                return (
                                    <div key={key} className="pl-3 border-l-4 border-[#4e5058] text-[#dbdee1]">
                                        {renderInline(line.slice(2), key)}
                                    </div>
                                );
                            }
                            if (line.startsWith('-# ')) {
                                return (
                                    <p key={key} className="text-[11px] text-[#949ba4]">
                                        {renderInline(line.slice(3), key)}
                                    </p>
                                );
                            }
                            if (line.startsWith('### ')) {
                                return (
                                    <h3 key={key} className="text-[15px] font-bold text-white mt-1">
                                        {renderInline(line.slice(4), key)}
                                    </h3>
                                );
                            }
                            if (line.startsWith('## ')) {
                                return (
                                    <h2 key={key} className="text-lg font-bold text-white mt-1">
                                        {renderInline(line.slice(3), key)}
                                    </h2>
                                );
                            }
                            if (line.startsWith('# ')) {
                                return (
                                    <h1 key={key} className="text-xl font-extrabold text-white mt-1">
                                        {renderInline(line.slice(2), key)}
                                    </h1>
                                );
                            }
                            return (
                                <p key={key} className="whitespace-pre-wrap">
                                    {line === '' ? '\u00A0' : renderInline(line, key)}
                                </p>
                            );
                        })}
                    </React.Fragment>
                );
            })}
        </div>
    );
}
