<?php

namespace App\Services\Discord;

use Carbon\Carbon;

class DiscordAuditActionMap
{
    /**
     * Discord API v10 Audit Log action_type catalog.
     *
     * @var array<int, array{action:string,category:string,target_type:string,status:string,label_id:string,label_en:string}>
     */
    private const ACTION_MAP = [
        1 => ['action' => 'GUILD_UPDATE', 'category' => 'SYSTEM', 'target_type' => 'server', 'status' => 'success', 'label_id' => 'Pengaturan Server Diubah', 'label_en' => 'Server Settings Updated'],

        10 => ['action' => 'CHANNEL_CREATE', 'category' => 'DISCORD', 'target_type' => 'channel', 'status' => 'success', 'label_id' => 'Channel Dibuat', 'label_en' => 'Channel Created'],
        11 => ['action' => 'CHANNEL_UPDATE', 'category' => 'DISCORD', 'target_type' => 'channel', 'status' => 'success', 'label_id' => 'Channel Diubah', 'label_en' => 'Channel Updated'],
        12 => ['action' => 'CHANNEL_DELETE', 'category' => 'DISCORD', 'target_type' => 'channel', 'status' => 'warning', 'label_id' => 'Channel Dihapus', 'label_en' => 'Channel Deleted'],
        13 => ['action' => 'CHANNEL_OVERWRITE_CREATE', 'category' => 'DISCORD', 'target_type' => 'channel_permission', 'status' => 'success', 'label_id' => 'Izin Channel Ditambah', 'label_en' => 'Channel Permission Created'],
        14 => ['action' => 'CHANNEL_OVERWRITE_UPDATE', 'category' => 'DISCORD', 'target_type' => 'channel_permission', 'status' => 'success', 'label_id' => 'Izin Channel Diubah', 'label_en' => 'Channel Permission Updated'],
        15 => ['action' => 'CHANNEL_OVERWRITE_DELETE', 'category' => 'DISCORD', 'target_type' => 'channel_permission', 'status' => 'warning', 'label_id' => 'Izin Channel Dihapus', 'label_en' => 'Channel Permission Deleted'],

        20 => ['action' => 'MEMBER_KICK', 'category' => 'MODERATION', 'target_type' => 'member', 'status' => 'warning', 'label_id' => 'Member Di-Kick', 'label_en' => 'Member Kicked'],
        21 => ['action' => 'MEMBER_PRUNE', 'category' => 'MODERATION', 'target_type' => 'member', 'status' => 'warning', 'label_id' => 'Member Di-Prune', 'label_en' => 'Members Pruned'],
        22 => ['action' => 'MEMBER_BAN_ADD', 'category' => 'MODERATION', 'target_type' => 'member', 'status' => 'warning', 'label_id' => 'Member Di-Ban', 'label_en' => 'Member Banned'],
        23 => ['action' => 'MEMBER_BAN_REMOVE', 'category' => 'MODERATION', 'target_type' => 'member', 'status' => 'success', 'label_id' => 'Ban Member Dicabut', 'label_en' => 'Member Unbanned'],
        24 => ['action' => 'MEMBER_UPDATE', 'category' => 'MEMBERS', 'target_type' => 'member', 'status' => 'success', 'label_id' => 'Member Diperbarui', 'label_en' => 'Member Updated'],
        25 => ['action' => 'MEMBER_ROLE_UPDATE', 'category' => 'ROLES', 'target_type' => 'member', 'status' => 'success', 'label_id' => 'Role Member Diubah', 'label_en' => 'Member Roles Updated'],
        26 => ['action' => 'MEMBER_MOVE', 'category' => 'VOICE', 'target_type' => 'member', 'status' => 'success', 'label_id' => 'Member Dipindah Voice', 'label_en' => 'Member Moved in Voice'],
        27 => ['action' => 'MEMBER_DISCONNECT', 'category' => 'VOICE', 'target_type' => 'member', 'status' => 'warning', 'label_id' => 'Member Diputus Voice', 'label_en' => 'Member Disconnected from Voice'],
        28 => ['action' => 'BOT_ADD', 'category' => 'BOT', 'target_type' => 'bot', 'status' => 'success', 'label_id' => 'Bot Ditambahkan', 'label_en' => 'Bot Added'],

        30 => ['action' => 'ROLE_CREATE', 'category' => 'ROLES', 'target_type' => 'role', 'status' => 'success', 'label_id' => 'Role Dibuat', 'label_en' => 'Role Created'],
        31 => ['action' => 'ROLE_UPDATE', 'category' => 'ROLES', 'target_type' => 'role', 'status' => 'success', 'label_id' => 'Role Diubah', 'label_en' => 'Role Updated'],
        32 => ['action' => 'ROLE_DELETE', 'category' => 'ROLES', 'target_type' => 'role', 'status' => 'warning', 'label_id' => 'Role Dihapus', 'label_en' => 'Role Deleted'],

        40 => ['action' => 'INVITE_CREATE', 'category' => 'INVITES', 'target_type' => 'invite', 'status' => 'success', 'label_id' => 'Invite Dibuat', 'label_en' => 'Invite Created'],
        41 => ['action' => 'INVITE_UPDATE', 'category' => 'INVITES', 'target_type' => 'invite', 'status' => 'success', 'label_id' => 'Invite Diubah', 'label_en' => 'Invite Updated'],
        42 => ['action' => 'INVITE_DELETE', 'category' => 'INVITES', 'target_type' => 'invite', 'status' => 'warning', 'label_id' => 'Invite Dihapus', 'label_en' => 'Invite Deleted'],

        50 => ['action' => 'WEBHOOK_CREATE', 'category' => 'DISCORD', 'target_type' => 'webhook', 'status' => 'success', 'label_id' => 'Webhook Dibuat', 'label_en' => 'Webhook Created'],
        51 => ['action' => 'WEBHOOK_UPDATE', 'category' => 'DISCORD', 'target_type' => 'webhook', 'status' => 'success', 'label_id' => 'Webhook Diubah', 'label_en' => 'Webhook Updated'],
        52 => ['action' => 'WEBHOOK_DELETE', 'category' => 'DISCORD', 'target_type' => 'webhook', 'status' => 'warning', 'label_id' => 'Webhook Dihapus', 'label_en' => 'Webhook Deleted'],

        60 => ['action' => 'EMOJI_CREATE', 'category' => 'DISCORD', 'target_type' => 'emoji', 'status' => 'success', 'label_id' => 'Emoji Dibuat', 'label_en' => 'Emoji Created'],
        61 => ['action' => 'EMOJI_UPDATE', 'category' => 'DISCORD', 'target_type' => 'emoji', 'status' => 'success', 'label_id' => 'Emoji Diubah', 'label_en' => 'Emoji Updated'],
        62 => ['action' => 'EMOJI_DELETE', 'category' => 'DISCORD', 'target_type' => 'emoji', 'status' => 'warning', 'label_id' => 'Emoji Dihapus', 'label_en' => 'Emoji Deleted'],

        72 => ['action' => 'MESSAGE_DELETE', 'category' => 'DISCORD', 'target_type' => 'message', 'status' => 'warning', 'label_id' => 'Pesan Dihapus', 'label_en' => 'Message Deleted'],
        73 => ['action' => 'MESSAGE_BULK_DELETE', 'category' => 'DISCORD', 'target_type' => 'message', 'status' => 'warning', 'label_id' => 'Pesan Dihapus Massal', 'label_en' => 'Messages Bulk Deleted'],
        74 => ['action' => 'MESSAGE_PIN', 'category' => 'DISCORD', 'target_type' => 'message', 'status' => 'success', 'label_id' => 'Pesan Disematkan', 'label_en' => 'Message Pinned'],
        75 => ['action' => 'MESSAGE_UNPIN', 'category' => 'DISCORD', 'target_type' => 'message', 'status' => 'success', 'label_id' => 'Sematan Pesan Dilepas', 'label_en' => 'Message Unpinned'],

        80 => ['action' => 'INTEGRATION_CREATE', 'category' => 'SYSTEM', 'target_type' => 'integration', 'status' => 'success', 'label_id' => 'Integrasi Dibuat', 'label_en' => 'Integration Created'],
        81 => ['action' => 'INTEGRATION_UPDATE', 'category' => 'SYSTEM', 'target_type' => 'integration', 'status' => 'success', 'label_id' => 'Integrasi Diubah', 'label_en' => 'Integration Updated'],
        82 => ['action' => 'INTEGRATION_DELETE', 'category' => 'SYSTEM', 'target_type' => 'integration', 'status' => 'warning', 'label_id' => 'Integrasi Dihapus', 'label_en' => 'Integration Deleted'],
        83 => ['action' => 'STAGE_INSTANCE_CREATE', 'category' => 'VOICE', 'target_type' => 'stage', 'status' => 'success', 'label_id' => 'Stage Dimulai', 'label_en' => 'Stage Created'],
        84 => ['action' => 'STAGE_INSTANCE_UPDATE', 'category' => 'VOICE', 'target_type' => 'stage', 'status' => 'success', 'label_id' => 'Stage Diubah', 'label_en' => 'Stage Updated'],
        85 => ['action' => 'STAGE_INSTANCE_DELETE', 'category' => 'VOICE', 'target_type' => 'stage', 'status' => 'warning', 'label_id' => 'Stage Diakhiri', 'label_en' => 'Stage Deleted'],

        90 => ['action' => 'STICKER_CREATE', 'category' => 'DISCORD', 'target_type' => 'sticker', 'status' => 'success', 'label_id' => 'Stiker Dibuat', 'label_en' => 'Sticker Created'],
        91 => ['action' => 'STICKER_UPDATE', 'category' => 'DISCORD', 'target_type' => 'sticker', 'status' => 'success', 'label_id' => 'Stiker Diubah', 'label_en' => 'Sticker Updated'],
        92 => ['action' => 'STICKER_DELETE', 'category' => 'DISCORD', 'target_type' => 'sticker', 'status' => 'warning', 'label_id' => 'Stiker Dihapus', 'label_en' => 'Sticker Deleted'],

        100 => ['action' => 'GUILD_SCHEDULED_EVENT_CREATE', 'category' => 'DISCORD', 'target_type' => 'event', 'status' => 'success', 'label_id' => 'Event Server Dibuat', 'label_en' => 'Scheduled Event Created'],
        101 => ['action' => 'GUILD_SCHEDULED_EVENT_UPDATE', 'category' => 'DISCORD', 'target_type' => 'event', 'status' => 'success', 'label_id' => 'Event Server Diubah', 'label_en' => 'Scheduled Event Updated'],
        102 => ['action' => 'GUILD_SCHEDULED_EVENT_DELETE', 'category' => 'DISCORD', 'target_type' => 'event', 'status' => 'warning', 'label_id' => 'Event Server Dihapus', 'label_en' => 'Scheduled Event Deleted'],

        110 => ['action' => 'THREAD_CREATE', 'category' => 'DISCORD', 'target_type' => 'thread', 'status' => 'success', 'label_id' => 'Thread Dibuat', 'label_en' => 'Thread Created'],
        111 => ['action' => 'THREAD_UPDATE', 'category' => 'DISCORD', 'target_type' => 'thread', 'status' => 'success', 'label_id' => 'Thread Diubah', 'label_en' => 'Thread Updated'],
        112 => ['action' => 'THREAD_DELETE', 'category' => 'DISCORD', 'target_type' => 'thread', 'status' => 'warning', 'label_id' => 'Thread Dihapus', 'label_en' => 'Thread Deleted'],

        121 => ['action' => 'APPLICATION_COMMAND_PERMISSION_UPDATE', 'category' => 'BOT', 'target_type' => 'command', 'status' => 'success', 'label_id' => 'Izin Command Diubah', 'label_en' => 'Command Permissions Updated'],

        140 => ['action' => 'AUTO_MODERATION_RULE_CREATE', 'category' => 'MODERATION', 'target_type' => 'automod_rule', 'status' => 'success', 'label_id' => 'Aturan AutoMod Dibuat', 'label_en' => 'AutoMod Rule Created'],
        141 => ['action' => 'AUTO_MODERATION_RULE_UPDATE', 'category' => 'MODERATION', 'target_type' => 'automod_rule', 'status' => 'success', 'label_id' => 'Aturan AutoMod Diubah', 'label_en' => 'AutoMod Rule Updated'],
        142 => ['action' => 'AUTO_MODERATION_RULE_DELETE', 'category' => 'MODERATION', 'target_type' => 'automod_rule', 'status' => 'warning', 'label_id' => 'Aturan AutoMod Dihapus', 'label_en' => 'AutoMod Rule Deleted'],
        143 => ['action' => 'AUTO_MODERATION_BLOCK_MESSAGE', 'category' => 'MODERATION', 'target_type' => 'automod', 'status' => 'warning', 'label_id' => 'AutoMod Memblokir Pesan', 'label_en' => 'AutoMod Blocked Message'],
        144 => ['action' => 'AUTO_MODERATION_FLAG_TO_CHANNEL', 'category' => 'MODERATION', 'target_type' => 'automod', 'status' => 'warning', 'label_id' => 'AutoMod Menandai Pesan', 'label_en' => 'AutoMod Flagged Message'],
        145 => ['action' => 'AUTO_MODERATION_USER_COMMUNICATION_DISABLED', 'category' => 'MODERATION', 'target_type' => 'automod', 'status' => 'warning', 'label_id' => 'AutoMod Timeout Member', 'label_en' => 'AutoMod Timed Out Member'],

        163 => ['action' => 'ONBOARDING_PROMPT_CREATE', 'category' => 'SYSTEM', 'target_type' => 'onboarding', 'status' => 'success', 'label_id' => 'Onboarding Prompt Dibuat', 'label_en' => 'Onboarding Prompt Created'],
        164 => ['action' => 'ONBOARDING_PROMPT_UPDATE', 'category' => 'SYSTEM', 'target_type' => 'onboarding', 'status' => 'success', 'label_id' => 'Onboarding Prompt Diubah', 'label_en' => 'Onboarding Prompt Updated'],
        165 => ['action' => 'ONBOARDING_PROMPT_DELETE', 'category' => 'SYSTEM', 'target_type' => 'onboarding', 'status' => 'warning', 'label_id' => 'Onboarding Prompt Dihapus', 'label_en' => 'Onboarding Prompt Deleted'],

        192 => ['action' => 'VOICE_CHANNEL_STATUS_CREATE', 'category' => 'VOICE', 'target_type' => 'channel', 'status' => 'success', 'label_id' => 'Status Voice Channel Diatur', 'label_en' => 'Voice Channel Status Set'],
        193 => ['action' => 'VOICE_CHANNEL_STATUS_DELETE', 'category' => 'VOICE', 'target_type' => 'channel', 'status' => 'warning', 'label_id' => 'Status Voice Channel Dihapus', 'label_en' => 'Voice Channel Status Cleared'],
    ];

