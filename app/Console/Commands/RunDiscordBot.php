<?php

namespace App\Console\Commands;

use App\Models\BattleRecord;
use App\Models\ClanWar;
use App\Models\DiscordBotCommand;
use App\Models\DiscordGuild;
use App\Models\DiscordUser;
use App\Models\Notification;
use App\Models\RankHistory;
use App\Models\RbacRole;
use App\Models\RbacUserRole;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;
use App\Services\AuditLogger;
use App\Services\BattleRecordService;
use App\Services\DepartemenContext;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use App\Services\Discord\DiscordServerLogger;
use App\Services\Discord\ScheduledEventRunner;
use App\Services\MediaStorageService;
use App\Services\OcrService;
use Discord\Builders\Components\ActionRow;
use Discord\Builders\Components\Button;
use Discord\Builders\MessageBuilder;
use Discord\Discord;
use Discord\Parts\Channel\Channel;
use Discord\Parts\Channel\Message;
use Discord\Parts\Embed\Embed;
use Discord\Parts\Interactions\Interaction;
use Discord\Parts\User\Activity;
use Discord\Parts\User\Member;
use Discord\WebSockets\Event;
use Discord\WebSockets\Intents;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class RunDiscordBot extends Command
{
    protected $signature = 'discord:run {--test : Run in self-test mode and disconnect after ready}';
    protected $description = 'Run the Full Laravel Modern Warships Discord Bot (Slash Commands, Tickets, OCR, RBAC)';

    /** @var array<string, string> Map of userId => channelId for open tickets */
    private array $activeTickets = [];
    private int $startedAt = 0;
    private string $bootCodeVersion = '';
    private ?BotConfigService $botConfig = null;

    public function handle(
        DepartemenContext $departemenContext,
        BotConfigService $botConfig,
        DiscordRestService $discordRest,
        DiscordHookDispatcher $hookDispatcher,
        OcrService $ocr,
        MediaStorageService $storage,
        BattleRecordService $battleRecords
    ): int {
        $this->botConfig = $botConfig;
        $token = (string) ($botConfig->get('discord_token') ?? '');
        if (empty($token)) {
            $this->error('DISCORD_TOKEN is not configured in database or .env!');
            return 1;
        }

        @set_time_limit(0);
        @ini_set('max_execution_time', '0');

        $this->startedAt = time();
        $this->bootCodeVersion = DiscordHookDispatcher::currentCodeVersion();
        $this->info("Initializing Full Laravel Discord Bot (DiscordPHP) [PID: " . getmypid() . ", build: {$this->bootCodeVersion}]...");

        try {
            $discord = new Discord([
                'token' => $token,
                'intents' => Intents::getDefaultIntents() | Intents::MESSAGE_CONTENT | Intents::GUILD_MEMBERS,
                'storeMessages' => true,
            ]);

            if (!$this->option('test')) {
                // Start scheduled event runner and graceful stop watcher immediately on the event loop
                // so schedules keep ticking even if Gateway init or guild sync is slow or throws.
                $discord->getLoop()->addPeriodicTimer(10, function () {
                    try {
                        app(ScheduledEventRunner::class)->runDueEvents(
                            fn (string $msg, bool $isError = false) => $isError ? $this->error($msg) : $this->info($msg),
                            'bot_daemon'
                        );
                    } catch (\Throwable $e) {
                        $this->warn("Scheduled event runner warning: {$e->getMessage()}");
                        try {
                            \Illuminate\Support\Facades\DB::reconnect();
                        } catch (\Throwable) {
                        }
                    }
                });

                $discord->getLoop()->addPeriodicTimer(3, function () use ($discord) {
                    try {
                        $stopBefore = (int) (Cache::get('discord_bot_stop_before') ?? 0);
                        if ($stopBefore > 0 && $this->startedAt <= $stopBefore) {
                            $this->warn('Stop requested from Admin Panel. Disconnecting gracefully...');
                            Cache::forget('discord_bot_heartbeat');
                            $discord->close();
                        }
                    } catch (\Throwable $e) {
                        // Never crash the event loop on transient cache/DB error
                    }
                });
            }

            $discord->on('init', function (Discord $discord) use ($departemenContext, $discordRest) {
                $this->newLine();
                $this->info('======================================================');
                $this->info('🚀 ARIES DISCORD BOT CONNECTED (100% FULL Laravel 13)');
                $this->info("🤖 Logged in as: {$discord->user->username}#{$discord->user->discriminator} (ID: {$discord->user->id})");
                $this->info("🏰 Guilds connected: {$discord->guilds->count()}");

                foreach ($discord->guilds as $guild) {
                    try {
                        $dep = $departemenContext->setCurrentByGuild((string) $guild->id);
                        $depLabel = $dep ? "{$dep->code}" : 'DEFAULT';
                        $this->line("   - {$guild->name} (ID: {$guild->id}, Members: {$guild->member_count}, Client: {$depLabel})");
                        DiscordGuild::withoutGlobalScope('departemen')->updateOrCreate(
                            ['discord_guilds_id' => (string) $guild->id],
                            [
                                'global_departemen_id' => $dep?->global_departemen_id,
                                'name' => (string) $guild->name,
                                'icon' => $guild->icon ? (string) $guild->icon : null,
                                'member_count' => (int) ($guild->member_count ?? 0),
                                'is_active' => true,
                            ]
                        );

                        // Sync all server members into discord.discord_users
                        $syncedMembers = 0;
                        foreach ($discordRest->getAllMembers((string) $guild->id) as $m) {
                            if (empty($m['id'])) {
                                continue;
                            }
                            DiscordUser::withoutGlobalScope('departemen')->updateOrCreate(
                                ['discord_users_id' => (string) $m['id']],
                                [
                                    'global_departemen_id' => $dep?->global_departemen_id,
                                    'username' => $m['username'] ?? (string) $m['id'],
                                    'global_name' => $m['displayName'] ?? null,
                                    'avatar' => $m['avatar'] ?? null,
                                    'is_bot' => (bool) ($m['isBot'] ?? false),
                                    'joined_at' => !empty($m['joinedAt']) ? $m['joinedAt'] : now(),
                                ]
                            );
                            $syncedMembers++;
                        }
                        $this->line("   ✅ Synced {$syncedMembers} server member(s) into discord.discord_users");

                        $this->registerSlashCommands($discord->application->id, (string) $guild->id);
                    } catch (\Throwable $e) {
                        $this->warn("Guild sync warning ({$guild->id}): {$e->getMessage()}");
                    }
                }

                $this->info('📊 Direct Eloquent DB Stats:');
                $this->line('   - Verification Tickets : ' . VerificationTicket::count());
                $this->line('   - Verified Players     : ' . VerifiedPlayer::count());
                $this->line('   - RBAC Roles           : ' . RbacRole::count());
                $this->line('   - Connected Guilds     : ' . DiscordGuild::count());
                $this->info('======================================================');
                $this->newLine();

                Cache::forget('discord_bot_connecting');
                $this->writeHeartbeat();
                $this->applyBotPresence($discord);

                if ($this->option('test')) {
                    $this->info('Self-test completed successfully! Disconnecting...');
                    $discord->close();
                    return;
                }

                // One-shot immediate scheduler tick upon Gateway ready
                try {
                    app(ScheduledEventRunner::class)->runDueEvents(
                        fn (string $msg, bool $isError = false) => $isError ? $this->error($msg) : $this->info($msg),
                        'bot_daemon'
                    );
                } catch (\Throwable $e) {
                    $this->warn("Initial scheduled event check warning: {$e->getMessage()}");
                }

                // Periodic heartbeat every 15s + live presence refresh every 30s
                $discord->getLoop()->addPeriodicTimer(15, function () {
                    try {
                        $this->writeHeartbeat();
                    } catch (\Throwable $e) {
                        $this->warn("Heartbeat warning: {$e->getMessage()}");
                        try {
                            \Illuminate\Support\Facades\DB::reconnect();
                        } catch (\Throwable) {
                        }
                    }
                });

                $discord->getLoop()->addPeriodicTimer(30, function () use ($discord) {
                    try {
                        $this->applyBotPresence($discord);
                    } catch (\Throwable $e) {
                        $this->warn("Presence refresh warning: {$e->getMessage()}");
                    }
                });

                $this->info('📡 Listening for Slash Commands, Ticket Buttons, Scoreboards & OCR Submissions...');
            });

            // ─── Slash Commands & Button Interactions ────────────────────────
            $discord->on(Event::INTERACTION_CREATE, function (Interaction $interaction, Discord $discord) use ($departemenContext, $discordRest, $ocr, $storage, $battleRecords) {
                try {
                    $departemenContext->setCurrentByGuild((string) ($interaction->guild_id ?? ''));
                    // Button interaction (type 3 = MESSAGE_COMPONENT)
                    if ($interaction->type === 3) {
                        $customId = $interaction->data->custom_id ?? '';
                        if ($customId === 'open_ticket') {
                            $this->handleOpenTicketButton($interaction, $discord);
                        }
                        return;
                    }

                    // Application Command (type 2 = APPLICATION_COMMAND)
                    if ($interaction->type === 2) {
                        $name = strtolower((string) ($interaction->data->name ?? ''));
                        $cmdRecord = DiscordBotCommand::where('name', $name)
                            ->where('is_enabled', true)
                            ->first();

                        $handler = $cmdRecord?->handler_type ?? ("builtin:{$name}");

                        match ($handler) {
                            'builtin:verify-panel' => $this->cmdVerifyPanel($interaction, $discord),
                            'builtin:verify-close' => $this->cmdVerifyClose($interaction, $discord),
                            'builtin:verify-stats' => $this->cmdVerifyStats($interaction, $discord),
                            'builtin:rank-check' => $this->cmdRankCheck($interaction, $discord, $ocr, $storage),
                            'builtin:rank-history' => $this->cmdRankHistory($interaction, $discord),
                            'builtin:record-submit' => $this->cmdRecordSubmit($interaction, $discord, $ocr, $storage, $battleRecords),
                            'builtin:record-board' => $this->cmdRecordBoard($interaction, $discord, $battleRecords),
                            'builtin:rbac' => $this->cmdRbac($interaction, $discord, $discordRest),
                            default => $cmdRecord
                                ? $this->executeCustomCommand($cmdRecord, $interaction, $discord, $discordRest)
                                : null,
                        };
                    }
                } catch (\Throwable $e) {
                    $this->error("Interaction error: {$e->getMessage()}");
                }
            });

            // ─── Messages (Tickets, Submissions, Closed Lock, !ping, Keyword Hooks) ──
            $discord->on(Event::MESSAGE_CREATE, function (Message $message, Discord $discord) use ($departemenContext, $hookDispatcher, $ocr, $storage, $battleRecords) {
                try {
                    if ($message->author && $message->author->bot) {
                        return;
                    }

                    $guildId = (string) ($message->guild_id ?? '');
                    $dep = $departemenContext->setCurrentByGuild($guildId);

                    $channelName = strtolower($message->channel->name ?? '');
                    $content = trim((string) $message->content);

                    // 1. Health check command
                    if ($content === '!ping') {
                        $players = VerifiedPlayer::count();
                        $tickets = VerificationTicket::count();
                        $message->reply(
                            "🏓 **Pong from Full Laravel " . app()->version() . " & PHP " . PHP_VERSION . "!**\n" .
                            "⚡ Native DiscordPHP Monolith (Zero Node.js).\n" .
                            "📊 **Live Eloquent DB:** {$players} Verified Players • {$tickets} Total Tickets"
                        );
                        return;
                    }

                    // 2. Closed ticket lock enforcement
                    if (str_starts_with($channelName, 'closed-ticket-')) {
                        $message->delete();
                        return;
                    }

                    // 3. Auto clan damage record submission in #submissions
                    if (str_contains($channelName, 'submission') && $message->attachments->count() > 0) {
                        $this->handleAutoScoreboardMessage($message, $discord, $ocr, $storage, $battleRecords);
                        return;
                    }

                    // 4. Open verification ticket screenshot upload
                    if (str_starts_with($channelName, 'open-ticket-') && $message->attachments->count() > 0) {
                        $this->handleTicketVerificationMessage($message, $discord, $ocr, $storage);
                        return;
                    }

                    // 5. Attachment / Image Message Hook
                    if ($message->attachments->count() > 0 && $dep) {
                        $author = $message->author;
                        $firstAttachment = $message->attachments->first();
                        $hasImage = false;
                        foreach ($message->attachments as $att) {
                            $ct = strtolower((string) ($att->content_type ?? ''));
                            $fn = strtolower((string) ($att->filename ?? ''));
                            if (str_starts_with($ct, 'image/') || preg_match('/\.(png|jpe?g|gif|webp)$/i', $fn)) {
                                $hasImage = true;
                                break;
                            }
                        }
                        $hookDispatcher->dispatch('message_attachment', [
                            'user_id' => (string) ($author?->id ?? ''),
                            'username' => (string) ($author?->username ?? 'Member'),
                            'display_name' => (string) ($message->member?->nick ?: ($author?->global_name ?? $author?->username ?? 'Member')),
                            'avatar_url' => $author?->avatar ? (string) $author->avatar : null,
                            'guild_id' => $guildId,
                            'server_name' => (string) ($message->guild?->name ?? 'Discord Server'),
                            'member_count' => (int) ($message->guild?->member_count ?? 0),
                            'channel_id' => (string) ($message->channel_id ?? ''),
                            'channel_name' => (string) ($message->channel?->name ?? 'general'),
                            'message' => $content,
                            'attachment_url' => (string) ($firstAttachment?->url ?? ''),
                            'has_image' => $hasImage,
                        ], $dep->global_departemen_id, $guildId);
                    }

                    // 6. Dynamic Keyword Auto-Reply / Outgoing Webhook Hooks
                    if ($content === '' && $message->attachments->count() === 0) {
                        $this->warn("⚠ [MSG] Empty content from {$message->author?->username} in #{$channelName} (guild: {$guildId}). Pastikan 'MESSAGE CONTENT INTENT' aktif di Discord Developer Portal → Bot!");
                    } elseif ($content !== '' && $dep) {
                        $author = $message->author;
                        $preview = mb_substr($content, 0, 80);
                        $this->line("💬 [MSG] @{$author?->username} in #{$channelName} (guild: {$guildId}, client: {$dep->code}): \"{$preview}\"");

                        $hookResults = $hookDispatcher->dispatch('message_keyword', [
                            'user_id' => (string) ($author?->id ?? ''),
                            'username' => (string) ($author?->username ?? 'Member'),
                            'display_name' => (string) ($message->member?->nick ?: ($author?->global_name ?? $author?->username ?? 'Member')),
                            'avatar_url' => $author?->avatar ? (string) $author->avatar : null,
                            'guild_id' => $guildId,
                            'server_name' => (string) ($message->guild?->name ?? 'Discord Server'),
                            'member_count' => (int) ($message->guild?->member_count ?? 0),
                            'channel_id' => (string) ($message->channel_id ?? ''),
                            'channel_name' => (string) ($message->channel?->name ?? 'general'),
                            'message' => $content,
                        ], $dep->global_departemen_id, $guildId);

                        if (count($hookResults) === 0) {
                            $this->line("   ↳ No matching message_keyword hook triggered for guild {$guildId} (client {$dep->code}).");
                        } else {
                            foreach ($hookResults as $hr) {
                                $this->line("   ⚡ [Hook:message_keyword] {$hr['status']} ({$hr['duration_ms']}ms): {$hr['summary']}");
                            }
                        }
                    }
                } catch (\Throwable $e) {
                    $this->error("Message handler error: {$e->getMessage()}");
                    if (str_contains(strtolower($e->getMessage()), 'server closed') || str_contains(strtolower($e->getMessage()), 'gone away') || str_contains(strtolower($e->getMessage()), 'connection')) {
                        try {
                            \Illuminate\Support\Facades\DB::reconnect();
                            $this->warn('🔄 Reconnected database after idle connection drop.');
                        } catch (\Throwable) {
                            // Ignore reconnect error
                        }
                    }
                }
            });

            // ─── Message Deleted Audit Hook ──────────────────────────────────
            $discord->on(Event::MESSAGE_DELETE, function ($message) use ($departemenContext, $hookDispatcher) {
                try {
                    $guildId = (string) ($message->guild_id ?? '');
                    if ($guildId === '') {
                        return;
                    }
                    $dep = $departemenContext->setCurrentByGuild($guildId);
                    if (!$dep) {
                        return;
                    }
                    $hookDispatcher->dispatch('message_delete', [
                        'user_id' => (string) ($message->author?->id ?? ''),
                        'username' => (string) ($message->author?->username ?? 'Unknown'),
                        'display_name' => (string) ($message->author?->global_name ?? $message->author?->username ?? 'Unknown'),
                        'guild_id' => $guildId,
                        'server_name' => (string) ($message->guild?->name ?? 'Discord Server'),
                        'channel_id' => (string) ($message->channel_id ?? ''),
                        'channel_name' => (string) ($message->channel?->name ?? 'channel'),
                        'message' => (string) ($message->content ?? '(uncached message)'),
                    ], $dep->global_departemen_id, $guildId);
                } catch (\Throwable $e) {
                    $this->error("Message delete hook error: {$e->getMessage()}");
                }
            });

            // ─── Real-Time Member Join & Update Sync + Welcome / Auto-Role / Boost Hooks ──
            $syncMemberEvent = function (Member $member) use ($departemenContext) {
                try {
                    $user = $member->user;
                    if (!$user || empty($user->id)) {
                        return null;
                    }
                    $dep = $departemenContext->setCurrentByGuild((string) ($member->guild_id ?? ''));
                    DiscordUser::withoutGlobalScope('departemen')->updateOrCreate(
                        ['discord_users_id' => (string) $user->id],
                        [
                            'global_departemen_id' => $dep?->global_departemen_id,
                            'username' => (string) ($user->username ?? $user->id),
                            'global_name' => $member->nick ?: ($user->global_name ?? $user->username ?? null),
                            'avatar' => $user->avatar ? (string) $user->avatar : null,
                            'is_bot' => (bool) ($user->bot ?? false),
                            'joined_at' => $member->joined_at ?? now(),
                        ]
                    );
                    return $dep;
                } catch (\Throwable $e) {
                    $this->error("Member sync error: {$e->getMessage()}");
                    return null;
                }
            };

            $discord->on(Event::GUILD_MEMBER_ADD, function (Member $member) use ($syncMemberEvent, $hookDispatcher) {
                $dep = $syncMemberEvent($member);
                if (!$dep || !$member->user || $member->user->bot) {
                    return;
                }
                $guildId = (string) ($member->guild_id ?? '');
                $hookDispatcher->dispatch('member_join', [
                    'user_id' => (string) $member->user->id,
                    'username' => (string) ($member->user->username ?? $member->user->id),
                    'display_name' => (string) ($member->nick ?: ($member->user->global_name ?? $member->user->username ?? 'Member')),
                    'avatar_url' => $member->user->avatar ? (string) $member->user->avatar : null,
                    'guild_id' => $guildId,
                    'server_name' => (string) ($member->guild?->name ?? 'Discord Server'),
                    'server_icon' => $member->guild?->icon ? (string) $member->guild->icon : null,
                    'member_count' => (int) ($member->guild?->member_count ?? 0),
                ], $dep->global_departemen_id, $guildId);
            });

            $discord->on(Event::GUILD_MEMBER_UPDATE, function (Member $member, Discord $discord, ?Member $oldMember = null) use ($syncMemberEvent, $hookDispatcher) {
                $dep = $syncMemberEvent($member);
                if (!$dep || !$member->user || $member->user->bot) {
                    return;
                }
                // Detect new Nitro Server Boost
                if (!empty($member->premium_since) && empty($oldMember?->premium_since)) {
                    $guildId = (string) ($member->guild_id ?? '');
                    $hookDispatcher->dispatch('member_boost', [
                        'user_id' => (string) $member->user->id,
                        'username' => (string) ($member->user->username ?? $member->user->id),
                        'display_name' => (string) ($member->nick ?: ($member->user->global_name ?? $member->user->username ?? 'Member')),
                        'avatar_url' => $member->user->avatar ? (string) $member->user->avatar : null,
                        'guild_id' => $guildId,
                        'server_name' => (string) ($member->guild?->name ?? 'Discord Server'),
                        'member_count' => (int) ($member->guild?->member_count ?? 0),
                    ], $dep->global_departemen_id, $guildId);
                }

                // Detect Role Added / Removed
                if ($oldMember) {
                    $guildId = (string) ($member->guild_id ?? '');
                    $oldRoleIds = array_map('strval', array_keys($oldMember->roles->toArray()));
                    $newRoleIds = array_map('strval', array_keys($member->roles->toArray()));

                    $addedRoles = array_diff($newRoleIds, $oldRoleIds);
                    $removedRoles = array_diff($oldRoleIds, $newRoleIds);

                    foreach ($addedRoles as $roleId) {
                        $roleObj = $member->guild?->roles?->get('id', $roleId);
                        $hookDispatcher->dispatch('member_role_add', [
                            'user_id' => (string) $member->user->id,
                            'username' => (string) ($member->user->username ?? $member->user->id),
                            'display_name' => (string) ($member->nick ?: ($member->user->global_name ?? $member->user->username ?? 'Member')),
                            'avatar_url' => $member->user->avatar ? (string) $member->user->avatar : null,
                            'guild_id' => $guildId,
                            'server_name' => (string) ($member->guild?->name ?? 'Discord Server'),
                            'member_count' => (int) ($member->guild?->member_count ?? 0),
                            'role_id' => $roleId,
                            'role_name' => (string) ($roleObj?->name ?? $roleId),
                        ], $dep->global_departemen_id, $guildId);
                    }

                    foreach ($removedRoles as $roleId) {
                        $roleObj = $member->guild?->roles?->get('id', $roleId);
                        $hookDispatcher->dispatch('member_role_remove', [
                            'user_id' => (string) $member->user->id,
                            'username' => (string) ($member->user->username ?? $member->user->id),
                            'display_name' => (string) ($member->nick ?: ($member->user->global_name ?? $member->user->username ?? 'Member')),
                            'avatar_url' => $member->user->avatar ? (string) $member->user->avatar : null,
                            'guild_id' => $guildId,
                            'server_name' => (string) ($member->guild?->name ?? 'Discord Server'),
                            'member_count' => (int) ($member->guild?->member_count ?? 0),
                            'role_id' => $roleId,
                            'role_name' => (string) ($roleObj?->name ?? $roleId),
                        ], $dep->global_departemen_id, $guildId);
                    }
                }
            });

            // ─── Message Reaction Added Hook (Reaction Role / Interactive) ───
            $discord->on(Event::MESSAGE_REACTION_ADD, function ($reaction) use ($departemenContext, $hookDispatcher) {
                try {
                    if ($reaction->user && $reaction->user->bot) {
                        return;
                    }
                    $guildId = (string) ($reaction->guild_id ?? '');
                    if ($guildId === '') {
                        return;
                    }
                    $dep = $departemenContext->setCurrentByGuild($guildId);
                    if (!$dep) {
                        return;
                    }
                    $user = $reaction->member?->user ?? $reaction->user;
                    $emojiName = (string) ($reaction->emoji?->name ?? '');
                    $emojiId = (string) ($reaction->emoji?->id ?? '');

                    $hookDispatcher->dispatch('message_reaction_add', [
                        'user_id' => (string) ($reaction->user_id ?? $user?->id ?? ''),
                        'username' => (string) ($user?->username ?? 'Member'),
                        'display_name' => (string) ($reaction->member?->nick ?: ($user?->global_name ?? $user?->username ?? 'Member')),
                        'avatar_url' => $user?->avatar ? (string) $user->avatar : null,
                        'guild_id' => $guildId,
                        'server_name' => (string) ($reaction->guild?->name ?? 'Discord Server'),
                        'channel_id' => (string) ($reaction->channel_id ?? ''),
                        'channel_name' => (string) ($reaction->channel?->name ?? 'channel'),
                        'message_id' => (string) ($reaction->message_id ?? ''),
                        'emoji' => $emojiName,
                        'emoji_id' => $emojiId,
                    ], $dep->global_departemen_id, $guildId);
                } catch (\Throwable $e) {
                    $this->error("Reaction hook error: {$e->getMessage()}");
                }
            });

            // ─── Voice Channel Join / Leave Hooks ────────────────────────────
            $discord->on(Event::VOICE_STATE_UPDATE, function ($state, Discord $discord, $oldState = null) use ($departemenContext, $hookDispatcher) {
                try {
                    $member = $state->member;
                    if ($member?->user?->bot) {
                        return;
                    }
                    $guildId = (string) ($state->guild_id ?? '');
                    if ($guildId === '') {
                        return;
                    }
                    $oldChannelId = (string) ($oldState?->channel_id ?? '');
                    $newChannelId = (string) ($state->channel_id ?? '');
                    if ($oldChannelId === $newChannelId) {
                        return;
                    }

                    $dep = $departemenContext->setCurrentByGuild($guildId);
                    if (!$dep) {
                        return;
                    }

                    $guild = $state->guild;
                    $baseCtx = [
                        'user_id' => (string) ($state->user_id ?? $member?->user?->id ?? ''),
                        'username' => (string) ($member?->user?->username ?? 'Member'),
                        'display_name' => (string) ($member?->nick ?: ($member?->user?->global_name ?? $member?->user?->username ?? 'Member')),
                        'avatar_url' => $member?->user?->avatar ? (string) $member->user->avatar : null,
                        'guild_id' => $guildId,
                        'server_name' => (string) ($guild?->name ?? 'Discord Server'),
                    ];

                    if ($oldChannelId !== '' && $newChannelId === '') {
                        $vc = $guild?->channels?->get('id', $oldChannelId);
                        $hookDispatcher->dispatch('voice_leave', array_merge($baseCtx, [
                            'voice_channel_id' => $oldChannelId,
                            'voice_channel_name' => (string) ($vc?->name ?? 'Voice'),
                            'channel_id' => $oldChannelId,
                            'channel_name' => (string) ($vc?->name ?? 'Voice'),
                        ]), $dep->global_departemen_id, $guildId);
                    } elseif ($newChannelId !== '') {
                        $vc = $guild?->channels?->get('id', $newChannelId);
                        $hookDispatcher->dispatch('voice_join', array_merge($baseCtx, [
                            'voice_channel_id' => $newChannelId,
                            'voice_channel_name' => (string) ($vc?->name ?? 'Voice'),
                            'channel_id' => $newChannelId,
                            'channel_name' => (string) ($vc?->name ?? 'Voice'),
                        ]), $dep->global_departemen_id, $guildId);
                    }
                } catch (\Throwable $e) {
                    $this->error("Voice hook error: {$e->getMessage()}");
                }
            });

            // ─── Member Leave Ticket Cleanup + Farewell Hooks ────────────────
            $discord->on(Event::GUILD_MEMBER_REMOVE, function (Member $member, Discord $discord) use ($departemenContext, $hookDispatcher) {
                $userId = (string) $member->id;
                $guildId = (string) ($member->guild_id ?? '');
                if (isset($this->activeTickets[$userId])) {
                    $channelId = $this->activeTickets[$userId];
                    unset($this->activeTickets[$userId]);
                    $guild = $member->guild;
                    if ($guild && ($channel = $guild->channels->get('id', $channelId))) {
                        $channel->sendMessage('User has left the server. Closing ticket...');
                        $discord->getLoop()->addTimer(3.0, fn () => $guild->channels->delete($channel));
                    }
                }
                $dep = $departemenContext->setCurrentByGuild($guildId);
                if ($dep && $member->user && !$member->user->bot) {
                    $hookDispatcher->dispatch('member_leave', [
                        'user_id' => (string) $member->user->id,
                        'username' => (string) ($member->user->username ?? $member->user->id),
                        'display_name' => (string) ($member->nick ?: ($member->user->global_name ?? $member->user->username ?? 'Member')),
                        'avatar_url' => $member->user->avatar ? (string) $member->user->avatar : null,
                        'guild_id' => $guildId,
                        'server_name' => (string) ($member->guild?->name ?? 'Discord Server'),
                        'member_count' => (int) ($member->guild?->member_count ?? 0),
                    ], $dep->global_departemen_id, $guildId);
                }
            });

            // ─── Register Real-Time ALL Discord Server Events Logger ─────────
            app(DiscordServerLogger::class)->register(
                $discord,
                $departemenContext,
                fn (string $msg) => $this->line($msg)
            );

            $discord->on('closed', function ($op, $reason) {
                $this->warn("⚠ Discord Gateway closed (op/code: {$op}, reason: {$reason})");
            });

            $discord->run();
            $this->warn('⚠ Discord bot event loop exited cleanly.');
        } catch (\Throwable $e) {
            $this->error('Error running Discord bot: ' . $e->getMessage());
            \Illuminate\Support\Facades\Log::error('Discord bot crashed', ['error' => $e->getMessage()]);
            return 1;
        }

        return 0;
    }

    private function writeHeartbeat(): void
    {
        Cache::put('discord_bot_heartbeat', [
            'pid' => getmypid(),
            'timestamp' => time(),
            'started_at' => $this->startedAt,
            'memory_mb' => round(memory_get_usage(true) / 1048576, 1),
            'latency_ms' => 35,
            'active_tickets' => count($this->activeTickets),
            'code_version' => $this->bootCodeVersion,
            'supports_hooks' => true,
            'supports_scheduler' => true,
        ], 120);
    }

    private function applyBotPresence(Discord $discord): void
    {
        try {
            $setting = $this->botConfig?->current();
            $status = $setting?->bot_status ?: 'online';
            $activityTypeStr = strtolower((string) ($setting?->bot_activity_type ?: 'watching'));
            $activityText = trim((string) ($setting?->bot_activity_text ?: 'Clan Verification & Wars'));

            $typeInt = match ($activityTypeStr) {
                'playing' => Activity::TYPE_GAME,
                'listening' => Activity::TYPE_LISTENING,
                'competing' => Activity::TYPE_COMPETING,
                default => Activity::TYPE_WATCHING,
            };

            $activity = $discord->factory(Activity::class, [
                'name' => $activityText,
                'type' => $typeInt,
            ]);

            $discord->updatePresence($activity, false, $status);
        } catch (\Throwable) {
            // Presence update is non-fatal
        }
    }

    private function registerSlashCommands(string $applicationId, string $guildId): void
    {
        $token = (string) ($this->botConfig?->get('discord_token') ?? '');
        $depId = app(DepartemenContext::class)->currentId();
        if ($depId) {
            DiscordBotCommand::ensureDefaultsForDepartemen($depId);
        }

        $commands = DiscordBotCommand::where('is_enabled', true)
            ->orderBy('is_builtin', 'desc')
            ->orderBy('name')
            ->get()
            ->map(fn (DiscordBotCommand $c) => $c->toDiscordPayload())
            ->values()
            ->toArray();

        $res = Http::withHeaders(['Authorization' => "Bot {$token}"])
            ->timeout(15)
            ->put("https://discord.com/api/v10/applications/{$applicationId}/guilds/{$guildId}/commands", $commands);

        if ($res->successful()) {
            $this->info('   ✅ Registered ' . count($commands) . " slash commands for guild {$guildId}");
        } else {
            $this->warn("   ⚠️ Failed to register slash commands for guild {$guildId}: HTTP {$res->status()}");
        }
    }

    private function executeCustomCommand(
        DiscordBotCommand $cmd,
        Interaction $interaction,
        Discord $discord,
        DiscordRestService $discordRest
    ): void {
        $user = $interaction->member?->user;
        $userId = (string) ($user?->id ?? '');
        $username = (string) ($user?->username ?? 'Member');
        $guildName = (string) ($interaction->guild?->name ?? 'Server');
        $dep = app(DepartemenContext::class)->current();
        $clanName = $dep?->name ?? 'ARIES Clan';

        $vars = [
            '{user}' => $userId ? "<@{$userId}>" : $username,
            '{username}' => $username,
            '{server}' => $guildName,
            '{clan}' => $clanName,
            '{players}' => (string) VerifiedPlayer::count(),
            '{tickets}' => (string) VerificationTicket::count(),
            '{records}' => (string) BattleRecord::count(),
            '{wars}' => (string) ClanWar::whereIn('status', ['SCHEDULED', 'IN_PROGRESS'])->count(),
        ];

        $interpolate = fn (?string $text) => strtr((string) $text, $vars);
        $embedCfg = is_array($cmd->embed_config) ? $cmd->embed_config : [];
        $actionCfg = is_array($cmd->action_config) ? $cmd->action_config : [];
        $ephemeral = (bool) ($embedCfg['ephemeral'] ?? false);

        if ($cmd->handler_type === 'reply_text') {
            $content = $interpolate($cmd->response_template ?: "Command `/{$cmd->name}` executed!");
            $interaction->respondWithMessage(MessageBuilder::new()->setContent($content), $ephemeral);
            return;
        }

        if ($cmd->handler_type === 'reply_embed') {
            $hex = ltrim((string) ($embedCfg['color'] ?? '#5865F2'), '#');
            $colorInt = ctype_xdigit($hex) ? hexdec($hex) : 0x5865F2;
            $embed = new Embed($discord);
            $embed->setTitle($interpolate($embedCfg['title'] ?: $cmd->name))
                ->setDescription($interpolate($cmd->response_template ?: $cmd->description))
                ->setColor($colorInt)
                ->setTimestamp();

            if (!empty($embedCfg['footer'])) {
                $embed->setFooter($interpolate($embedCfg['footer']));
            }
            if (!empty($embedCfg['image_url'])) {
                $embed->setImage($embedCfg['image_url']);
            }
            if (!empty($embedCfg['thumbnail_url'])) {
                $embed->setThumbnail($embedCfg['thumbnail_url']);
            }

            $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed), $ephemeral);
            return;
        }

        if ($cmd->handler_type === 'clan_stats') {
            $embed = new Embed($discord);
            $embed->setTitle("📊 {$clanName} — Live Statistics")
                ->setColor(0x5865F2)
                ->addFieldValues('Verified Members', $vars['{players}'], true)
                ->addFieldValues('Total Tickets', $vars['{tickets}'], true)
                ->addFieldValues('Battle Records', $vars['{records}'], true)
                ->addFieldValues('Active Clan Wars', $vars['{wars}'], true)
                ->setFooter("Powered by {$clanName} Bot")
                ->setTimestamp();

            if (!empty($cmd->response_template)) {
                $embed->setDescription($interpolate($cmd->response_template));
            }

            $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed), $ephemeral);
            return;
        }

        if ($cmd->handler_type === 'assign_role') {
            $roleId = (string) ($actionCfg['discord_role_id'] ?? '');
            if ($roleId === '' || $userId === '') {
                $interaction->respondWithMessage(MessageBuilder::new()->setContent('⚠️ Role tujuan belum diatur di Bot Monitor.'), true);
                return;
            }
            $ok = $discordRest->assignMemberRole($userId, $roleId, (string) ($interaction->guild_id ?? ''));
            $msg = $ok
                ? $interpolate($cmd->response_template ?: "✅ Role <@&{$roleId}> berhasil diberikan ke {user}!")
                : "❌ Gagal memberikan role <@&{$roleId}>. Pastikan posisi role bot berada di atas role tersebut.";
            $interaction->respondWithMessage(MessageBuilder::new()->setContent($msg), true);
            return;
        }

        if ($cmd->handler_type === 'send_dm') {
            $dmText = $interpolate($cmd->response_template ?: "Halo {username}! Pesan dari {$clanName}.");
            $user?->sendMessage(MessageBuilder::new()->setContent($dmText));
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent('📩 Pesan telah dikirim ke Direct Message (DM) Anda!'),
                true
            );
        }
    }

    // ─── COMMAND HANDLERS ────────────────────────────────────────────────────

    private function cmdVerifyPanel(Interaction $interaction, Discord $discord): void
    {
        $embed = new Embed($discord);
        $embed->setTitle('Verification Required')
            ->setColor(0x5865F2)
            ->setDescription(
                "Please verify your Modern Warships account to gain full access:\n\n" .
                "1️⃣ Click the **Open Ticket** button below\n" .
                "2️⃣ A private ticket channel will be created for you\n" .
                "3️⃣ Send your **in-game name** and a **profile screenshot** in one message\n" .
                "4️⃣ Wait for automated OCR extraction & staff confirmation\n\n" .
                "*All verification submissions are archived permanently for clan audit logs.*"
            )
            ->setFooter('Verification System • Full Laravel 13')
            ->setTimestamp();

        $button = Button::new(Button::STYLE_PRIMARY, 'open_ticket')
            ->setLabel('Open Ticket')
            ->setEmoji('🎫');

        $row = ActionRow::new()->addComponent($button);

        $builder = MessageBuilder::new()
            ->addEmbed($embed)
            ->addComponent($row);

        $interaction->channel?->sendMessage($builder);
        $interaction->respondWithMessage(
            MessageBuilder::new()->setContent('✅ Verification panel posted in this channel!'),
            true
        );
    }

    private function cmdVerifyClose(Interaction $interaction, Discord $discord): void
    {
        $channel = $interaction->channel;
        $chName = strtolower($channel->name ?? '');

        if (!str_starts_with($chName, 'open-ticket-') && !str_starts_with($chName, 'closed-ticket-')) {
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent('This command can only be used in verification ticket channels.'),
                true
            );
            return;
        }

        foreach ($this->activeTickets as $uid => $cid) {
            if ($cid === $channel->id) {
                unset($this->activeTickets[$uid]);
            }
        }

        $oldName = (string) $channel->name;
        $newName = str_replace('open-ticket-', 'closed-ticket-', $channel->name);
        $channel->name = $newName;
        if ($closedCat = $this->botConfig?->get('closed_category_id')) {
            $channel->parent_id = $closedCat;
        }
        $interaction->guild->channels->save($channel);

        AuditLogger::record([
            'action' => 'TICKET_CHANNEL_CLOSED',
            'action_category' => 'TICKETS',
            'user_id' => (string) ($interaction->member?->user?->id ?? 'discord'),
            'username' => (string) ($interaction->member?->user?->username ?? 'Discord User'),
            'target_id' => (string) $channel->id,
            'target_type' => 'ticket_channel',
            'target_name' => $newName,
            'old_value' => $oldName,
            'new_value' => $newName,
            'details' => [
                'guild_id' => (string) ($interaction->guild_id ?? ''),
                'channel_id' => (string) $channel->id,
            ],
            'status' => 'success',
            'source' => 'discord_bot',
        ]);

        $embed = new Embed($discord);
        $embed->setTitle('Ticket Closed')
            ->setColor(0xED4245)
            ->setDescription("This verification ticket has been closed and archived.\nYou can no longer send messages in this channel.\n\nIf you need help, please open a new ticket.")
            ->setTimestamp();

        $channel->sendMessage(MessageBuilder::new()->addEmbed($embed));
        $interaction->respondWithMessage(
            MessageBuilder::new()->setContent('Ticket closed, archived, and locked.'),
            true
        );
    }

    private function cmdVerifyStats(Interaction $interaction, Discord $discord): void
    {
        $totalUsers = DiscordUser::count();
        $totalTickets = VerificationTicket::count();
        $pending = VerificationTicket::where('ticket_status', 'PENDING')->count();
        $approved = VerificationTicket::where('ticket_status', 'APPROVED')->count();

        $embed = new Embed($discord);
        $embed->setTitle('Verification Statistics')
            ->setColor(0x5865F2)
            ->addFieldValues('Total Users', (string) $totalUsers, true)
            ->addFieldValues('Total Tickets', (string) $totalTickets, true)
            ->addFieldValues('Pending', (string) $pending, true)
            ->addFieldValues('Approved', (string) $approved, true)
            ->setTimestamp();

        $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed), true);
    }

    private function cmdRankCheck(Interaction $interaction, Discord $discord, OcrService $ocr, MediaStorageService $storage): void
    {
        $interaction->acknowledgeWithResponse()->done(function () use ($interaction, $discord, $ocr, $storage) {
            $options = $this->extractOptions($interaction);
            $seasonNumber = (int) ($options['season'] ?? 14);
            $attId = $options['screenshot'] ?? null;
            $attachment = $attId ? ($interaction->data->resolved->attachments[$attId] ?? null) : null;

            if (!$attachment || !str_starts_with((string) ($attachment->content_type ?? ''), 'image/')) {
                $interaction->updateOriginalResponse(MessageBuilder::new()->setContent('❌ Attachment must be an image file (PNG, JPG, WEBP).'));
                return;
            }

            $res = Http::timeout(20)->get($attachment->url);
            if (!$res->successful()) {
                $interaction->updateOriginalResponse(MessageBuilder::new()->setContent('❌ Failed to download screenshot.'));
                return;
            }

            $binary = $res->body();
            $ocrResult = $ocr->extractProfile($binary, (string) $attachment->content_type);
            $data = $ocrResult['data'] ?? [];
            $user = $interaction->member->user;
            $discordUserId = (string) $user->id;

            $ext = pathinfo((string) $attachment->filename, PATHINFO_EXTENSION) ?: 'png';
            $publicPath = $storage->store($binary, "ranks/{$discordUserId}-season-{$seasonNumber}-" . time() . ".{$ext}");
            $appUrl = rtrim((string) config('app.url', 'http://localhost:8000'), '/');
            $fullUrl = $appUrl . $publicPath;

            DiscordUser::firstOrCreate(
                ['discord_users_id' => $discordUserId],
                ['username' => $user->username, 'is_verified' => false]
            );

            $existing = RankHistory::where('discord_users_id', $discordUserId)
                ->where('season_number', $seasonNumber)
                ->first();

            $prevPoints = $existing?->rank_points ?? 0;
            $prevRank = $existing?->current_rank ?? '-';

            $candidatePlayerId = $data['playerId'] ?? $existing?->verification_players_id;
            if ($candidatePlayerId && !VerifiedPlayer::where('verification_players_id', $candidatePlayerId)->exists()) {
                $candidatePlayerId = null;
            }

            $record = RankHistory::updateOrCreate(
                ['discord_users_id' => $discordUserId, 'season_number' => $seasonNumber],
                [
                    'verification_players_id' => $candidatePlayerId,
                    'player_name' => $data['playerName'] ?? $user->username,
                    'player_level' => $data['playerLevel'] ?? $existing?->player_level,
                    'season_name' => "Season {$seasonNumber}",
                    'current_rank' => $data['currentRank'] ?? 'Unranked',
                    'best_rank' => $data['bestRank'] ?? ($data['currentRank'] ?? 'Unranked'),
                    'rank_points' => (int) ($data['rankPoints'] ?? 0),
                    'clan_points' => (int) ($data['clanPoints'] ?? 0),
                    'permanent_image_url' => $publicPath,
                    'extracted_text' => $ocrResult['rawText'] ?? null,
                    'raw_ocr_data' => $data,
                    'submitted_at' => now(),
                ]
            );

            Notification::create([
                'type' => 'rank_check',
                'title' => "Season {$seasonNumber} Rank Check",
                'message' => "{$record->player_name} submitted {$record->current_rank} ({$record->rank_points} pts)",
                'link' => '/seasons',
                'icon' => '📊',
            ]);

            $diff = $record->rank_points - $prevPoints;
            $diffStr = $diff >= 0 ? "+{$diff}" : (string) $diff;

            $embed = new Embed($discord);
            $embed->setTitle($existing ? "🔄 Season {$seasonNumber} Rank Updated!" : "🏆 Season {$seasonNumber} Rank Recorded!")
                ->setColor($existing ? 0xFEE75C : 0x57F287)
                ->setDescription("Seasonal rank check archived for <@{$discordUserId}>.")
                ->addFieldValues('👤 Player', "**{$record->player_name}** (" . ($record->verification_players_id ?? ($data['playerId'] ?? '-')) . ")\nLv. " . ($record->player_level ?? '-'), true)
                ->addFieldValues('🎖️ Current Rank', "**{$record->current_rank}**" . ($existing ? "\n*(Previous: {$prevRank})*" : ''), true)
                ->addFieldValues('⭐ Best Rank', "**{$record->best_rank}**", true)
                ->addFieldValues('📊 Rank Points', "**{$record->rank_points}** pts" . ($existing ? "\n*(Diff: `{$diffStr}`)*" : ''), true)
                ->addFieldValues('📸 Proof', "[Open Image ↗]({$fullUrl})", true)
                ->setFooter('ARIES Clan Rank History • Full Laravel')
                ->setTimestamp();

            $interaction->updateOriginalResponse(MessageBuilder::new()->addEmbed($embed));
        });
    }

    private function cmdRankHistory(Interaction $interaction, Discord $discord): void
    {
        $options = $this->extractOptions($interaction);
        $targetId = (string) ($options['user'] ?? $interaction->member->user->id);

        $records = RankHistory::where('discord_users_id', $targetId)
            ->orderBy('season_number', 'desc')
            ->get();

        if ($records->isEmpty()) {
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent("ℹ️ No rank records found for <@{$targetId}>.\nUse `/rank-check` to submit your seasonal rank proof.")
            );
            return;
        }

        $embed = new Embed($discord);
        $embed->setTitle('📜 Seasonal Rank History')
            ->setColor(0x5865F2)
            ->setDescription("Seasonal rank & points progression for <@{$targetId}>:");

        foreach ($records->take(10) as $rec) {
            $date = $rec->submitted_at ? date('Y-m-d', strtotime((string) $rec->submitted_at)) : '-';
            $embed->addFieldValues(
                "🏆 Season {$rec->season_number}",
                "🎖️ **Current:** {$rec->current_rank} • ⭐ **Best:** {$rec->best_rank}\n📊 **Points:** {$rec->rank_points} pts • *{$date}*",
                false
            );
        }

        $embed->setFooter("Total Recorded Seasons: {$records->count()}")->setTimestamp();
        $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed));
    }

    private function cmdRecordSubmit(
        Interaction $interaction,
        Discord $discord,
        OcrService $ocr,
        MediaStorageService $storage,
        BattleRecordService $battleRecords
    ): void {
        $interaction->acknowledgeWithResponse()->done(function () use ($interaction, $discord, $ocr, $storage, $battleRecords) {
            $options = $this->extractOptions($interaction);
            $attId = $options['screenshot'] ?? null;
            $attachment = $attId ? ($interaction->data->resolved->attachments[$attId] ?? null) : null;

            if (!$attachment || !str_starts_with((string) ($attachment->content_type ?? ''), 'image/')) {
                $interaction->updateOriginalResponse(MessageBuilder::new()->setContent('❌ Scoreboard attachment must be an image.'));
                return;
            }

            $res = Http::timeout(20)->get($attachment->url);
            if (!$res->successful()) {
                $interaction->updateOriginalResponse(MessageBuilder::new()->setContent('❌ Failed to download screenshot.'));
                return;
            }

            $user = $interaction->member->user;
            $binary = $res->body();
            $ocrResult = $ocr->extractScoreboard($binary, (string) $attachment->content_type, [
                'discordUsername' => $user->username,
                'inputShip' => $options['ship'] ?? null,
                'inputDamage' => $options['damage'] ?? null,
            ]);
            $parsed = $ocrResult['data'];

            if (empty($parsed['damage']) || $parsed['damage'] <= 0) {
                $interaction->updateOriginalResponse(
                    MessageBuilder::new()->setContent('⚠️ Could not detect damage from screenshot. Please retry `/record-submit` with the `damage:` and `ship:` options.')
                );
                return;
            }

            $ext = pathinfo((string) $attachment->filename, PATHINFO_EXTENSION) ?: 'png';
            $screenshotPath = $storage->store($binary, "records/{$user->id}-" . time() . ".{$ext}");

            $rewardsPath = null;
            if (!empty($options['rewards_screenshot'])) {
                $rewAtt = $interaction->data->resolved->attachments[$options['rewards_screenshot']] ?? null;
                if ($rewAtt) {
                    $rewRes = Http::timeout(20)->get($rewAtt->url);
                    if ($rewRes->successful()) {
                        $rewExt = pathinfo((string) $rewAtt->filename, PATHINFO_EXTENSION) ?: 'png';
                        $rewardsPath = $storage->store($rewRes->body(), "records/rewards-{$user->id}-" . time() . ".{$rewExt}");
                    }
                }
            }

            $save = $battleRecords->saveRecord([
                'discord_users_id' => (string) $user->id,
                'verification_players_id' => $parsed['playerId'],
                'player_name' => $parsed['playerName'],
                'ship_name' => $parsed['shipName'],
                'ship_class' => $parsed['shipClass'],
                'damage' => $parsed['damage'],
                'kills' => $parsed['kills'],
                'assists' => $parsed['assists'],
                'map_name' => $parsed['mapName'],
                'screenshot_url' => $screenshotPath,
                'rewards_screenshot_url' => $rewardsPath,
                'extracted_ocr_text' => $ocrResult['rawText'],
                'raw_ocr_data' => $parsed,
            ]);

            Notification::create([
                'type' => 'record_new',
                'title' => $save['isNewClanRecord'] ? '🏆 New Clan Record!' : 'Battle Record Submitted',
                'message' => "{$parsed['playerName']} dealt " . number_format($parsed['damage']) . " dmg in {$parsed['shipName']}",
                'link' => '/records',
                'icon' => '⚔️',
            ]);

            $meta = BattleRecordService::SHIP_CLASSES[$parsed['shipClass']] ?? ['name' => $parsed['shipClass'], 'icon' => '⚓'];
            $embed = new Embed($discord);
            $embed->setTitle($save['isNewClanRecord'] ? '🏆 NEW CLAN RECORD BROKEN! 🏆' : '⚔️ Battle Record Recorded!')
                ->setColor($save['isNewClanRecord'] ? 0xFFD700 : 0x5865F2)
                ->addFieldValues('👤 Sailor', "<@{$user->id}> ({$parsed['playerName']})", true)
                ->addFieldValues("{$meta['icon']} Ship", "**{$parsed['shipName']}**", true)
                ->addFieldValues('💥 Damage', '`' . number_format($parsed['damage']) . '`', true)
                ->addFieldValues('⚔️ Stats', "Kills: {$parsed['kills']} • Assists: {$parsed['assists']}", true)
                ->addFieldValues('🗺️ Map', $parsed['mapName'], true)
                ->setFooter("ARIES Clan Records • {$meta['name']}")
                ->setTimestamp();

            $interaction->updateOriginalResponse(MessageBuilder::new()->addEmbed($embed));
        });
    }

    private function cmdRecordBoard(Interaction $interaction, Discord $discord, BattleRecordService $battleRecords): void
    {
        $options = $this->extractOptions($interaction);
        $shipClass = $options['class'] ?? null;

        if (!$shipClass) {
            $chName = strtolower($interaction->channel->name ?? '');
            foreach (array_keys(BattleRecordService::SHIP_CLASSES) as $slug) {
                if (str_contains($chName, $slug)) {
                    $shipClass = $slug;
                    break;
                }
            }
            $shipClass = $shipClass ?: 'frigates';
        }

        $embedArr = $battleRecords->buildDiscordLeaderboardEmbed($shipClass);
        $embed = new Embed($discord);
        $embed->setTitle($embedArr['title'])
            ->setDescription($embedArr['description'])
            ->setColor($embedArr['color'])
            ->setFooter($embedArr['footer']['text'])
            ->setTimestamp();

        foreach ($embedArr['fields'] as $f) {
            $embed->addFieldValues($f['name'], $f['value'], (bool) $f['inline']);
        }

        $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed));
    }

    private function cmdRbac(Interaction $interaction, Discord $discord, DiscordRestService $discordRest): void
    {
        $sub = $interaction->data->options->first();
        $subName = $sub?->name ?? 'list';
        $subOpts = [];
        if ($sub && $sub->options) {
            foreach ($sub->options as $opt) {
                $subOpts[$opt->name] = $opt->value;
            }
        }

        if ($subName === 'list') {
            $roles = RbacRole::withCount(['permissions', 'userRoles'])->get();
            $embed = new Embed($discord);
            $embed->setTitle('🛡️ Clan & Server RBAC Roles')
                ->setColor(0x5865F2)
                ->setDescription('Unified Discord & Web RBAC Roles — Managed via Full Laravel Admin Panel.');

            foreach ($roles->take(20) as $r) {
                $discordTag = $r->discord_role_id ? "<@&{$r->discord_role_id}>" : '*Unlinked*';
                $embed->addFieldValues(
                    "{$r->icon} {$r->role_name} (`{$r->role_slug}`)",
                    "Permissions: **{$r->permissions_count}** • Members: **{$r->user_roles_count}** • Discord: {$discordTag}",
                    false
                );
            }

            $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed), true);
            return;
        }

        if ($subName === 'user') {
            $targetId = (string) ($subOpts['target'] ?? $interaction->member->user->id);
            $assignments = RbacUserRole::with('role.permissions')->where('discord_users_id', $targetId)->get();
            $roleNames = $assignments->map(fn ($a) => $a->role ? "{$a->role->icon} {$a->role->role_name}" : null)->filter()->implode(', ');
            $perms = $assignments->flatMap(fn ($a) => $a->role?->permissions->pluck('permission_slug') ?? [])->unique()->values();

            $embed = new Embed($discord);
            $embed->setTitle('🛡️ User RBAC Profile')
                ->setColor(0x5865F2)
                ->setDescription("RBAC profile for <@{$targetId}>")
                ->addFieldValues('👑 Assigned Roles', $roleNames ?: '*No roles assigned*', false)
                ->addFieldValues("🔑 Effective Permissions ({$perms->count()})", $perms->take(15)->implode(', ') ?: '*None*', false);

            $interaction->respondWithMessage(MessageBuilder::new()->addEmbed($embed), true);
            return;
        }

        // Write operations require Administrator permission
        $isAdmin = $interaction->member?->getPermissions()?->administrator ?? false;
        if (!$isAdmin) {
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent('❌ You need Administrator permission to modify RBAC roles.'),
                true
            );
            return;
        }

        $roleQuery = strtolower((string) ($subOpts['role'] ?? ''));
        $role = RbacRole::whereRaw('LOWER(role_slug) = ?', [$roleQuery])
            ->orWhereRaw('LOWER(role_name) = ?', [$roleQuery])
            ->first();

        if (!$role) {
            $interaction->respondWithMessage(MessageBuilder::new()->setContent("❌ RBAC Role `{$roleQuery}` not found."), true);
            return;
        }

        if ($subName === 'assign') {
            $targetId = (string) $subOpts['target'];
            DiscordUser::firstOrCreate(
                ['discord_users_id' => $targetId],
                ['username' => $targetId, 'is_verified' => false]
            );
            RbacUserRole::firstOrCreate(
                ['discord_users_id' => $targetId, 'auth_roles_id' => $role->auth_roles_id],
                ['assigned_by' => $interaction->member->user->username, 'assigned_at' => now()]
            );
            if ($role->discord_role_id) {
                $discordRest->assignMemberRole($targetId, $role->discord_role_id);
            }
            AuditLogger::record([
                'action' => 'BOT_RBAC_ASSIGNED',
                'action_category' => 'ROLES',
                'user_id' => (string) ($interaction->member?->user?->id ?? 'discord'),
                'username' => (string) ($interaction->member?->user?->username ?? 'Discord Admin'),
                'target_id' => $targetId,
                'target_type' => 'role',
                'target_name' => $role->role_name,
                'new_value' => $role->role_name,
                'details' => [
                    'guild_id' => (string) ($interaction->guild_id ?? ''),
                    'auth_roles_id' => $role->auth_roles_id,
                    'discord_role_id' => $role->discord_role_id,
                    'target_discord_user_id' => $targetId,
                ],
                'status' => 'success',
                'source' => 'discord_bot',
            ]);
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent("✅ Assigned **{$role->role_name}** to <@{$targetId}> (synced to Discord)."),
                true
            );
            return;
        }

        if ($subName === 'revoke') {
            $targetId = (string) $subOpts['target'];
            RbacUserRole::where('discord_users_id', $targetId)->where('auth_roles_id', $role->auth_roles_id)->delete();
            if ($role->discord_role_id) {
                $discordRest->removeMemberRole($targetId, $role->discord_role_id);
            }
            AuditLogger::record([
                'action' => 'BOT_RBAC_REVOKED',
                'action_category' => 'ROLES',
                'user_id' => (string) ($interaction->member?->user?->id ?? 'discord'),
                'username' => (string) ($interaction->member?->user?->username ?? 'Discord Admin'),
                'target_id' => $targetId,
                'target_type' => 'role',
                'target_name' => $role->role_name,
                'old_value' => $role->role_name,
                'details' => [
                    'guild_id' => (string) ($interaction->guild_id ?? ''),
                    'auth_roles_id' => $role->auth_roles_id,
                    'discord_role_id' => $role->discord_role_id,
                    'target_discord_user_id' => $targetId,
                ],
                'status' => 'success',
                'source' => 'discord_bot',
            ]);
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent("🗑️ Revoked **{$role->role_name}** from <@{$targetId}>."),
                true
            );
            return;
        }

        if ($subName === 'link-discord') {
            $discordRoleId = (string) $subOpts['discord_role'];
            $role->discord_role_id = $discordRoleId;
            $role->save();
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent("🔗 Linked **{$role->role_name}** to <@&{$discordRoleId}>."),
                true
            );
        }
    }

    // ─── BUTTON: OPEN TICKET ─────────────────────────────────────────────────

    private function handleOpenTicketButton(Interaction $interaction, Discord $discord): void
    {
        $guild = $interaction->guild;
        $user = $interaction->member->user;
        $userId = (string) $user->id;

        if (isset($this->activeTickets[$userId]) && $guild->channels->get('id', $this->activeTickets[$userId])) {
            $interaction->respondWithMessage(
                MessageBuilder::new()->setContent("You already have an active ticket: <#{$this->activeTickets[$userId]}>"),
                true
            );
            return;
        }

        $interaction->acknowledgeWithResponse(true)->done(function () use ($interaction, $discord, $guild, $user, $userId) {
            $maxNum = 0;
            foreach ($guild->channels as $ch) {
                if (preg_match('/-ticket-(\d+)-/', (string) $ch->name, $m)) {
                    $maxNum = max($maxNum, (int) $m[1]);
                }
            }

            $safeUser = preg_replace('/[^a-z0-9_-]/', '', strtolower($user->username)) ?: 'user';
            $channelName = 'open-ticket-' . ($maxNum + 1) . '-' . substr($safeUser, 0, 20);

            $channel = $guild->channels->create([
                'name' => $channelName,
                'type' => Channel::TYPE_TEXT,
                'parent_id' => $this->botConfig?->get('ticket_category_id') ?: null,
                'permission_overwrites' => [
                    ['id' => $guild->id, 'type' => 0, 'deny' => (string) (1 << 10)], // Deny VIEW_CHANNEL
                    ['id' => $userId, 'type' => 1, 'allow' => (string) ((1 << 10) | (1 << 11) | (1 << 14) | (1 << 15))],
                    ['id' => $discord->user->id, 'type' => 1, 'allow' => (string) ((1 << 10) | (1 << 11) | (1 << 4))],
                ],
            ]);

            $guild->channels->save($channel)->done(function (Channel $created) use ($interaction, $discord, $user, $userId) {
                $this->activeTickets[$userId] = (string) $created->id;

                AuditLogger::record([
                    'action' => 'TICKET_CHANNEL_OPENED',
                    'action_category' => 'TICKETS',
                    'user_id' => $userId,
                    'username' => (string) ($user->username ?? $userId),
                    'target_id' => (string) $created->id,
                    'target_type' => 'ticket_channel',
                    'target_name' => (string) $created->name,
                    'new_value' => (string) $created->name,
                    'details' => [
                        'guild_id' => (string) ($interaction->guild_id ?? ''),
                        'channel_id' => (string) $created->id,
                        'channel_name' => (string) $created->name,
                    ],
                    'status' => 'success',
                    'source' => 'discord_bot',
                ]);

                $embed = new Embed($discord);
                $embed->setTitle('Verification Ticket Created')
                    ->setColor(0xFEE75C)
                    ->setDescription(
                        "Welcome <@{$userId}>!\n\n" .
                        "Please send in **ONE message**:\n" .
                        "1️⃣ Your **in-game name** (text)\n" .
                        "2️⃣ A **screenshot** of your Modern Warships profile\n\n" .
                        "Example: `PlayerName123` + attached profile screenshot."
                    )
                    ->setFooter('Send your details in ONE message with the screenshot attached')
                    ->setTimestamp();

                $created->sendMessage(MessageBuilder::new()->addEmbed($embed));
                $interaction->updateOriginalResponse(
                    MessageBuilder::new()->setContent("Ticket created: <#{$created->id}>")
                );
            }, function (\Throwable $e) use ($interaction) {
                $interaction->updateOriginalResponse(
                    MessageBuilder::new()->setContent('Failed to create ticket channel: ' . $e->getMessage())
                );
            });
        });
    }

    // ─── MESSAGE: TICKET VERIFICATION + OCR ──────────────────────────────────

    private function handleTicketVerificationMessage(
        Message $message,
        Discord $discord,
        OcrService $ocr,
        MediaStorageService $storage
    ): void {
        $user = $message->author;
        $userId = (string) $user->id;

        // Rate limit: 60s cooldown via Laravel Cache
        $rateKey = "ticket_rate_limit:{$userId}";
        if (Cache::has($rateKey)) {
            $message->reply('⏳ Please wait 60 seconds before submitting another verification.');
            return;
        }

        // Duplicate pending ticket check
        $pending = VerificationTicket::where('discord_users_id', $userId)->where('ticket_status', 'PENDING')->first();
        if ($pending) {
            $message->reply('⚠️ You already have a pending verification ticket. Please wait for staff review.');
            return;
        }

        $attachment = $message->attachments->first();
        if (!$attachment || !str_starts_with((string) ($attachment->content_type ?? ''), 'image/')) {
            $message->reply('❌ Please attach a valid image screenshot (PNG, JPG, WEBP).');
            return;
        }
        if (($attachment->size ?? 0) > 5 * 1024 * 1024) {
            $message->reply('❌ Screenshot exceeds the 5MB limit.');
            return;
        }

        Cache::put($rateKey, true, 60);

        $res = Http::timeout(20)->get($attachment->url);
        if (!$res->successful()) {
            $message->reply('❌ Failed to download your screenshot. Please try uploading again.');
            return;
        }

        $binary = $res->body();
        $ocrResult = $ocr->extractProfile($binary, (string) $attachment->content_type);
        $data = $ocrResult['data'] ?? [];

        $ext = pathinfo((string) $attachment->filename, PATHINFO_EXTENSION) ?: 'png';
        $publicPath = $storage->store($binary, "verification-attachments/{$userId}-" . time() . ".{$ext}");

        DiscordUser::updateOrCreate(
            ['discord_users_id' => $userId],
            ['username' => $user->username, 'joined_at' => now()]
        );

        $rawContent = trim(preg_replace('/[<>"\';\\\\]/', '', (string) $message->content));
        $inGameName = $rawContent !== '' ? mb_substr($rawContent, 0, 50) : ($data['playerName'] ?? 'N/A');

        $ticket = VerificationTicket::create([
            'discord_users_id' => $userId,
            'in_game_name' => $inGameName,
            'permanent_image_url' => $publicPath,
            'extracted_text' => $ocrResult['rawText'] ?? null,
            'player_id' => $data['playerId'] ?? null,
            'player_name' => $data['playerName'] ?? null,
            'player_level' => $data['playerLevel'] ?? null,
            'ticket_status' => 'PENDING',
        ]);

        AuditLogger::record([
            'action' => 'TICKET_SUBMITTED',
            'action_category' => 'TICKETS',
            'user_id' => $userId,
            'username' => (string) ($user->username ?? $userId),
            'target_id' => (string) $ticket->verification_tickets_id,
            'target_type' => 'ticket',
            'target_name' => $inGameName,
            'new_value' => 'PENDING',
            'details' => [
                'ticket_id' => (string) $ticket->verification_tickets_id,
                'discord_users_id' => $userId,
                'channel_id' => (string) ($message->channel_id ?? ''),
                'guild_id' => (string) ($message->guild_id ?? ''),
                'player_id' => $data['playerId'] ?? null,
                'player_name' => $data['playerName'] ?? null,
                'player_level' => $data['playerLevel'] ?? null,
                'ocr_confidence' => $data['confidence'] ?? 'low',
                'image_url' => $publicPath,
            ],
            'status' => 'success',
            'source' => 'discord_bot',
            'global_departemen_id' => $ticket->global_departemen_id,
        ]);

        Notification::create([
            'type' => 'ticket_new',
            'title' => 'New Verification Ticket',
            'message' => "{$user->username} submitted verification for {$inGameName}",
            'link' => '/tickets',
            'icon' => '🎫',
            'meta' => ['ticket_id' => $ticket->verification_tickets_id],
        ]);

        // Auto-assign verified role if configured
        if ($verifiedRoleId = $this->botConfig?->get('verified_role_id')) {
            $message->member?->addRole($verifiedRoleId);
        }

        $desc = "**In-Game Name:** `{$inGameName}`\n**Status:** `PENDING`\n";
        if (!empty($data['playerId']) || !empty($data['playerName'])) {
            $desc .= "\n**🤖 Auto-Extracted OCR Data:**\n";
            $desc .= "• **Player ID:** `" . ($data['playerId'] ?? '-') . "`\n";
            $desc .= "• **Player Name:** `" . ($data['playerName'] ?? '-') . "`\n";
            $desc .= "• **Level:** `" . ($data['playerLevel'] ?? '-') . "`\n";
            $desc .= "• **Confidence:** `" . ($data['confidence'] ?? 'low') . "`";
        }

        $embed = new Embed($discord);
        $embed->setTitle('✅ Verification Submitted')
            ->setColor(0x3ECF8E)
            ->setDescription($desc)
            ->setFooter('You will be notified when your verification is processed')
            ->setTimestamp();

        $message->reply(MessageBuilder::new()->addEmbed($embed));
    }

    // ─── MESSAGE: AUTO SCOREBOARD RECORD ─────────────────────────────────────

    private function handleAutoScoreboardMessage(
        Message $message,
        Discord $discord,
        OcrService $ocr,
        MediaStorageService $storage,
        BattleRecordService $battleRecords
    ): void {
        $attachment = $message->attachments->first();
        if (!$attachment || !str_starts_with((string) ($attachment->content_type ?? ''), 'image/')) {
            return;
        }

        $res = Http::timeout(20)->get($attachment->url);
        if (!$res->successful()) {
            return;
        }

        $binary = $res->body();
        $digits = preg_replace('/[^0-9]/', '', (string) $message->content);
        $ocrResult = $ocr->extractScoreboard($binary, (string) $attachment->content_type, [
            'discordUsername' => $message->author->username,
            'inputDamage' => $digits !== '' ? (int) $digits : null,
        ]);
        $parsed = $ocrResult['data'];

        if (empty($parsed['damage']) || $parsed['damage'] <= 0) {
            return;
        }

        $ext = pathinfo((string) $attachment->filename, PATHINFO_EXTENSION) ?: 'png';
        $screenshotPath = $storage->store($binary, "records/{$message->author->id}-" . time() . ".{$ext}");

        $save = $battleRecords->saveRecord([
            'discord_users_id' => (string) $message->author->id,
            'verification_players_id' => $parsed['playerId'],
            'player_name' => $parsed['playerName'],
            'ship_name' => $parsed['shipName'],
            'ship_class' => $parsed['shipClass'],
            'damage' => $parsed['damage'],
            'kills' => $parsed['kills'],
            'assists' => $parsed['assists'],
            'map_name' => $parsed['mapName'],
            'screenshot_url' => $screenshotPath,
            'extracted_ocr_text' => $ocrResult['rawText'],
            'raw_ocr_data' => $parsed,
        ]);

        $message->react('✅');

        if ($save['isNewClanRecord']) {
            $dmgFmt = number_format($parsed['damage']);
            $message->reply("🏆 **NEW CLAN RECORD!** <@{$message->author->id}> set the **#1 Damage Record** for **{$parsed['shipName']}** with **`{$dmgFmt}`** damage!");
        }
    }

    private function extractOptions(Interaction $interaction): array
    {
        $map = [];
        if ($interaction->data && $interaction->data->options) {
            foreach ($interaction->data->options as $opt) {
                $map[$opt->name] = $opt->value;
            }
        }
        return $map;
    }
}
