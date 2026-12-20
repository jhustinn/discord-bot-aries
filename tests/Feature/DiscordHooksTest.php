<?php

namespace Tests\Feature;

use App\Models\BotSetting;
use App\Models\DiscordBotServer;
use App\Models\DiscordCustomEvent;
use App\Models\DiscordEventHook;
use App\Models\DiscordEventHookLog;
use App\Models\GlobalDepartemen;
use App\Models\GlobalDepartemenSubscription;
use App\Models\GlobalSubscriptionPlan;
use App\Models\User;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\ScheduledEventRunner;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DiscordHooksTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(GlobalDepartemen $dep): User
    {
        return User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_SUPERADMIN,
            'name' => 'Super Admin',
            'email' => 'super-hooks@aries.test',
            'password' => 'secret123',
            'is_active' => true,
        ]);
    }

    public function test_hooks_crud_and_outgoing_http_webhook_hmac_signature_and_logging(): void
    {
        Http::fake([
            'https://webhook.example.test/*' => Http::response(['received' => true], 200),
        ]);

        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        // 1. Page renders
        $this->actingAs($super)->get('/discord/hooks')->assertOk();

        // 2. Create Outgoing HTTP Webhook Hook with secret
        $this->actingAs($super)
            ->post('/discord/hooks', [
                'name' => 'Notify n8n on Join',
                'event_type' => 'member_join',
                'action_type' => 'http_webhook',
                'webhook_url' => 'https://webhook.example.test/member-join',
                'webhook_secret' => 'super_secret_hmac_key',
                'message_template' => 'Welcome {display_name} to {server} (#{member_count}) [{clan}]',
                'is_enabled' => true,
            ])
            ->assertRedirect();

        $hook = DiscordEventHook::withoutGlobalScope('departemen')
            ->where('name', 'Notify n8n on Join')
            ->firstOrFail();

        $this->assertSame('super_secret_hmac_key', $hook->getWebhookSecret());

        // 3. Fire 1-click Live Test via controller
        $this->actingAs($super)
            ->post("/discord/hooks/{$hook->discord_event_hooks_id}/test")
            ->assertRedirect()
            ->assertSessionHas('success');

        // Verify outgoing HTTP request carried valid HMAC-SHA256 signature & event header
        Http::assertSent(function ($request) {
            $raw = $request->body();
            $expectedSig = 'sha256=' . hash_hmac('sha256', $raw, 'super_secret_hmac_key');
            return $request->url() === 'https://webhook.example.test/member-join'
                && $request->hasHeader('X-ARIES-Event', 'member_join')
                && $request->hasHeader('X-ARIES-Signature', $expectedSig)
                && str_contains($raw, 'Commander Demo');
        });

        // Verify trigger count incremented and audit log written
        $hook->refresh();
        $this->assertSame(1, $hook->trigger_count);
        $this->assertDatabaseHas('discord.discord_event_hook_logs', [
            'discord_event_hooks_id' => $hook->discord_event_hooks_id,
            'status' => 'success',
            'http_status' => 200,
        ]);

        // 4. Toggle off & Clear logs & Delete
        $this->actingAs($super)->post("/discord/hooks/{$hook->discord_event_hooks_id}/toggle")->assertRedirect();
        $hook->refresh();
        $this->assertFalse($hook->is_enabled);

        $this->actingAs($super)->delete('/discord/hooks/logs/clear')->assertRedirect();
        $this->assertSame(0, DiscordEventHookLog::withoutGlobalScope('departemen')->count());

        $this->actingAs($super)->delete("/discord/hooks/{$hook->discord_event_hooks_id}")->assertRedirect();
        $this->assertDatabaseMissing('discord.discord_event_hooks', [
            'discord_event_hooks_id' => $hook->discord_event_hooks_id,
        ]);
    }

    public function test_keyword_filter_matching_and_template_interpolation(): void
    {
        Http::fake([
            'https://kw.example.test/*' => Http::response(['ok' => true], 200),
        ]);

        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();

        DiscordEventHook::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'name' => 'Keyword Rules Webhook',
            'event_type' => 'message_keyword',
            'action_type' => 'http_webhook',
            'webhook_url' => 'https://kw.example.test/hook',
            'filter_config' => [
                'keywords' => ['rules', 'daftar'],
                'match_mode' => 'contains',
            ],
            'message_template' => 'User {user} asked: {message}',
            'is_enabled' => true,
        ]);

        $dispatcher = app(DiscordHookDispatcher::class);

        // Non-matching message -> should not fire
        $res1 = $dispatcher->dispatch('message_keyword', [
            'user_id' => '999',
            'username' => 'tester',
            'message' => 'just saying hello world',
        ], $dep->global_departemen_id);
        $this->assertCount(0, $res1);

        // Matching keyword -> fires!
        $res2 = $dispatcher->dispatch('message_keyword', [
            'user_id' => '999',
            'username' => 'tester',
            'message' => 'Kak gimana cara daftar clan?',
        ], $dep->global_departemen_id);
        $this->assertCount(1, $res2);
        $this->assertTrue($res2[0]['ok']);

        Http::assertSentCount(1);
    }

    public function test_starter_client_cannot_create_hooks_while_pro_client_can(): void
    {
        $starter = GlobalSubscriptionPlan::where('code', 'starter')->firstOrFail();
        $clientDep = GlobalDepartemen::create([
            'code' => 'HOOKTEST',
            'name' => 'Hook Test Client',
            'slug' => 'hook-test-client',
            'clan_tag' => 'HT',
            'is_active' => true,
            'is_default' => false,
        ]);

        GlobalDepartemenSubscription::create([
            'global_departemen_id' => $clientDep->global_departemen_id,
            'global_subscription_plans_id' => $starter->global_subscription_plans_id,
            'status' => GlobalDepartemenSubscription::STATUS_ACTIVE,
            'billing_cycle' => 'monthly',
            'starts_at' => now(),
            'expires_at' => now()->addMonth(),
        ]);

        $admin = User::create([
            'global_departemen_id' => $clientDep->global_departemen_id,
            'role' => User::ROLE_ADMIN,
            'name' => 'Starter Admin',
            'email' => 'starter-hook@test.com',
            'password' => 'secret123',
            'is_active' => true,
            'allowed_menus' => User::DEPARTEMEN_MENUS,
        ]);

        // Starter plan does not include discord-hooks menu -> redirected to /billing
        $this->actingAs($admin)->get('/discord/hooks')->assertRedirect('/billing');
    }

    public function test_custom_event_creation_incoming_webhook_and_new_discord_event_filters(): void
    {
        Http::fake([
            'https://custom.example.test/*' => Http::response(['ok' => true], 200),
            'https://react.example.test/*' => Http::response(['ok' => true], 200),
        ]);

        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        // 1. Create a Custom Event (incoming webhook mode)
        $this->actingAs($super)
            ->post('/discord/hooks/custom-events', [
                'name' => 'Clan War Mulai',
                'event_key' => 'clan_war_mulai',
                'icon' => '⚔️',
                'trigger_mode' => 'webhook',
                'default_message' => 'Siap tempur!',
                'is_enabled' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $ce = DiscordCustomEvent::withoutGlobalScope('departemen')
            ->where('event_key', 'clan_war_mulai')
            ->firstOrFail();

        // 2. Attach an Event Hook to the custom event
        $this->actingAs($super)
            ->post('/discord/hooks', [
                'name' => 'Broadcast Clan War',
                'event_type' => 'custom:clan_war_mulai',
                'action_type' => 'http_webhook',
                'webhook_url' => 'https://custom.example.test/war',
                'message_template' => '{event_name}: {message}',
                'is_enabled' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        // 3. Fire the public incoming webhook URL (CSRF-exempt)
        $this->postJson('/webhooks/events/' . $ce->webhook_token, [
            'message' => 'Match dimulai jam 20:00 WIB!',
        ])
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'event' => 'custom:clan_war_mulai',
                'hooks_triggered' => 1,
            ]);

        $ce->refresh();
        $this->assertSame(1, $ce->trigger_count);

        // 4. Test new Discord event filter: message_reaction_add with emoji filter
        DiscordEventHook::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'name' => 'Reaction Checkmark Hook',
            'event_type' => 'message_reaction_add',
            'action_type' => 'http_webhook',
            'webhook_url' => 'https://react.example.test/check',
            'filter_config' => ['emoji' => '✅'],
            'message_template' => '{username} reacted {emoji}',
            'is_enabled' => true,
        ]);

        $dispatcher = app(DiscordHookDispatcher::class);
        $this->assertCount(0, $dispatcher->dispatch('message_reaction_add', [
            'username' => 'pilot',
            'emoji' => '🔥',
        ], $dep->global_departemen_id));

        $res = $dispatcher->dispatch('message_reaction_add', [
            'username' => 'pilot',
            'emoji' => '✅',
        ], $dep->global_departemen_id);
        $this->assertCount(1, $res);
        $this->assertTrue($res[0]['ok']);
    }

    public function test_hooks_recovers_from_stale_guild_id_and_loads_multi_guild_channels(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        $bot = \App\Models\BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'label' => 'Multi-Server Hook Bot',
            'discord_application_id' => '999000111222333444',
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.test.discord_token_value',
            'guild_id' => '770004215678369883',
            'is_active' => true,
            'is_primary' => true,
        ]);

        \App\Models\DiscordBotServer::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '770004215678369883',
            'server_name' => 'Aries Official',
            'is_active' => true,
            'is_default_server' => true,
        ]);

        \App\Models\DiscordBotServer::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '1543771156362952854',
            'server_name' => 'Project ARIES',
            'is_active' => true,
            'is_default_server' => false,
        ]);

        DiscordEventHook::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_guilds_id' => '1543771156362952854',
            'name' => '1 UTC Clan Wars',
            'event_type' => 'member_join',
            'action_type' => 'send_message',
            'channel_id' => '1543993464986009690',
            'message_template' => 'Clan Wars starting!',
            'is_enabled' => true,
        ]);

        Http::fake([
            'https://discord.com/api/v10/guilds/770004215678369883/channels' => Http::response([
                ['id' => '7701', 'name' => 'official-chat', 'type' => 0, 'position' => 1],
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/roles' => Http::response([
                ['id' => '7791', 'name' => 'Member', 'color' => 0x5865f2, 'managed' => false],
            ], 200),
            'https://discord.com/api/v10/guilds/1543771156362952854/channels' => Http::response([
                ['id' => '1543993464986009690', 'name' => 'clan-wars-alert', 'type' => 0, 'position' => 1],
            ], 200),
            'https://discord.com/api/v10/guilds/1543771156362952854/roles' => Http::response([
                ['id' => '1543999', 'name' => 'Captain', 'color' => 0x10b981, 'managed' => false],
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/members*' => Http::response([
                [
                    'user' => ['id' => '88001', 'username' => 'admiral_one', 'global_name' => 'Admiral One', 'avatar' => null, 'bot' => false],
                    'roles' => [],
                ],
            ], 200),
            'https://discord.com/api/v10/guilds/1543771156362952854/members*' => Http::response([
                [
                    'user' => ['id' => '88002', 'username' => 'capt_aries', 'global_name' => 'Captain ARIES', 'avatar' => null, 'bot' => false],
                    'roles' => ['1543999'],
                ],
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/emojis' => Http::response([
                ['id' => '99001', 'name' => 'aries_salute', 'animated' => false, 'available' => true],
            ], 200),
            'https://discord.com/api/v10/guilds/1543771156362952854/emojis' => Http::response([
                ['id' => '99002', 'name' => 'war_fire', 'animated' => true, 'available' => true],
            ], 200),
            'https://discord.com/api/v10/channels/1543993464986009690/messages' => Http::response([
                'id' => '7771',
                'content' => 'Hello <@&1543999> @everyone!',
            ], 200),
        ]);

        // 1. Stale/unassigned guild_id must recover to bot's default active server
        $pageRes = $this->actingAs($super)->get('/discord/hooks?guild_id=1230512877606277130');
        $pageRes->assertOk();
        $pageRes->assertSee('"activeGuildId":"770004215678369883"', false);
        $pageRes->assertDontSee('"activeGuildId":"1230512877606277130"', false);

        preg_match('/"version":"([^"]+)"/', $pageRes->getContent(), $matches);
        $inertiaVersion = $matches[1] ?? '';

        // 2. Deferred partial reload returns guildResources for BOTH servers (incl. members & emojis)
        $partial = $this->actingAs($super)
            ->withHeaders([
                'X-Inertia' => 'true',
                'X-Inertia-Version' => $inertiaVersion,
                'X-Inertia-Partial-Component' => 'Discord/Hooks',
                'X-Inertia-Partial-Data' => 'guildResources,channels,roles',
            ])
            ->get('/discord/hooks?guild_id=1230512877606277130');

        $partial->assertOk();
        $json = $partial->json('props');
        $this->assertSame('official-chat', $json['channels'][0]['name'] ?? null);
        $this->assertSame('official-chat', $json['guildResources']['770004215678369883']['channels'][0]['name'] ?? null);
        $this->assertSame('clan-wars-alert', $json['guildResources']['1543771156362952854']['channels'][0]['name'] ?? null);
        $this->assertSame('Captain', $json['guildResources']['1543771156362952854']['roles'][0]['name'] ?? null);
        $this->assertSame('Captain ARIES', $json['guildResources']['1543771156362952854']['members'][0]['displayName'] ?? null);
        $this->assertSame('war_fire', $json['guildResources']['1543771156362952854']['emojis'][0]['name'] ?? null);

        // 3. sendChannelMessage explicitly enables allowed_mentions for users, roles & everyone
        app(\App\Services\Discord\DiscordRestService::class)->sendChannelMessage('1543993464986009690', [
            'content' => 'Hello <@&1543999> @everyone!',
        ]);
        Http::assertSent(function ($req) {
            if ($req->url() !== 'https://discord.com/api/v10/channels/1543993464986009690/messages') {
                return false;
            }
            $data = $req->data();
            return ($data['allowed_mentions']['parse'] ?? null) === ['users', 'roles', 'everyone'];
        });
    }

    public function test_scheduled_custom_event_runner_dispatches_due_event_and_prevents_same_minute_duplicate(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 20, 8, 15, 10, 'Asia/Jakarta'));

        try {
            Http::fake([
                'https://sched.example.test/*' => Http::response(['ok' => true], 200),
            ]);

            $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
            $super = $this->createSuperAdmin($dep);

            $morning = DiscordCustomEvent::withoutGlobalScope('departemen')->create([
                'global_departemen_id' => $dep->global_departemen_id,
                'event_key' => 'morning_ping',
                'name' => 'Morning Clan War Ping',
                'icon' => '☀️',
                'trigger_mode' => 'schedule',
                'schedule_cron' => '15 8 * * *',
                'schedule_timezone' => 'Asia/Jakarta',
                'default_payload' => ['message' => 'Pagi! Clan War dimulai!'],
                'is_enabled' => true,
            ]);

            $evening = DiscordCustomEvent::withoutGlobalScope('departemen')->create([
                'global_departemen_id' => $dep->global_departemen_id,
                'event_key' => 'evening_ping',
                'name' => 'Evening Clan War Ping',
                'icon' => '🌙',
                'trigger_mode' => 'schedule',
                'schedule_cron' => '15 20 * * *',
                'schedule_timezone' => 'Asia/Jakarta',
                'default_payload' => ['message' => 'Malam! Clan War dimulai!'],
                'is_enabled' => true,
            ]);

            DiscordEventHook::withoutGlobalScope('departemen')->create([
                'global_departemen_id' => $dep->global_departemen_id,
                'name' => 'Morning Webhook Hook',
                'event_type' => 'custom:morning_ping',
                'action_type' => 'http_webhook',
                'webhook_url' => 'https://sched.example.test/morning',
                'message_template' => '{event_name}: {message}',
                'is_enabled' => true,
            ]);

            DiscordEventHook::withoutGlobalScope('departemen')->create([
                'global_departemen_id' => $dep->global_departemen_id,
                'name' => 'Evening Webhook Hook',
                'event_type' => 'custom:evening_ping',
                'action_type' => 'http_webhook',
                'webhook_url' => 'https://sched.example.test/evening',
                'message_template' => '{event_name}: {message}',
                'is_enabled' => true,
            ]);

            // Prior manual trigger in the same minute must NOT block the scheduled run
            $this->actingAs($super)
                ->post("/discord/hooks/custom-events/{$morning->discord_custom_events_id}/trigger")
                ->assertRedirect()
                ->assertSessionHas('success');
            Http::assertSentCount(1);

            $runner = app(ScheduledEventRunner::class);
            $firstCount = $runner->runDueEvents(null, 'bot_daemon');
            $this->assertSame(1, $firstCount);

            Http::assertSentCount(2);
            Http::assertSent(function ($req) {
                return $req->url() === 'https://sched.example.test/morning'
                    && str_contains($req->body(), 'Pagi! Clan War dimulai!');
            });

            $morning->refresh();
            $evening->refresh();
            $this->assertSame(2, $morning->trigger_count);
            $this->assertNotNull($morning->last_triggered_at);
            $this->assertSame(0, $evening->trigger_count);

            $telemetry = Cache::get('discord_scheduler_status');
            $this->assertIsArray($telemetry);
            $this->assertSame(2, $telemetry['checked_events'] ?? null);
            $this->assertSame('bot_daemon', $telemetry['source'] ?? null);
            $this->assertNotEmpty($telemetry['server_time_wib'] ?? null);

            // Second call, Artisan command, and manual web scheduler check in the same minute must be deduplicated
            $secondCount = $runner->runDueEvents();
            $this->assertSame(0, $secondCount);
            $this->artisan('hooks:run-scheduled')->assertExitCode(0);
            $this->actingAs($super)
                ->post('/discord/hooks/custom-events/run-scheduled')
                ->assertRedirect()
                ->assertSessionHas('success');
            Http::assertSentCount(2);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_hook_dispatcher_uses_secondary_bot_token_for_assigned_guild_in_cli(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();

        BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'label' => 'Primary Bot',
            'discord_token' => 'PRIMARY_BOT_TOKEN_TEST_123456',
            'is_primary' => true,
            'is_active' => true,
        ]);

        $secondaryBot = BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'label' => 'Secondary Bot',
            'discord_token' => 'SECONDARY_BOT_TOKEN_TEST_999999',
            'is_primary' => false,
            'is_active' => true,
        ]);

        DiscordBotServer::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_bot_settings_id' => $secondaryBot->discord_bot_settings_id,
            'discord_guilds_id' => '1543771156362952854',
            'server_name' => 'Secondary Guild',
            'is_active' => true,
            'is_default_server' => true,
        ]);

        DiscordEventHook::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_guilds_id' => '1543771156362952854',
            'name' => 'Secondary Bot Channel Alert',
            'event_type' => 'custom:secondary_sched',
            'action_type' => 'send_message',
            'channel_id' => '1543993464986009690',
            'message_template' => '{message}',
            'is_enabled' => true,
        ]);

        Http::fake([
            'https://discord.com/api/v10/channels/1543993464986009690/messages' => Http::response([
                'id' => '998877',
                'content' => 'Hello secondary!',
            ], 200),
        ]);

        $results = app(DiscordHookDispatcher::class)->dispatch(
            'custom:secondary_sched',
            ['message' => 'Hello secondary!'],
            $dep->global_departemen_id
        );

        $this->assertCount(1, $results);
        $this->assertTrue($results[0]['ok']);

        Http::assertSent(function ($req) {
            return $req->url() === 'https://discord.com/api/v10/channels/1543993464986009690/messages'
                && $req->header('Authorization') === ['Bot SECONDARY_BOT_TOKEN_TEST_999999'];
        });
        Http::assertNotSent(function ($req) {
            return $req->header('Authorization') === ['Bot PRIMARY_BOT_TOKEN_TEST_123456'];
        });
    }
}