    /**
     * Describe a Discord audit log action_type integer.
     *
     * @return array{action:string,category:string,target_type:string,status:string,label_id:string,label_en:string}
     */
    public static function describe(int $actionType): array
    {
        return self::ACTION_MAP[$actionType] ?? [
            'action' => "DISCORD_AUDIT_{$actionType}",
            'category' => 'DISCORD',
            'target_type' => 'discord',
            'status' => 'success',
            'label_id' => "Aksi Audit Discord (#{$actionType})",
            'label_en' => "Discord Audit Action (#{$actionType})",
        ];
    }

    /**
     * Convert a Discord Snowflake ID into an ISO-8601 UTC timestamp string.
     */
    public static function snowflakeToIso8601(?string $snowflake): ?string
    {
        if ($snowflake === null || $snowflake === '' || !ctype_digit($snowflake)) {
            return null;
        }

        $id = (int) $snowflake;
        if ($id <= 4194304) {
            return null;
        }

        $timestampMs = intdiv($id, 4194304) + 1420070400000;

        return Carbon::createFromTimestampMsUTC($timestampMs)->toIso8601String();
    }

    /**
     * Convert Discord Audit Log changes array into structured old/new summary maps.
     *
     * @param  array<int, mixed>  $changes
     * @return array{old_value:?array<string,mixed>,new_value:?array<string,mixed>,formatted_changes:array<int,array{key:string,old_value:mixed,new_value:mixed}>}
     */
    public static function summarizeChanges(array $changes): array
    {
        $oldMap = [];
        $newMap = [];
        $formatted = [];

        foreach ($changes as $change) {
            if (is_object($change)) {
                $change = (array) $change;
            }
            if (!is_array($change) || empty($change['key'])) {
                continue;
            }

            $key = (string) $change['key'];
            $hasOld = array_key_exists('old_value', $change);
            $hasNew = array_key_exists('new_value', $change);
            $oldVal = $hasOld ? self::normalizeChangeValue($key, $change['old_value']) : null;
            $newVal = $hasNew ? self::normalizeChangeValue($key, $change['new_value']) : null;

            if ($key === '$add' && is_array($newVal)) {
                $newMap['roles_added'] = $newVal;
            } elseif ($key === '$remove' && is_array($newVal)) {
                $oldMap['roles_removed'] = $newVal;
            } else {
                if ($hasOld) {
                    $oldMap[$key] = $oldVal;
                }
                if ($hasNew) {
                    $newMap[$key] = $newVal;
                }
            }

            $formatted[] = [
                'key' => $key,
                'old_value' => $hasOld ? $oldVal : null,
                'new_value' => $hasNew ? $newVal : null,
            ];
        }

        return [
            'old_value' => count($oldMap) > 0 ? $oldMap : null,
            'new_value' => count($newMap) > 0 ? $newMap : null,
            'formatted_changes' => $formatted,
        ];
    }

    private static function normalizeChangeValue(string $key, mixed $value): mixed
    {
        if (in_array($key, ['$add', '$remove'], true) && is_array($value)) {
            $roles = [];
            foreach ($value as $item) {
                if (is_object($item)) {
                    $item = (array) $item;
                }
                if (is_array($item)) {
                    $roles[] = !empty($item['name'])
                        ? (string) $item['name']
                        : (string) ($item['id'] ?? json_encode($item));
                } else {
                    $roles[] = (string) $item;
                }
            }
            return $roles;
        }

        if (is_object($value)) {
            return (array) $value;
        }

        return $value;
    }
}
