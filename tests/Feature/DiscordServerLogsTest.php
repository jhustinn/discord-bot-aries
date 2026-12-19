<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\BotSetting;
use App\Models\DiscordBotServer;
use App\Models\DiscordGuild;
use App\Models\GlobalDepartemen;
use App\Models\User;
use App\Services\Discord\DiscordAuditActionMap;
use App\Services\Discord\DiscordRestService;
use App\Services\Discord\DiscordServerLogger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DiscordServerLogsTest extends TestCase
{
    use RefreshDatabase;

    private function seedBotGuildAndSuperAdmin(): array
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();

        $bot = BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'label' => 'Audit Log Test Bot',
            'discord_application_id' => '999000111222333444',
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.test.discord_token_value',
            'guild_id' => '770004215678369883',
            'is_active' => true,
            'is_primary' => true,
        ]);

        DiscordGuild::withoutGlobalScope('departemen')->create([
            'discord_guilds_id' => '770004215678369883',
            'global_departemen_id' => $dep->global_departemen_id,
            'name' => 'ARIES Test Server',
            'member_count' => 88,
            'is_active' => true,
        ]);

        DiscordBotServer::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '770004215678369883',
            'server_name' => 'ARIES Test Server',
            'is_active' => true,
            'is_default_server' => true,
        ]);

        $super = User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_SUPERADMIN,
            'name' => 'Server Log Super Admin',
            'email' => 'serverlog-super@aries.test',
            'password' => 'secret123',
            'is_active' => true,
        ]);

        return [$dep, $bot, $super];
    }

    public function test_action_map_snowflake_and_change_summary(): void
    {
        $ban = DiscordAuditActionMap::describe(22);
        $this->assertSame('MEMBER_BAN_ADD', $ban['action']);
        $this->assertSame('MODERATION', $ban['category']);
        $this->assertSame('warning', $ban['status']);

        $kick = DiscordAuditActionMap::describe(20);
        $this->assertSame('MEMBER_KICK', $kick['action']);

        $role = DiscordAuditActionMap::describe(25);
        $this->assertSame('MEMBER_ROLE_UPDATE', $role['action']);
        $this->assertSame('ROLES', $role['category']);

        $channel = DiscordAuditActionMap::describe(11);
        $this->assertSame('CHANNEL_UPDATE', $channel['action']);

        $automod = DiscordAuditActionMap::describe(143);
        $this->assertSame('AUTO_MODERATION_BLOCK_MESSAGE', $automod['action']);

        $unknown = DiscordAuditActionMap::describe(999);
        $this->assertSame('DISCORD_AUDIT_999', $unknown['action']);
        $this->assertSame('DISCORD', $unknown['category']);

        // Snowflake timestamp check
        $iso = DiscordAuditActionMap::snowflakeToIso8601('1300000000000000000');
        $this->assertNotNull($iso);
        $this->assertStringContainsString('2024-', $iso);
        $this->assertNull(DiscordAuditActionMap::snowflakeToIso8601('not-a-snowflake'));
        $this->assertNull(DiscordAuditActionMap::snowflakeToIso8601('100'));

        // Summarize changes (including role $add / $remove)
        $summary = DiscordAuditActionMap::summarizeChanges([
            ['key' => 'name', 'old_value' => 'general-old', 'new_value' => 'general-new'],
            ['key' => '$add', 'new_value' => [['id' => '1', 'name' => 'Officer']]],
            ['key' => '$remove', 'new_value' => [['id' => '2', 'name' => 'Recruit']]],
        ]);
        $this->assertSame('general-old', $summary['old_value']['name']);
        $this->assertSame('general-new', $summary['new_value']['name']);
        $this->assertSame(['Officer'], $summary['new_value']['roles_added']);
        $this->assertSame(['Recruit'], $summary['old_value']['roles_removed']);
        $this->assertCount(3, $summary['formatted_changes']);
    }

    public function test_server_logger_diff_helpers(): void
    {
        $noOp = DiscordServerLogger::buildChannelDiff(
            ['name' => 'general', 'topic' => 'Welcome', 'nsfw' => false],
            ['name' => 'general', 'topic' => 'Welcome', 'nsfw' => false]
        );
        $this->assertNull($noOp);

        $chDiff = DiscordServerLogger::buildChannelDiff(
            ['name' => 'general', 'topic' => 'Old', 'rate_limit_per_user' => 0],
            ['name' => 'announcements', 'topic' => 'New', 'rate_limit_per_user' => 5]
        );
        $this->assertNotNull($chDiff);
        $this->assertSame(['name' => 'general', 'topic' => 'Old', 'rate_limit_per_user' => 0], $chDiff['old']);
        $this->assertSame(['name' => 'announcements', 'topic' => 'New', 'rate_limit_per_user' => 5], $chDiff['new']);

        $roleDiff = DiscordServerLogger::buildRoleDiff(
            ['name' => 'Member', 'color' => 100, 'hoist' => false],
            ['name' => 'Member', 'color' => 255, 'hoist' => true]
        );
        $this->assertNotNull($roleDiff);
        $this->assertSame(['color' => 100, 'hoist' => false], $roleDiff['old']);
        $this->assertSame(['color' => 255, 'hoist' => true], $roleDiff['new']);
    }

    public function test_get_guild_audit_logs_parses_entries_and_handles_403(): void
    {
        $this->seedBotGuildAndSuperAdmin();

        Http::fake([
            'https://discord.com/api/v10/guilds/770004215678369883/audit-logs*' => Http::sequence()
                ->push([
                    'audit_log_entries' => [
                        [
                            'id' => '1310000000000000001',
                            'action_type' => 22,
                            'user_id' => '111111111111111111',
                            'target_id' => '222222222222222222',
                            'reason' => 'Spamming links',
                            'changes' => [],
                            'options' => [],
                        ],
                        [
                            'id' => '1310000000000000002',
                            'action_type' => 11,
                            'user_id' => '111111111111111111',
                            'target_id' => '333333333333333333',
                            'changes' => [
                                ['key' => 'name', 'old_value' => 'lobby', 'new_value' => 'main-lobby'],
                            ],
                        ],
                    ],
                    'users' => [
                        ['id' => '111111111111111111', 'username' => 'mod_alice', 'global_name' => 'Alice Mod', 'avatar' => null, 'bot' => false],
                        ['id' => '222222222222222222', 'username' => 'spammer_bob', 'global_name' => 'Bob', 'avatar' => null, 'bot' => false],
                    ],
                    'webhooks' => [],
                    'threads' => [],
                ], 200)
                ->push(['message' => 'Missing Permissions', 'code' => 50013], 403),
        ]);

        $discord = app(DiscordRestService::class);
        $entries = $discord->getGuildAuditLogs('770004215678369883', 50, null, true);

        $this->assertCount(2, $entries);
        $this->assertSame('MEMBER_BAN_ADD', $entries[0]['action']);
        $this->assertSame('Alice Mod', $entries[0]['executor']['displayName']);
        $this->assertSame('Bob (@spammer_bob)', $entries[0]['target_name']);
        $this->assertSame('Spamming links', $entries[0]['reason']);
        $this->assertSame('ARIES Test Server', $entries[0]['guild_name']);
        $this->assertNotNull($entries[0]['created_at']);

        $this->assertSame('CHANNEL_UPDATE', $entries[1]['action']);
        $this->assertSame('main-lobby', $entries[1]['target_name']);
        $this->assertStringContainsString('lobby', (string) $entries[1]['old_value']);

        // 403 permission error returns friendly message
        $forbidden = $discord->getGuildAuditLogs('770004215678369883', 50, null, true);
        $this->assertSame([], $forbidden);
        $this->assertStringContainsString('VIEW_AUDIT_LOG', (string) $discord->getLastError());
    }

    public function test_tickets_page_renders_discord_server_tab_props(): void
    {
        [, , $super] = $this->seedBotGuildAndSuperAdmin();

        $res = $this->actingAs($super)->get('/tickets?tab=discord_server');
        $res->assertOk();
        $res->assertSee('discord_server', false);
        $res->assertSee('770004215678369883', false);
        $res->assertSee('ARIES Test Server', false);
    }

    public function test_sync_discord_logs_persists_cleanly_and_deduplicates(): void
    {
        [, , $super] = $this->seedBotGuildAndSuperAdmin();

        Http::fake([
            'https://discord.com/api/v10/guilds/770004215678369883/audit-logs*' => Http::response([
                'audit_log_entries' => [
                    [
                        'id' => '1320000000000000101',
                        'action_type' => 20,
                        'user_id' => '111111111111111111',
                        'target_id' => '222222222222222222',
                        'reason' => 'Inactive member',
                    ],
                    [
                        'id' => '1320000000000000102',
                        'action_type' => 30,
                        'user_id' => '111111111111111111',
                        'target_id' => '444444444444444444',
                        'changes' => [
                            ['key' => 'name', 'new_value' => 'Squad Alpha'],
                        ],
                    ],
                ],
                'users' => [
                    ['id' => '111111111111111111', 'username' => 'mod_alice', 'global_name' => 'Alice Mod', 'avatar' => null],
                    ['id' => '222222222222222222', 'username' => 'inactive_joe', 'global_name' => 'Joe', 'avatar' => null],
                ],
                'webhooks' => [],
                'threads' => [],
            ], 200),
        ]);

        // First sync inserts both entries + 1 summary entry
        $this->actingAs($super)
            ->post('/tickets/logs/sync-discord', ['guild_id' => '770004215678369883', 'limit' => 50])
            ->assertRedirect()
            ->assertSessionHas('success');

        $synced = AuditLog::withoutGlobalScope('departemen')
            ->where('action', 'MEMBER_KICK')
            ->where('user_id', '111111111111111111')
            ->firstOrFail();

        $this->assertSame('discord_server', $synced->details['source'] ?? null);
        $this->assertSame('Alice Mod', $synced->username);
        $this->assertSame('Inactive member', $synced->details['reason'] ?? null);
        $this->assertSame('1320000000000000101', $synced->details['discord_audit_entry_id'] ?? null);
        // Must NOT pollute Discord moderator row with web admin email/IP
        $this->assertArrayNotHasKey('actor_email', $synced->details);
        $this->assertArrayNotHasKey('ip_address', $synced->details);
        // Preserves Discord Snowflake year (~2024)
        $this->assertSame(DiscordAuditActionMap::snowflakeToIso8601('1320000000000000101'), $synced->created_at?->utc()->toIso8601String());

        $this->assertDatabaseHas('system.system_audit_logs', [
            'action' => 'DISCORD_SERVER_LOGS_SYNCED',
        ]);

        // Second sync MUST deduplicate (still exactly 2 discord_server rows)
        $this->actingAs($super)
            ->post('/tickets/logs/sync-discord', ['guild_id' => '770004215678369883', 'limit' => 50])
            ->assertRedirect()
            ->assertSessionHas('success');

        $countKick = AuditLog::withoutGlobalScope('departemen')->where('action', 'MEMBER_KICK')->count();
        $countRole = AuditLog::withoutGlobalScope('departemen')->where('action', 'ROLE_CREATE')->count();
        $this->assertSame(1, $countKick);
        $this->assertSame(1, $countRole);
    }

    public function test_discord_logs_page_is_accessible_backward_compatibly_for_super_and_dept_admin(): void
    {
        [$dep, , $super] = $this->seedBotGuildAndSuperAdmin();

        $plan = \App\Models\GlobalSubscriptionPlan::where('code', 'enterprise')->first()
            ?? \App\Models\GlobalSubscriptionPlan::orderByDesc('sort_order')->first();
        if ($plan && !\App\Models\GlobalDepartemenSubscription::where('global_departemen_id', $dep->global_departemen_id)->exists()) {
            \App\Models\GlobalDepartemenSubscription::create([
                'global_departemen_id' => $dep->global_departemen_id,
                'global_subscription_plans_id' => $plan->global_subscription_plans_id,
                'status' => \App\Models\GlobalDepartemenSubscription::STATUS_ACTIVE,
                'billing_cycle' => 'lifetime',
                'starts_at' => now(),
            ]);
        }

        // Simulate legacy Dept Admin whose allowed_menus predates 'discord-logs'
        $deptAdmin = User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_ADMIN,
            'name' => 'Legacy Dept Admin',
            'email' => 'legacy-dept@aries.test',
            'password' => 'secret123',
            'is_active' => true,
            'allowed_menus' => ['dashboard', 'discord-members', 'channels', 'tickets'],
        ]);

        $this->actingAs($super)->get('/discord/logs')->assertOk()->assertSee('Discord\/Logs', false);
        $this->actingAs($deptAdmin)->get('/discord/logs')->assertOk()->assertSee('Discord\/Logs', false);
    }

    public function test_discord_activity_sync_all_persists_audit_chat_and_members_and_deduplicates(): void
    {
        [, , $super] = $this->seedBotGuildAndSuperAdmin();

        Http::fake([
            'https://discord.com/api/v10/guilds/770004215678369883/audit-logs*' => Http::response([
                'audit_log_entries' => [
                    [
                        'id' => '1330000000000000201',
                        'action_type' => 20,
                        'user_id' => '111111111111111111',
                        'target_id' => '222222222222222222',
                        'reason' => 'Raid cleanup',
                    ],
                ],
                'users' => [
                    ['id' => '111111111111111111', 'username' => 'mod_alice', 'global_name' => 'Alice Mod', 'avatar' => null],
                    ['id' => '222222222222222222', 'username' => 'raider_x', 'global_name' => 'Raider X', 'avatar' => null],
                ],
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/channels' => Http::response([
                ['id' => '555555555555555555', 'name' => 'general-chat', 'type' => 0, 'position' => 1],
            ], 200),
            'https://discord.com/api/v10/channels/555555555555555555/messages*' => Http::response([
                [
                    'id' => '888888888888888801',
                    'channel_id' => '555555555555555555',
                    'content' => 'Halo semua, clan war jam 20:00!',
                    'timestamp' => '2026-12-19T05:00:00+00:00',
                    'author' => ['id' => '333333333333333333', 'username' => 'captain_jay', 'global_name' => 'Captain Jay', 'avatar' => null, 'bot' => false],
                    'attachments' => [],
                ],
                [
                    'id' => '888888888888888802',
                    'channel_id' => '555555555555555555',
                    'content' => 'Bot auto message ignored',
                    'timestamp' => '2026-12-19T05:01:00+00:00',
                    'author' => ['id' => '999000111222333444', 'username' => 'aries_bot', 'bot' => true],
                    'attachments' => [],
                ],
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/members*' => Http::response([
                [
                    'user' => ['id' => '444444444444444444', 'username' => 'new_recruit', 'global_name' => 'New Recruit', 'avatar' => null, 'bot' => false],
                    'nick' => null,
                    'joined_at' => '2026-12-18T12:00:00+00:00',
                    'roles' => [],
                ],
            ], 200),
        ]);

        // First sync pulls audit + chat + member join
        $this->actingAs($super)
            ->post('/discord/logs/sync', ['guild_id' => '770004215678369883', 'scope' => 'all'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(1, AuditLog::withoutGlobalScope('departemen')->where('action', 'MEMBER_KICK')->count());
        $chatLog = AuditLog::withoutGlobalScope('departemen')->where('action', 'SERVER_MESSAGE_SENT')->firstOrFail();
        $this->assertSame('CHAT', $chatLog->action_category);
        $this->assertSame('Halo semua, clan war jam 20:00!', $chatLog->new_value);
        $this->assertSame(
            'https://discord.com/channels/770004215678369883/555555555555555555/888888888888888801',
            $chatLog->details['jump_url'] ?? null
        );
        $this->assertSame(1, AuditLog::withoutGlobalScope('departemen')->where('action', 'SERVER_MEMBER_JOINED')->count());

        // Second sync MUST deduplicate all 3 record types
        $this->actingAs($super)
            ->post('/discord/logs/sync', ['guild_id' => '770004215678369883', 'scope' => 'all'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(1, AuditLog::withoutGlobalScope('departemen')->where('action', 'MEMBER_KICK')->count());
        $this->assertSame(1, AuditLog::withoutGlobalScope('departemen')->where('action', 'SERVER_MESSAGE_SENT')->count());
        $this->assertSame(1, AuditLog::withoutGlobalScope('departemen')->where('action', 'SERVER_MEMBER_JOINED')->count());
    }

    public function test_only_superadmin_can_clear_discord_server_logs(): void
    {
        [$dep, , $super] = $this->seedBotGuildAndSuperAdmin();

        $deptAdmin = User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_ADMIN,
            'name' => 'Clear Forbidden Admin',
            'email' => 'clear-forbid@aries.test',
            'password' => 'secret123',
            'is_active' => true,
            'allowed_menus' => ['discord-logs', 'channels'],
        ]);

        AuditLog::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'action' => 'SERVER_MESSAGE_SENT',
            'action_category' => 'CHAT',
            'user_id' => '333',
            'username' => 'Tester',
            'details' => ['source' => 'discord_server', 'guild_id' => '770004215678369883'],
            'status' => 'success',
        ]);

        $this->actingAs($deptAdmin)->delete('/discord/logs/clear')->assertForbidden();
        $this->actingAs($super)->delete('/discord/logs/clear', ['guild_id' => '770004215678369883', 'category' => 'CHAT'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(0, AuditLog::withoutGlobalScope('departemen')->where('action', 'SERVER_MESSAGE_SENT')->count());
        $this->assertDatabaseHas('system.system_audit_logs', ['action' => 'DISCORD_SERVER_LOGS_CLEARED']);
    }
}
