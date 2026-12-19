<?php

namespace App\Services\Discord;

use App\Models\AuditLog;
use App\Services\AuditLogger;
use App\Services\DepartemenContext;
use Discord\Discord;
use Discord\WebSockets\Event;
use Illuminate\Support\Facades\DB;

class DiscordServerLogger
{
    /**
     * Build a structured diff for Discord channel updates.
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     * @return array{old:array<string,mixed>,new:array<string,mixed>}|null
     */
    public static function buildChannelDiff(array $old, array $new): ?array
    {
        $fields = ['name', 'topic', 'rate_limit_per_user', 'nsfw', 'parent_id', 'bitrate', 'user_limit'];
        return self::computeFieldDiff($old, $new, $fields);
    }

    /**
     * Build a structured diff for Discord role updates.
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     * @return array{old:array<string,mixed>,new:array<string,mixed>}|null
     */
    public static function buildRoleDiff(array $old, array $new): ?array
    {
        $fields = ['name', 'color', 'hoist', 'mentionable', 'permissions'];
        return self::computeFieldDiff($old, $new, $fields);
    }

    /**
     * Build a structured diff for Discord guild/server settings updates.
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     * @return array{old:array<string,mixed>,new:array<string,mixed>}|null
     */
    public static function buildGuildDiff(array $old, array $new): ?array
    {
        $fields = ['name', 'description', 'verification_level', 'icon', 'banner', 'afk_channel_id', 'system_channel_id'];
        return self::computeFieldDiff($old, $new, $fields);
    }

    /**
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     * @param  array<int, string>  $fields
     * @return array{old:array<string,mixed>,new:array<string,mixed>}|null
     */
    private static function computeFieldDiff(array $old, array $new, array $fields): ?array
    {
        $diffOld = [];
        $diffNew = [];

        foreach ($fields as $field) {
            $oldVal = $old[$field] ?? null;
            $newVal = $new[$field] ?? null;
            if ($oldVal !== $newVal) {
                $diffOld[$field] = $oldVal;
                $diffNew[$field] = $newVal;
            }
        }

        if (count($diffOld) === 0 && count($diffNew) === 0) {
            return null;
        }

        return ['old' => $diffOld, 'new' => $diffNew];
    }

    /**
     * Register real-time listeners for ALL Discord Server events on a DiscordPHP instance.
     */
    public function register(Discord $discord, DepartemenContext $departemenContext, ?callable $logCallback = null): void
    {
        $emit = function (string $msg) use ($logCallback): void {
            if ($logCallback) {
                $logCallback($msg);
            }
        };

        $record = function (string $guildId, array $payload) use ($departemenContext, $emit): void {
            if ($guildId === '') {
                return;
            }
            try {
                try {
                    $dep = $departemenContext->setCurrentByGuild($guildId);
                } catch (\Illuminate\Database\QueryException) {
                    DB::reconnect();
                    $dep = $departemenContext->setCurrentByGuild($guildId);
                }

                $details = is_array($payload['details'] ?? null) ? $payload['details'] : [];
                $details['guild_id'] = $guildId;

                $payload['source'] = 'discord_server';
                $payload['global_departemen_id'] = $dep?->global_departemen_id;
                $payload['details'] = $details;

                AuditLogger::record($payload);
            } catch (\Throwable $e) {
                $emit("⚠ [ServerLog] {$e->getMessage()}");
                if (str_contains(strtolower($e->getMessage()), 'server closed') || str_contains(strtolower($e->getMessage()), 'connection')) {
                    try {
                        DB::reconnect();
                    } catch (\Throwable) {
                    }
                }
            }
        };

        $guildNameOf = static function (Discord $discord, string $guildId): string {
            if ($guildId === '') {
                return 'Discord Server';
            }
            $guild = $discord->guilds->get('id', $guildId);
            return (string) ($guild?->name ?? "Server {$guildId}");
        };

        $channelNameOf = static function (Discord $discord, string $guildId, string $channelId): string {
            if ($channelId === '') {
                return 'unknown';
            }
            $guild = $guildId !== '' ? $discord->guilds->get('id', $guildId) : null;
            $ch = $guild?->channels?->get('id', $channelId) ?? $discord->getChannel($channelId);
            return (string) ($ch?->name ?? $channelId);
        };

        $memberDisplayOf = static function ($member, $user = null): string {
            $u = $user ?? ($member?->user ?? null);
            return (string) ($member?->nick ?: ($u?->global_name ?? $u?->username ?? 'Unknown'));
        };

        // ─── 1. MESSAGE & CHAT EVENTS ────────────────────────────────────────
        $authorAvatarOf = static function ($author): ?string {
            if (!$author || empty($author->id)) {
                return null;
            }
            $avatar = $author->avatar ?? null;
            if (is_string($avatar) && $avatar !== '') {
                return str_starts_with($avatar, 'http')
                    ? $avatar
                    : "https://cdn.discordapp.com/avatars/{$author->id}/{$avatar}.png?size=64";
            }
            return 'https://cdn.discordapp.com/embed/avatars/' . ((int) ((int) $author->id % 5)) . '.png';
        };

        $discord->on(Event::MESSAGE_CREATE, function ($message, Discord $discord) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf, $authorAvatarOf) {
            try {
                $guildId = (string) ($message->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $author = $message->author ?? null;
                if ($author && ($author->bot ?? false)) {
                    return;
                }

                $content = trim((string) ($message->content ?? ''));
                $attachments = [];
                $attachmentNames = [];
                if (isset($message->attachments) && is_iterable($message->attachments)) {
                    foreach ($message->attachments as $att) {
                        $fn = (string) ($att->filename ?? 'file');
                        $attachmentNames[] = $fn;
                        $attachments[] = [
                            'filename' => $fn,
                            'url' => (string) ($att->url ?? ''),
                            'content_type' => (string) ($att->content_type ?? ''),
                        ];
                    }
                }

                $stickers = [];
                if (isset($message->sticker_items) && is_iterable($message->sticker_items)) {
                    foreach ($message->sticker_items as $st) {
                        if (!empty($st->name)) {
                            $stickers[] = (string) $st->name;
                        }
                    }
                }

                if ($content === '' && count($attachments) === 0 && count($stickers) === 0) {
                    return;
                }

                $channelId = (string) ($message->channel_id ?? '');
                $channelName = $channelNameOf($discord, $guildId, $channelId);
                $messageId = (string) ($message->id ?? '');
                $summaryText = $content !== ''
                    ? $content
                    : (count($attachmentNames) > 0
                        ? '[Attachment: ' . implode(', ', $attachmentNames) . ']'
                        : '[Sticker: ' . implode(', ', $stickers) . ']');

                $record($guildId, [
                    'action' => 'SERVER_MESSAGE_SENT',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($author?->id ?? 'unknown'),
                    'username' => $memberDisplayOf($message->member ?? null, $author),
                    'target_id' => $messageId,
                    'target_type' => 'message',
                    'target_name' => "#{$channelName}",
                    'new_value' => $summaryText,
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'message_id' => $messageId,
                        'discord_message_id' => $messageId,
                        'author_username' => (string) ($author?->username ?? ''),
                        'author_avatar' => $authorAvatarOf($author),
                        'attachments' => $attachments,
                        'stickers' => $stickers,
                        'reply_to_message_id' => isset($message->message_reference->message_id) ? (string) $message->message_reference->message_id : null,
                        'jump_url' => ($channelId !== '' && $messageId !== '') ? "https://discord.com/channels/{$guildId}/{$channelId}/{$messageId}" : null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::MESSAGE_REACTION_ADD, function ($reaction, Discord $discord) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf, $authorAvatarOf) {
            try {
                $guildId = (string) ($reaction->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $user = $reaction->member?->user ?? ($reaction->user ?? null);
                if ($user && ($user->bot ?? false)) {
                    return;
                }
                $channelId = (string) ($reaction->channel_id ?? '');
                $channelName = $channelNameOf($discord, $guildId, $channelId);
                $messageId = (string) ($reaction->message_id ?? '');
                $emojiName = (string) ($reaction->emoji?->name ?? 'emoji');
                $emojiId = (string) ($reaction->emoji?->id ?? '');
                $emojiLabel = $emojiId !== '' ? ":{$emojiName}:" : $emojiName;

                $record($guildId, [
                    'action' => 'SERVER_REACTION_ADDED',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($reaction->user_id ?? $user?->id ?? 'unknown'),
                    'username' => $memberDisplayOf($reaction->member ?? null, $user),
                    'target_id' => $messageId,
                    'target_type' => 'message',
                    'target_name' => "#{$channelName}",
                    'new_value' => $emojiLabel,
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'message_id' => $messageId,
                        'emoji' => $emojiName,
                        'emoji_id' => $emojiId !== '' ? $emojiId : null,
                        'author_username' => (string) ($user?->username ?? ''),
                        'author_avatar' => $authorAvatarOf($user),
                        'jump_url' => ($channelId !== '' && $messageId !== '') ? "https://discord.com/channels/{$guildId}/{$channelId}/{$messageId}" : null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::MESSAGE_REACTION_REMOVE, function ($reaction, Discord $discord) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf, $authorAvatarOf) {
            try {
                $guildId = (string) ($reaction->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $user = $reaction->member?->user ?? ($reaction->user ?? null);
                if ($user && ($user->bot ?? false)) {
                    return;
                }
                $channelId = (string) ($reaction->channel_id ?? '');
                $channelName = $channelNameOf($discord, $guildId, $channelId);
                $messageId = (string) ($reaction->message_id ?? '');
                $emojiName = (string) ($reaction->emoji?->name ?? 'emoji');
                $emojiId = (string) ($reaction->emoji?->id ?? '');
                $emojiLabel = $emojiId !== '' ? ":{$emojiName}:" : $emojiName;

                $record($guildId, [
                    'action' => 'SERVER_REACTION_REMOVED',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($reaction->user_id ?? $user?->id ?? 'unknown'),
                    'username' => $memberDisplayOf($reaction->member ?? null, $user),
                    'target_id' => $messageId,
                    'target_type' => 'message',
                    'target_name' => "#{$channelName}",
                    'old_value' => $emojiLabel,
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'message_id' => $messageId,
                        'emoji' => $emojiName,
                        'emoji_id' => $emojiId !== '' ? $emojiId : null,
                        'author_username' => (string) ($user?->username ?? ''),
                        'author_avatar' => $authorAvatarOf($user),
                        'jump_url' => ($channelId !== '' && $messageId !== '') ? "https://discord.com/channels/{$guildId}/{$channelId}/{$messageId}" : null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::MESSAGE_UPDATE, function ($message, Discord $discord, $oldMessage = null) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf, $authorAvatarOf) {
            try {
                $guildId = (string) ($message->guild_id ?? ($oldMessage->guild_id ?? ''));
                if ($guildId === '') {
                    return;
                }
                $author = $message->author ?? ($oldMessage->author ?? null);
                if ($author && ($author->bot ?? false)) {
                    return;
                }
                $oldContent = isset($oldMessage->content) ? (string) $oldMessage->content : null;
                $newContent = isset($message->content) ? (string) $message->content : null;
                if ($oldContent === $newContent) {
                    return; // Embed unfurl or non-content update
                }

                $channelId = (string) ($message->channel_id ?? ($oldMessage->channel_id ?? ''));
                $channelName = $channelNameOf($discord, $guildId, $channelId);
                $messageId = (string) ($message->id ?? ($oldMessage->id ?? ''));

                $record($guildId, [
                    'action' => 'SERVER_MESSAGE_EDITED',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($author?->id ?? 'unknown'),
                    'username' => $memberDisplayOf($message->member ?? null, $author),
                    'target_id' => $messageId,
                    'target_type' => 'message',
                    'target_name' => "#{$channelName}",
                    'old_value' => $oldContent ?? '(uncached message before bot restart)',
                    'new_value' => $newContent ?? '',
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'message_id' => $messageId,
                        'author_username' => (string) ($author?->username ?? ''),
                        'author_avatar' => $authorAvatarOf($author),
                        'jump_url' => ($channelId !== '' && $messageId !== '') ? "https://discord.com/channels/{$guildId}/{$channelId}/{$messageId}" : null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::MESSAGE_DELETE, function ($message, Discord $discord) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf, $authorAvatarOf) {
            try {
                $guildId = (string) ($message->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $author = $message->author ?? null;
                if ($author && ($author->bot ?? false)) {
                    return;
                }

                $channelId = (string) ($message->channel_id ?? '');
                $channelName = $channelNameOf($discord, $guildId, $channelId);
                $messageId = (string) ($message->id ?? '');

                $attachments = [];
                if (isset($message->attachments) && is_iterable($message->attachments)) {
                    foreach ($message->attachments as $att) {
                        $attachments[] = [
                            'filename' => (string) ($att->filename ?? ''),
                            'url' => (string) ($att->url ?? ''),
                        ];
                    }
                }

                $content = isset($message->content) && $message->content !== ''
                    ? (string) $message->content
                    : '(uncached message before bot restart)';

                $record($guildId, [
                    'action' => 'SERVER_MESSAGE_DELETED',
                    'action_category' => 'CHAT',
                    'user_id' => (string) ($author?->id ?? 'unknown'),
                    'username' => $author ? $memberDisplayOf($message->member ?? null, $author) : 'Unknown Author',
                    'target_id' => $messageId,
                    'target_type' => 'message',
                    'target_name' => "#{$channelName}",
                    'old_value' => $content,
                    'new_value' => null,
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'message_id' => $messageId,
                        'author_username' => (string) ($author?->username ?? ''),
                        'author_avatar' => $authorAvatarOf($author),
                        'attachments' => $attachments,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::MESSAGE_DELETE_BULK, function ($messages, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $ids = [];
                $guildId = '';
                $channelId = '';
                if (is_iterable($messages)) {
                    foreach ($messages as $m) {
                        if ($guildId === '' && !empty($m->guild_id)) {
                            $guildId = (string) $m->guild_id;
                        }
                        if ($channelId === '' && !empty($m->channel_id)) {
                            $channelId = (string) $m->channel_id;
                        }
                        if (!empty($m->id)) {
                            $ids[] = (string) $m->id;
                        }
                    }
                }
                if ($guildId === '' || count($ids) === 0) {
                    return;
                }
                $channelName = $channelNameOf($discord, $guildId, $channelId);

                $record($guildId, [
                    'action' => 'SERVER_MESSAGES_BULK_DELETED',
                    'action_category' => 'CHAT',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $channelId,
                    'target_type' => 'channel',
                    'target_name' => "#{$channelName}",
                    'old_value' => count($ids) . ' messages',
                    'new_value' => 'PURGED',
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'deleted_count' => count($ids),
                        'message_ids' => array_slice($ids, 0, 50),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::CHANNEL_PINS_UPDATE, function ($pins, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $guildId = (string) ($pins->guild_id ?? '');
                $channelId = (string) ($pins->channel_id ?? '');
                if ($guildId === '' || $channelId === '') {
                    return;
                }
                $channelName = $channelNameOf($discord, $guildId, $channelId);

                $record($guildId, [
                    'action' => 'SERVER_CHANNEL_PINS_UPDATED',
                    'action_category' => 'CHAT',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $channelId,
                    'target_type' => 'channel',
                    'target_name' => "#{$channelName}",
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $channelId,
                        'channel_name' => $channelName,
                        'last_pin_timestamp' => $pins->last_pin_timestamp ?? null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 2. MEMBER & MODERATION EVENTS ───────────────────────────────────
        $discord->on(Event::GUILD_MEMBER_ADD, function ($member, Discord $discord) use ($record, $guildNameOf, $memberDisplayOf) {
            try {
                $guildId = (string) ($member->guild_id ?? '');
                $user = $member->user ?? null;
                $userId = (string) ($user?->id ?? $member->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }

                $record($guildId, [
                    'action' => 'SERVER_MEMBER_JOINED',
                    'action_category' => 'MEMBERS',
                    'user_id' => $userId,
                    'username' => $memberDisplayOf($member, $user),
                    'target_id' => $userId,
                    'target_type' => 'member',
                    'target_name' => (string) ($user?->username ?? $userId),
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'is_bot' => (bool) ($user?->bot ?? false),
                        'account_created_at' => DiscordAuditActionMap::snowflakeToIso8601($userId),
                        'member_count' => (int) ($member->guild?->member_count ?? 0),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_MEMBER_REMOVE, function ($member, Discord $discord) use ($record, $guildNameOf, $memberDisplayOf) {
            try {
                $guildId = (string) ($member->guild_id ?? '');
                $user = $member->user ?? null;
                $userId = (string) ($user?->id ?? $member->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }

                $roleNames = [];
                if (isset($member->roles) && is_iterable($member->roles)) {
                    foreach ($member->roles as $role) {
                        $roleNames[] = (string) ($role->name ?? $role->id ?? '');
                    }
                }

                $record($guildId, [
                    'action' => 'SERVER_MEMBER_LEFT',
                    'action_category' => 'MEMBERS',
                    'user_id' => $userId,
                    'username' => $memberDisplayOf($member, $user),
                    'target_id' => $userId,
                    'target_type' => 'member',
                    'target_name' => (string) ($user?->username ?? $userId),
                    'old_value' => count($roleNames) > 0 ? ['roles' => array_values(array_filter($roleNames))] : null,
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'is_bot' => (bool) ($user?->bot ?? false),
                        'member_count' => (int) ($member->guild?->member_count ?? 0),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_MEMBER_UPDATE, function ($member, Discord $discord, $oldMember = null) use ($record, $guildNameOf, $memberDisplayOf) {
            try {
                if (!$oldMember) {
                    return;
                }
                $guildId = (string) ($member->guild_id ?? '');
                $user = $member->user ?? null;
                $userId = (string) ($user?->id ?? $member->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }
                $guildName = $guildNameOf($discord, $guildId);
                $display = $memberDisplayOf($member, $user);

                // Nickname change
                $oldNick = $oldMember->nick ?? null;
                $newNick = $member->nick ?? null;
                if ($oldNick !== $newNick) {
                    $record($guildId, [
                        'action' => 'SERVER_MEMBER_NICKNAME_CHANGED',
                        'action_category' => 'MEMBERS',
                        'user_id' => $userId,
                        'username' => $display,
                        'target_id' => $userId,
                        'target_type' => 'member',
                        'target_name' => (string) ($user?->username ?? $userId),
                        'old_value' => $oldNick ?: '(none)',
                        'new_value' => $newNick ?: '(cleared)',
                        'status' => 'success',
                        'details' => ['guild_name' => $guildName],
                    ]);
                }

                // Timeout change
                $oldTimeout = isset($oldMember->communication_disabled_until) ? (string) $oldMember->communication_disabled_until : null;
                $newTimeout = isset($member->communication_disabled_until) ? (string) $member->communication_disabled_until : null;
                if ($oldTimeout !== $newTimeout) {
                    $record($guildId, [
                        'action' => 'SERVER_MEMBER_TIMEOUT_UPDATED',
                        'action_category' => 'MODERATION',
                        'user_id' => $userId,
                        'username' => $display,
                        'target_id' => $userId,
                        'target_type' => 'member',
                        'target_name' => (string) ($user?->username ?? $userId),
                        'old_value' => $oldTimeout ?: 'None',
                        'new_value' => $newTimeout ?: 'Cleared',
                        'status' => $newTimeout ? 'warning' : 'success',
                        'details' => ['guild_name' => $guildName],
                    ]);
                }

                // Boost change
                $oldBoost = !empty($oldMember->premium_since) ? (string) $oldMember->premium_since : null;
                $newBoost = !empty($member->premium_since) ? (string) $member->premium_since : null;
                if ($oldBoost !== $newBoost) {
                    $record($guildId, [
                        'action' => 'SERVER_MEMBER_BOOST_UPDATED',
                        'action_category' => 'MEMBERS',
                        'user_id' => $userId,
                        'username' => $display,
                        'target_id' => $userId,
                        'target_type' => 'member',
                        'target_name' => (string) ($user?->username ?? $userId),
                        'old_value' => $oldBoost ? 'Boosting' : 'Not Boosting',
                        'new_value' => $newBoost ? 'Boosting' : 'Boost Ended',
                        'status' => 'success',
                        'details' => ['guild_name' => $guildName],
                    ]);
                }

                // Role diff
                $oldRoles = method_exists($oldMember->roles ?? null, 'toArray') ? array_keys($oldMember->roles->toArray()) : [];
                $newRoles = method_exists($member->roles ?? null, 'toArray') ? array_keys($member->roles->toArray()) : [];
                $added = array_values(array_diff(array_map('strval', $newRoles), array_map('strval', $oldRoles)));
                $removed = array_values(array_diff(array_map('strval', $oldRoles), array_map('strval', $newRoles)));

                if (count($added) > 0 || count($removed) > 0) {
                    $guild = $member->guild;
                    $resolveRole = static fn (string $rid): string => (string) ($guild?->roles?->get('id', $rid)?->name ?? $rid);
                    $addedNames = array_map($resolveRole, $added);
                    $removedNames = array_map($resolveRole, $removed);

                    $record($guildId, [
                        'action' => 'SERVER_MEMBER_ROLES_UPDATED',
                        'action_category' => 'ROLES',
                        'user_id' => $userId,
                        'username' => $display,
                        'target_id' => $userId,
                        'target_type' => 'member',
                        'target_name' => (string) ($user?->username ?? $userId),
                        'old_value' => count($removedNames) > 0 ? ['roles_removed' => $removedNames] : null,
                        'new_value' => count($addedNames) > 0 ? ['roles_added' => $addedNames] : null,
                        'status' => 'success',
                        'details' => [
                            'guild_name' => $guildName,
                            'added_roles' => $addedNames,
                            'removed_roles' => $removedNames,
                        ],
                    ]);
                }
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_BAN_ADD, function ($ban, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($ban->guild_id ?? '');
                $user = $ban->user ?? null;
                $userId = (string) ($user?->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }

                $record($guildId, [
                    'action' => 'SERVER_MEMBER_BANNED',
                    'action_category' => 'MODERATION',
                    'user_id' => 'discord',
                    'username' => 'Server Moderator',
                    'target_id' => $userId,
                    'target_type' => 'member',
                    'target_name' => (string) ($user?->username ?? $userId),
                    'new_value' => 'BANNED',
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'reason' => $ban->reason ?? null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_BAN_REMOVE, function ($ban, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($ban->guild_id ?? '');
                $user = $ban->user ?? null;
                $userId = (string) ($user?->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }

                $record($guildId, [
                    'action' => 'SERVER_MEMBER_UNBANNED',
                    'action_category' => 'MODERATION',
                    'user_id' => 'discord',
                    'username' => 'Server Moderator',
                    'target_id' => $userId,
                    'target_type' => 'member',
                    'target_name' => (string) ($user?->username ?? $userId),
                    'old_value' => 'BANNED',
                    'new_value' => 'UNBANNED',
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 3. VOICE STATE EVENTS ───────────────────────────────────────────
        $discord->on(Event::VOICE_STATE_UPDATE, function ($state, Discord $discord, $oldState = null) use ($record, $guildNameOf, $channelNameOf, $memberDisplayOf) {
            try {
                $member = $state->member ?? null;
                $user = $member?->user ?? null;
                if ($user && ($user->bot ?? false)) {
                    return;
                }
                $guildId = (string) ($state->guild_id ?? '');
                $userId = (string) ($state->user_id ?? $user?->id ?? '');
                if ($guildId === '' || $userId === '') {
                    return;
                }

                $guildName = $guildNameOf($discord, $guildId);
                $display = $memberDisplayOf($member, $user);
                $oldChId = (string) ($oldState?->channel_id ?? '');
                $newChId = (string) ($state->channel_id ?? '');

                if ($oldChId !== $newChId) {
                    if ($oldChId === '' && $newChId !== '') {
                        $newName = $channelNameOf($discord, $guildId, $newChId);
                        $record($guildId, [
                            'action' => 'SERVER_VOICE_JOINED',
                            'action_category' => 'VOICE',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $newChId,
                            'target_type' => 'voice_channel',
                            'target_name' => "#{$newName}",
                            'new_value' => "#{$newName}",
                            'status' => 'success',
                            'details' => ['guild_name' => $guildName, 'channel_id' => $newChId, 'channel_name' => $newName],
                        ]);
                    } elseif ($oldChId !== '' && $newChId === '') {
                        $oldName = $channelNameOf($discord, $guildId, $oldChId);
                        $record($guildId, [
                            'action' => 'SERVER_VOICE_LEFT',
                            'action_category' => 'VOICE',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $oldChId,
                            'target_type' => 'voice_channel',
                            'target_name' => "#{$oldName}",
                            'old_value' => "#{$oldName}",
                            'status' => 'success',
                            'details' => ['guild_name' => $guildName, 'channel_id' => $oldChId, 'channel_name' => $oldName],
                        ]);
                    } else {
                        $oldName = $channelNameOf($discord, $guildId, $oldChId);
                        $newName = $channelNameOf($discord, $guildId, $newChId);
                        $record($guildId, [
                            'action' => 'SERVER_VOICE_MOVED',
                            'action_category' => 'VOICE',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $newChId,
                            'target_type' => 'voice_channel',
                            'target_name' => "#{$oldName} → #{$newName}",
                            'old_value' => "#{$oldName}",
                            'new_value' => "#{$newName}",
                            'status' => 'success',
                            'details' => ['guild_name' => $guildName, 'old_channel_id' => $oldChId, 'new_channel_id' => $newChId],
                        ]);
                    }
                }

                // Server mute / deaf moderation + Stream / Camera toggles
                if ($oldState) {
                    $oldMod = ['server_mute' => (bool) ($oldState->mute ?? false), 'server_deaf' => (bool) ($oldState->deaf ?? false)];
                    $newMod = ['server_mute' => (bool) ($state->mute ?? false), 'server_deaf' => (bool) ($state->deaf ?? false)];
                    if ($oldMod !== $newMod) {
                        $record($guildId, [
                            'action' => 'SERVER_VOICE_MODERATION_UPDATED',
                            'action_category' => 'MODERATION',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $userId,
                            'target_type' => 'member',
                            'target_name' => $display,
                            'old_value' => $oldMod,
                            'new_value' => $newMod,
                            'status' => ($newMod['server_mute'] || $newMod['server_deaf']) ? 'warning' : 'success',
                            'details' => ['guild_name' => $guildName, 'channel_id' => $newChId ?: $oldChId],
                        ]);
                    }

                    $activeChId = $newChId ?: $oldChId;
                    $activeChName = $activeChId !== '' ? $channelNameOf($discord, $guildId, $activeChId) : 'voice';

                    $oldStream = (bool) ($oldState->self_stream ?? false);
                    $newStream = (bool) ($state->self_stream ?? false);
                    if ($oldStream !== $newStream) {
                        $record($guildId, [
                            'action' => $newStream ? 'SERVER_VOICE_STREAM_STARTED' : 'SERVER_VOICE_STREAM_STOPPED',
                            'action_category' => 'VOICE',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $activeChId,
                            'target_type' => 'voice_channel',
                            'target_name' => "#{$activeChName}",
                            'old_value' => $oldStream ? 'Streaming' : 'Off',
                            'new_value' => $newStream ? 'Streaming' : 'Off',
                            'status' => 'success',
                            'details' => ['guild_name' => $guildName, 'channel_id' => $activeChId, 'channel_name' => $activeChName],
                        ]);
                    }

                    $oldVideo = (bool) ($oldState->self_video ?? false);
                    $newVideo = (bool) ($state->self_video ?? false);
                    if ($oldVideo !== $newVideo) {
                        $record($guildId, [
                            'action' => $newVideo ? 'SERVER_VOICE_VIDEO_STARTED' : 'SERVER_VOICE_VIDEO_STOPPED',
                            'action_category' => 'VOICE',
                            'user_id' => $userId,
                            'username' => $display,
                            'target_id' => $activeChId,
                            'target_type' => 'voice_channel',
                            'target_name' => "#{$activeChName}",
                            'old_value' => $oldVideo ? 'Camera On' : 'Camera Off',
                            'new_value' => $newVideo ? 'Camera On' : 'Camera Off',
                            'status' => 'success',
                            'details' => ['guild_name' => $guildName, 'channel_id' => $activeChId, 'channel_name' => $activeChName],
                        ]);
                    }
                }
            } catch (\Throwable) {
            }
        });

        // ─── 4. CHANNEL & THREAD EVENTS ──────────────────────────────────────
        $discord->on(Event::CHANNEL_CREATE, function ($channel, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($channel->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_CHANNEL_CREATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($channel->id ?? ''),
                    'target_type' => 'channel',
                    'target_name' => '#' . ($channel->name ?? $channel->id ?? ''),
                    'new_value' => ['name' => $channel->name ?? null, 'type' => $channel->type ?? null],
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId), 'channel_id' => (string) ($channel->id ?? '')],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::CHANNEL_DELETE, function ($channel, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($channel->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_CHANNEL_DELETED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($channel->id ?? ''),
                    'target_type' => 'channel',
                    'target_name' => '#' . ($channel->name ?? $channel->id ?? ''),
                    'old_value' => ['name' => $channel->name ?? null, 'type' => $channel->type ?? null],
                    'status' => 'warning',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId), 'channel_id' => (string) ($channel->id ?? '')],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::CHANNEL_UPDATE, function ($channel, Discord $discord, $oldChannel = null) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($channel->guild_id ?? '');
                if ($guildId === '' || !$oldChannel) {
                    return;
                }
                $diff = self::buildChannelDiff(
                    [
                        'name' => $oldChannel->name ?? null,
                        'topic' => $oldChannel->topic ?? null,
                        'rate_limit_per_user' => $oldChannel->rate_limit_per_user ?? null,
                        'nsfw' => $oldChannel->nsfw ?? null,
                        'parent_id' => $oldChannel->parent_id ?? null,
                        'bitrate' => $oldChannel->bitrate ?? null,
                        'user_limit' => $oldChannel->user_limit ?? null,
                    ],
                    [
                        'name' => $channel->name ?? null,
                        'topic' => $channel->topic ?? null,
                        'rate_limit_per_user' => $channel->rate_limit_per_user ?? null,
                        'nsfw' => $channel->nsfw ?? null,
                        'parent_id' => $channel->parent_id ?? null,
                        'bitrate' => $channel->bitrate ?? null,
                        'user_limit' => $channel->user_limit ?? null,
                    ]
                );
                if (!$diff) {
                    return;
                }

                $record($guildId, [
                    'action' => 'SERVER_CHANNEL_UPDATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($channel->id ?? ''),
                    'target_type' => 'channel',
                    'target_name' => '#' . ($channel->name ?? $channel->id ?? ''),
                    'old_value' => $diff['old'],
                    'new_value' => $diff['new'],
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId), 'channel_id' => (string) ($channel->id ?? '')],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::THREAD_CREATE, function ($thread, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($thread->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_THREAD_CREATED',
                    'action_category' => 'DISCORD',
                    'user_id' => (string) ($thread->owner_id ?? 'discord'),
                    'username' => 'Discord Server',
                    'target_id' => (string) ($thread->id ?? ''),
                    'target_type' => 'thread',
                    'target_name' => '#' . ($thread->name ?? $thread->id ?? ''),
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId), 'parent_id' => (string) ($thread->parent_id ?? '')],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::THREAD_UPDATE, function ($thread, Discord $discord, $oldThread = null) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($thread->guild_id ?? '');
                if ($guildId === '' || !$oldThread) {
                    return;
                }
                $diff = self::computeFieldDiff(
                    [
                        'name' => $oldThread->name ?? null,
                        'archived' => $oldThread->thread_metadata->archived ?? ($oldThread->archived ?? null),
                        'locked' => $oldThread->thread_metadata->locked ?? ($oldThread->locked ?? null),
                    ],
                    [
                        'name' => $thread->name ?? null,
                        'archived' => $thread->thread_metadata->archived ?? ($thread->archived ?? null),
                        'locked' => $thread->thread_metadata->locked ?? ($thread->locked ?? null),
                    ],
                    ['name', 'archived', 'locked']
                );
                if (!$diff) {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_THREAD_UPDATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($thread->id ?? ''),
                    'target_type' => 'thread',
                    'target_name' => '#' . ($thread->name ?? $thread->id ?? ''),
                    'old_value' => $diff['old'],
                    'new_value' => $diff['new'],
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::THREAD_DELETE, function ($thread, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($thread->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_THREAD_DELETED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($thread->id ?? ''),
                    'target_type' => 'thread',
                    'target_name' => '#' . ($thread->name ?? $thread->id ?? ''),
                    'status' => 'warning',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 5. ROLE EVENTS ──────────────────────────────────────────────────
        $discord->on(Event::GUILD_ROLE_CREATE, function ($role, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($role->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_ROLE_CREATED',
                    'action_category' => 'ROLES',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($role->id ?? ''),
                    'target_type' => 'role',
                    'target_name' => (string) ($role->name ?? $role->id ?? ''),
                    'new_value' => ['name' => $role->name ?? null, 'color' => $role->color ?? null],
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_ROLE_DELETE, function ($role, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($role->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_ROLE_DELETED',
                    'action_category' => 'ROLES',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($role->id ?? ''),
                    'target_type' => 'role',
                    'target_name' => (string) ($role->name ?? $role->id ?? ''),
                    'old_value' => ['name' => $role->name ?? null, 'color' => $role->color ?? null],
                    'status' => 'warning',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_ROLE_UPDATE, function ($role, Discord $discord, $oldRole = null) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($role->guild_id ?? '');
                if ($guildId === '' || !$oldRole) {
                    return;
                }
                $diff = self::buildRoleDiff(
                    [
                        'name' => $oldRole->name ?? null,
                        'color' => $oldRole->color ?? null,
                        'hoist' => $oldRole->hoist ?? null,
                        'mentionable' => $oldRole->mentionable ?? null,
                        'permissions' => isset($oldRole->permissions) ? (string) ($oldRole->permissions->bitwise ?? $oldRole->permissions) : null,
                    ],
                    [
                        'name' => $role->name ?? null,
                        'color' => $role->color ?? null,
                        'hoist' => $role->hoist ?? null,
                        'mentionable' => $role->mentionable ?? null,
                        'permissions' => isset($role->permissions) ? (string) ($role->permissions->bitwise ?? $role->permissions) : null,
                    ]
                );
                if (!$diff) {
                    return;
                }

                $record($guildId, [
                    'action' => 'SERVER_ROLE_UPDATED',
                    'action_category' => 'ROLES',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($role->id ?? ''),
                    'target_type' => 'role',
                    'target_name' => (string) ($role->name ?? $role->id ?? ''),
                    'old_value' => $diff['old'],
                    'new_value' => $diff['new'],
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 6. INVITES, SERVER SETTINGS, EMOJIS, WEBHOOKS & AUTOMOD ─────────
        $discord->on(Event::INVITE_CREATE, function ($invite, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $guildId = (string) ($invite->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $chId = (string) ($invite->channel_id ?? '');
                $inviter = $invite->inviter ?? null;
                $record($guildId, [
                    'action' => 'SERVER_INVITE_CREATED',
                    'action_category' => 'INVITES',
                    'user_id' => (string) ($inviter?->id ?? 'discord'),
                    'username' => (string) ($inviter?->username ?? 'Discord Server'),
                    'target_id' => (string) ($invite->code ?? ''),
                    'target_type' => 'invite',
                    'target_name' => 'discord.gg/' . ($invite->code ?? ''),
                    'new_value' => [
                        'code' => $invite->code ?? null,
                        'max_uses' => $invite->max_uses ?? 0,
                        'max_age' => $invite->max_age ?? 0,
                        'temporary' => (bool) ($invite->temporary ?? false),
                    ],
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $chId,
                        'channel_name' => $channelNameOf($discord, $guildId, $chId),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::INVITE_DELETE, function ($invite, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $guildId = (string) ($invite->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $chId = (string) ($invite->channel_id ?? '');
                $record($guildId, [
                    'action' => 'SERVER_INVITE_DELETED',
                    'action_category' => 'INVITES',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => (string) ($invite->code ?? ''),
                    'target_type' => 'invite',
                    'target_name' => 'discord.gg/' . ($invite->code ?? ''),
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $chId,
                        'channel_name' => $channelNameOf($discord, $guildId, $chId),
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_UPDATE, function ($guild, Discord $discord, $oldGuild = null) use ($record) {
            try {
                $guildId = (string) ($guild->id ?? '');
                if ($guildId === '' || !$oldGuild) {
                    return;
                }
                $diff = self::buildGuildDiff(
                    [
                        'name' => $oldGuild->name ?? null,
                        'description' => $oldGuild->description ?? null,
                        'verification_level' => $oldGuild->verification_level ?? null,
                        'icon' => $oldGuild->icon ?? null,
                        'banner' => $oldGuild->banner ?? null,
                        'afk_channel_id' => $oldGuild->afk_channel_id ?? null,
                        'system_channel_id' => $oldGuild->system_channel_id ?? null,
                    ],
                    [
                        'name' => $guild->name ?? null,
                        'description' => $guild->description ?? null,
                        'verification_level' => $guild->verification_level ?? null,
                        'icon' => $guild->icon ?? null,
                        'banner' => $guild->banner ?? null,
                        'afk_channel_id' => $guild->afk_channel_id ?? null,
                        'system_channel_id' => $guild->system_channel_id ?? null,
                    ]
                );
                if (!$diff) {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_SETTINGS_UPDATED',
                    'action_category' => 'SYSTEM',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $guildId,
                    'target_type' => 'server',
                    'target_name' => (string) ($guild->name ?? $guildId),
                    'old_value' => $diff['old'],
                    'new_value' => $diff['new'],
                    'status' => 'success',
                    'details' => ['guild_name' => (string) ($guild->name ?? $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::GUILD_EMOJIS_UPDATE, function ($emojis, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($emojis->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_EMOJIS_UPDATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $guildId,
                    'target_type' => 'emoji',
                    'target_name' => $guildNameOf($discord, $guildId),
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::WEBHOOKS_UPDATE, function ($webhook, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $guildId = (string) ($webhook->guild_id ?? '');
                $chId = (string) ($webhook->channel_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $chName = $channelNameOf($discord, $guildId, $chId);
                $record($guildId, [
                    'action' => 'SERVER_WEBHOOKS_UPDATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $chId ?: $guildId,
                    'target_type' => 'webhook',
                    'target_name' => $chId !== '' ? "#{$chName}" : $guildNameOf($discord, $guildId),
                    'status' => 'success',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'channel_id' => $chId,
                        'channel_name' => $chName,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $discord->on(Event::AUTO_MODERATION_ACTION_EXECUTION, function ($execution, Discord $discord) use ($record, $guildNameOf, $channelNameOf) {
            try {
                $guildId = (string) ($execution->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $userId = (string) ($execution->user_id ?? 'unknown');
                $chId = (string) ($execution->channel_id ?? '');
                $record($guildId, [
                    'action' => 'SERVER_AUTOMOD_TRIGGERED',
                    'action_category' => 'MODERATION',
                    'user_id' => $userId,
                    'username' => 'AutoMod',
                    'target_id' => (string) ($execution->message_id ?? $userId),
                    'target_type' => 'automod',
                    'target_name' => $chId !== '' ? '#' . $channelNameOf($discord, $guildId, $chId) : $userId,
                    'old_value' => isset($execution->content) ? (string) $execution->content : null,
                    'new_value' => isset($execution->matched_keyword) ? "Matched: {$execution->matched_keyword}" : 'BLOCKED',
                    'status' => 'warning',
                    'details' => [
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'rule_id' => (string) ($execution->rule_id ?? ''),
                        'channel_id' => $chId,
                        'matched_keyword' => $execution->matched_keyword ?? null,
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 6b. SCHEDULED EVENTS, STAGE & STICKERS ──────────────────────────
        foreach ([
            Event::GUILD_SCHEDULED_EVENT_CREATE => ['SERVER_EVENT_CREATED', 'success'],
            Event::GUILD_SCHEDULED_EVENT_UPDATE => ['SERVER_EVENT_UPDATED', 'success'],
            Event::GUILD_SCHEDULED_EVENT_DELETE => ['SERVER_EVENT_DELETED', 'warning'],
        ] as $evConst => [$actionName, $status]) {
            $discord->on($evConst, function ($event, Discord $discord) use ($record, $guildNameOf, $actionName, $status) {
                try {
                    $guildId = (string) ($event->guild_id ?? '');
                    if ($guildId === '') {
                        return;
                    }
                    $record($guildId, [
                        'action' => $actionName,
                        'action_category' => 'DISCORD',
                        'user_id' => (string) ($event->creator_id ?? 'discord'),
                        'username' => 'Discord Server',
                        'target_id' => (string) ($event->id ?? ''),
                        'target_type' => 'event',
                        'target_name' => (string) ($event->name ?? $event->id ?? 'Event'),
                        'status' => $status,
                        'details' => [
                            'guild_name' => $guildNameOf($discord, $guildId),
                            'scheduled_start_time' => $event->scheduled_start_time ?? null,
                            'description' => isset($event->description) ? mb_substr((string) $event->description, 0, 250) : null,
                        ],
                    ]);
                } catch (\Throwable) {
                }
            });
        }

        foreach ([
            Event::STAGE_INSTANCE_CREATE => ['SERVER_STAGE_STARTED', 'success'],
            Event::STAGE_INSTANCE_DELETE => ['SERVER_STAGE_ENDED', 'warning'],
        ] as $stConst => [$actionName, $status]) {
            $discord->on($stConst, function ($stage, Discord $discord) use ($record, $guildNameOf, $channelNameOf, $actionName, $status) {
                try {
                    $guildId = (string) ($stage->guild_id ?? '');
                    if ($guildId === '') {
                        return;
                    }
                    $chId = (string) ($stage->channel_id ?? '');
                    $record($guildId, [
                        'action' => $actionName,
                        'action_category' => 'VOICE',
                        'user_id' => 'discord',
                        'username' => 'Discord Server',
                        'target_id' => (string) ($stage->id ?? $chId),
                        'target_type' => 'stage',
                        'target_name' => (string) ($stage->topic ?? ($chId !== '' ? '#' . $channelNameOf($discord, $guildId, $chId) : 'Stage')),
                        'status' => $status,
                        'details' => ['guild_name' => $guildNameOf($discord, $guildId), 'channel_id' => $chId],
                    ]);
                } catch (\Throwable) {
                }
            });
        }

        $discord->on(Event::GUILD_STICKERS_UPDATE, function ($stickers, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($stickers->guild_id ?? '');
                if ($guildId === '') {
                    return;
                }
                $record($guildId, [
                    'action' => 'SERVER_STICKERS_UPDATED',
                    'action_category' => 'DISCORD',
                    'user_id' => 'discord',
                    'username' => 'Discord Server',
                    'target_id' => $guildId,
                    'target_type' => 'sticker',
                    'target_name' => $guildNameOf($discord, $guildId),
                    'status' => 'success',
                    'details' => ['guild_name' => $guildNameOf($discord, $guildId)],
                ]);
            } catch (\Throwable) {
            }
        });

        // ─── 7. REAL-TIME NATIVE DISCORD AUDIT LOG (WITH EXACT MODERATOR!) ───
        $discord->on(Event::GUILD_AUDIT_LOG_ENTRY_CREATE, function ($entry, Discord $discord) use ($record, $guildNameOf) {
            try {
                $guildId = (string) ($entry->guild_id ?? '');
                $entryId = (string) ($entry->id ?? '');
                if ($guildId === '' || $entryId === '') {
                    return;
                }

                // Skip duplicates if already saved
                $exists = AuditLog::withoutGlobalScope('departemen')
                    ->whereRaw("details->>'discord_audit_entry_id' = ?", [$entryId])
                    ->exists();
                if ($exists) {
                    return;
                }

                $code = (int) ($entry->action_type ?? 0);
                $meta = DiscordAuditActionMap::describe($code);
                $executorId = (string) ($entry->user_id ?? 'discord');
                $executorUser = $executorId !== 'discord' ? $discord->users->get('id', $executorId) : null;
                $executorName = (string) ($executorUser?->global_name ?? $executorUser?->username ?? ($executorId !== 'discord' ? "User {$executorId}" : 'Discord System'));

                $rawChanges = [];
                if (isset($entry->changes) && is_iterable($entry->changes)) {
                    foreach ($entry->changes as $c) {
                        $rawChanges[] = is_object($c) ? (array) $c : $c;
                    }
                } elseif (is_array($entry->changes ?? null)) {
                    $rawChanges = $entry->changes;
                }
                $summary = DiscordAuditActionMap::summarizeChanges($rawChanges);

                $targetId = isset($entry->target_id) && $entry->target_id !== null ? (string) $entry->target_id : null;
                $targetUser = ($targetId && $meta['target_type'] === 'member') ? $discord->users->get('id', $targetId) : null;
                $targetName = $targetUser
                    ? (string) ($targetUser->global_name ?? $targetUser->username)
                    : $targetId;

                $record($guildId, [
                    'action' => $meta['action'],
                    'action_category' => $meta['category'],
                    'user_id' => $executorId,
                    'username' => $executorName,
                    'target_id' => $targetId,
                    'target_type' => $meta['target_type'],
                    'target_name' => $targetName,
                    'old_value' => $summary['old_value'],
                    'new_value' => $summary['new_value'],
                    'status' => $meta['status'],
                    'created_at' => DiscordAuditActionMap::snowflakeToIso8601($entryId),
                    'details' => [
                        'discord_audit_entry_id' => $entryId,
                        'action_type' => $code,
                        'label_id' => $meta['label_id'],
                        'label_en' => $meta['label_en'],
                        'guild_name' => $guildNameOf($discord, $guildId),
                        'reason' => isset($entry->reason) && $entry->reason !== '' ? (string) $entry->reason : null,
                        'changes' => $summary['formatted_changes'],
                        'options' => is_object($entry->options ?? null) ? (array) $entry->options : (is_array($entry->options ?? null) ? $entry->options : []),
                        'synced_via' => 'gateway_audit_log_entry_create',
                    ],
                ]);
            } catch (\Throwable) {
            }
        });

        $emit('🛡️ DiscordServerLogger active (Chat, Reactions, Voice/Stream, Members, Moderation, Channels, Roles, Invites, Events & Native Audit Log).');
    }
}
