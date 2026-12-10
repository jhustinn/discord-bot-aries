<?php

namespace Tests\Feature;

use App\Models\BattleRecord;
use App\Models\ClanSeason;
use App\Models\ClanTeam;
use App\Models\ClanWar;
use App\Models\DiscordBotCommand;
use App\Models\DiscordGuild;
use App\Models\DiscordUser;
use App\Models\GlobalDepartemen;
use App\Models\RbacPermission;
use App\Models\RbacRole;
use App\Models\RbacUserRole;
use App\Models\Ship;
use App\Models\User;
use App\Models\VerificationTicket;
use App\Models\VerificationTicketTranscript;
use App\Models\VerifiedPlayer;
use App\Services\DepartemenContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class InertiaPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_is_redirected_to_signin(): void
    {
        $response = $this->get('/');
        $response->assertRedirect('/signin');
    }

    public function test_signin_page_renders_inertia_component(): void
    {
        $response = $this->get('/signin');
        $response->assertStatus(200);
        $response->assertSee('Auth\/SignIn', false);
    }

    public function test_authenticated_admin_can_access_all_database_inertia_pages(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        $pages = [
            '/' => 'Dashboard\/Index',
            '/departemen' => 'Departemen\/Index',
            '/tickets' => 'Tickets\/Index',
            '/users' => 'Users\/Index',
            '/ships' => 'Ships\/Index',
            '/records' => 'Records\/Index',
            '/members' => 'Members\/Index',
            '/teams' => 'Teams\/Index',
            '/wars' => 'Wars\/Index',
            '/seasons' => 'Seasons\/Index',
            '/settings' => 'Settings\/Index',
            '/roles' => 'Roles\/Index',
            '/discord/members' => 'Discord\/Members',
            '/channels' => 'Channels\/Index',
            '/bot-monitor' => 'BotMonitor\/Index',
        ];

        foreach ($pages as $url => $component) {
            $response = $this->actingAs($user)->get($url);
            $response->assertStatus(200, "Failed rendering Inertia page {$url}");
            $response->assertSee($component, false);
        }
    }

    public function test_admin_can_save_bot_configuration_encrypted(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        $response = $this->actingAs($user)->post('/bot-monitor/config', [
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.test.token1234',
            'guild_id' => '1230512877606277130',
            'welcome_channel_id' => '1528937473936199761',
            'verified_role_id' => '1528941116257472683',
            'connect_after_save' => false,
        ]);

        $response->assertRedirect();
        $this->assertDatabaseHas('discord.discord_bot_settings', [
            'guild_id' => '1230512877606277130',
            'welcome_channel_id' => '1528937473936199761',
        ]);
    }

    public function test_multi_schema_database_models_and_relations_work(): void
    {
        // Schema: discord
        $guild = DiscordGuild::create([
            'discord_guilds_id' => '1230512877606277130',
            'name' => 'ARIES Clan Server',
            'member_count' => 120,
            'is_active' => true,
        ]);
        $this->assertDatabaseHas('discord.discord_guilds', ['discord_guilds_id' => $guild->discord_guilds_id]);

        $discordUser = DiscordUser::create([
            'discord_users_id' => '998877665544332211',
            'username' => 'admiral_aries',
            'is_verified' => true,
        ]);

        // Schema: auth
        $role = RbacRole::create([
            'role_name' => 'Fleet Commander',
            'role_slug' => 'fleet_commander',
            'color' => '#4F46E5',
            'is_active' => true,
        ]);
        $perm = RbacPermission::create([
            'permission_name' => 'Manage Wars',
            'permission_slug' => 'wars.manage',
            'category' => 'CLAN',
        ]);
        $role->permissions()->attach($perm->auth_permissions_id, [
            'auth_role_permissions_id' => (string) \Illuminate\Support\Str::uuid(),
            'global_departemen_id' => $role->global_departemen_id,
        ]);
        RbacUserRole::create([
            'discord_users_id' => $discordUser->discord_users_id,
            'auth_roles_id' => $role->auth_roles_id,
            'assigned_by' => 'System',
        ]);
        $this->assertCount(1, $role->fresh()->permissions);

        // Schema: verification
        $ticket = VerificationTicket::create([
            'discord_users_id' => $discordUser->discord_users_id,
            'in_game_name' => 'AdmiralAries',
            'player_id' => 'MW999001',
            'player_name' => 'AdmiralAries',
            'player_level' => 55,
            'ticket_status' => 'APPROVED',
        ]);
        VerificationTicketTranscript::create([
            'verification_tickets_id' => $ticket->verification_tickets_id,
            'message_count' => 2,
            'messages' => [['content' => 'Hello']],
            'plain_text' => 'Hello',
        ]);
        $player = VerifiedPlayer::create([
            'verification_players_id' => 'MW999001',
            'discord_users_id' => $discordUser->discord_users_id,
            'verification_tickets_id' => $ticket->verification_tickets_id,
            'player_name' => 'AdmiralAries',
            'player_level' => 55,
            'clan_tag' => 'ARIES',
            'status' => 'ACTIVE',
        ]);
        $this->assertEquals($ticket->verification_tickets_id, $player->ticket->verification_tickets_id);

        // Schema: game
        $ship = Ship::create([
            'name' => 'USS Zumwalt (DDG-1000)',
            'class' => 'destroyers',
            'tier' => 3,
            'category' => 'Shop',
            'is_active' => true,
        ]);
        $record = BattleRecord::create([
            'discord_users_id' => $discordUser->discord_users_id,
            'verification_players_id' => $player->verification_players_id,
            'game_ships_id' => $ship->game_ships_id,
            'player_name' => 'AdmiralAries',
            'ship_name' => $ship->name,
            'ship_class' => 'destroyers',
            'damage' => 2500000,
            'kills' => 4,
            'assists' => 2,
            'screenshot_url' => '/uploads/test.png',
            'status' => 'APPROVED',
            'is_ship_record' => true,
        ]);
        $this->assertEquals($ship->game_ships_id, $record->ship->game_ships_id);

        // Schema: clan
        $season = ClanSeason::create([
            'season_name' => 'Season 15',
            'season_number' => 15,
            'status' => 'ACTIVE',
        ]);
        $this->assertDatabaseHas('clan.clan_seasons', ['clan_seasons_id' => $season->clan_seasons_id]);

        $team = ClanTeam::create([
            'team_name' => 'ARIES Alpha',
            'team_tier' => 'T3',
            'is_active' => true,
        ]);
        $war = ClanWar::create([
            'clan_teams_id' => $team->clan_teams_id,
            'opponent_name' => 'NOVA Clan',
            'status' => 'SCHEDULED',
        ]);
        $this->assertEquals($team->clan_teams_id, $war->team->clan_teams_id);
    }

    public function test_global_departemen_multi_client_isolation_works(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        // 1. Default ARIES departemen exists
        $aries = GlobalDepartemen::where('code', 'ARIES')->firstOrFail();
        $this->assertTrue($aries->is_default);

        // Create master data under ARIES
        app(DepartemenContext::class)->setCurrent($aries->global_departemen_id);
        $ariesShip = Ship::create([
            'name' => 'USS Zumwalt (DDG-1000)',
            'class' => 'destroyers',
            'tier' => 3,
            'category' => 'Shop',
            'is_active' => true,
        ]);
        $this->assertEquals($aries->global_departemen_id, $ariesShip->global_departemen_id);

        // 2. Create second client NOVA via UI endpoint
        $res = $this->actingAs($user)->post('/departemen', [
            'code' => 'NOVA',
            'name' => 'NOVA Fleet',
            'clan_tag' => 'NOVA',
            'description' => 'Second independent clan client',
            'clone_master_data' => false,
        ]);
        $res->assertRedirect();

        $nova = GlobalDepartemen::where('code', 'NOVA')->firstOrFail();

        // 3. Switch context to NOVA -> ARIES ships must NOT leak into NOVA
        $switchRes = $this->actingAs($user)->post('/departemen/switch', [
            'global_departemen_id' => $nova->global_departemen_id,
        ]);
        $switchRes->assertRedirect();

        $this->assertEquals(0, Ship::count());

        // 4. Same ship name can exist independently in NOVA (per-departemen unique constraint)
        $novaShip = Ship::create([
            'name' => 'USS Zumwalt (DDG-1000)',
            'class' => 'destroyers',
            'tier' => 3,
            'category' => 'Market',
            'is_active' => true,
        ]);
        $this->assertEquals($nova->global_departemen_id, $novaShip->global_departemen_id);
        $this->assertEquals(1, Ship::count());

        // 5. Switch back to ARIES -> only ARIES ship is visible
        app(DepartemenContext::class)->setCurrent($aries->global_departemen_id);
        $this->assertEquals(1, Ship::count());
        $this->assertEquals('Shop', Ship::first()->category);
        $this->assertEquals(2, Ship::withoutGlobalScope('departemen')->count());
    }

    public function test_rbac_superadmin_vs_departemen_admin_isolation(): void
    {
        $aries = GlobalDepartemen::where('code', 'ARIES')->firstOrFail();

        $superAdmin = User::create([
            'name' => 'Super Owner',
            'email' => 'super@aries.com',
            'password' => Hash::make('secret123'),
            'role' => User::ROLE_SUPERADMIN,
            'global_departemen_id' => $aries->global_departemen_id,
            'is_active' => true,
        ]);

        // Create second departemen NOVA
        $nova = GlobalDepartemen::create([
            'code' => 'NOVA',
            'name' => 'NOVA Fleet',
            'slug' => 'nova-fleet',
            'clan_tag' => 'NOVA',
            'is_active' => true,
            'is_default' => false,
        ]);

        // Seed roles in auth.auth_roles (same table as /roles) for ARIES & NOVA
        $superRole = RbacRole::withoutGlobalScope('departemen')->firstOrCreate(
            ['global_departemen_id' => $aries->global_departemen_id, 'role_slug' => 'super_admin'],
            ['role_name' => 'Super Admin', 'is_system' => true, 'is_active' => true, 'color' => '#dc2626', 'icon' => '👑']
        );
        $ariesModRole = RbacRole::withoutGlobalScope('departemen')->firstOrCreate(
            ['global_departemen_id' => $aries->global_departemen_id, 'role_slug' => 'moderator'],
            ['role_name' => 'Moderator', 'is_system' => true, 'is_active' => true, 'color' => '#10b981', 'icon' => '🛡️']
        );
        $novaAdminRole = RbacRole::withoutGlobalScope('departemen')->firstOrCreate(
            ['global_departemen_id' => $nova->global_departemen_id, 'role_slug' => 'admin'],
            ['role_name' => 'Admin', 'is_system' => true, 'is_active' => true, 'color' => '#8b5cf6', 'icon' => '⚡']
        );

        // Seed 1 user in ARIES
        $ariesMod = User::create([
            'name' => 'Mod ARIES',
            'email' => 'mod@aries.com',
            'password' => Hash::make('secret123'),
            'role' => User::ROLE_ADMIN,
            'auth_roles_id' => $ariesModRole->auth_roles_id,
            'global_departemen_id' => $aries->global_departemen_id,
            'is_active' => true,
        ]);

        // Seed 1 ship in ARIES and 1 ship in NOVA
        Ship::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $aries->global_departemen_id,
            'name' => 'ARIES Flagship',
            'class' => 'battleships',
            'tier' => 3,
            'category' => 'Shop',
            'is_active' => true,
        ]);
        Ship::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $nova->global_departemen_id,
            'name' => 'NOVA Destroyer',
            'class' => 'destroyers',
            'tier' => 3,
            'category' => 'Market',
            'is_active' => true,
        ]);

        // Super Admin creates a NOVA Admin via /users using auth_roles_id from /roles
        $createRes = $this->actingAs($superAdmin)->post('/users', [
            'name' => 'Admin NOVA',
            'email' => 'admin@nova.com',
            'password' => 'secret123',
            'auth_roles_id' => $novaAdminRole->auth_roles_id,
            'global_departemen_id' => $nova->global_departemen_id,
            'allowed_menus' => ['dashboard', 'users', 'ships'],
            'is_active' => true,
        ]);
        $createRes->assertRedirect();

        $novaAdmin = User::where('email', 'admin@nova.com')->firstOrFail();
        $this->assertFalse($novaAdmin->isSuperAdmin());
        $this->assertEquals($nova->global_departemen_id, $novaAdmin->global_departemen_id);
        $this->assertEquals($novaAdminRole->auth_roles_id, $novaAdmin->auth_roles_id);

        // 1. Legacy redirects work cleanly
        $this->actingAs($superAdmin)->get('/admin-users')->assertRedirect('/users');
        $this->actingAs($superAdmin)->get('/discord-users')->assertRedirect('/discord/members');
        $this->actingAs($superAdmin)->get('/players')->assertRedirect('/members');

        // 2. Super Admin sees ALL departemen users on /users and can filter by ?departemen=
        $superUsersAll = $this->actingAs($superAdmin)->get('/users');
        $superUsersAll->assertStatus(200);
        $superUsersAll->assertSee('mod@aries.com', false);
        $superUsersAll->assertSee('admin@nova.com', false);

        $superUsersFiltered = $this->actingAs($superAdmin)->get('/users?departemen=' . $nova->global_departemen_id);
        $superUsersFiltered->assertStatus(200);
        $superUsersFiltered->assertSee('admin@nova.com', false);
        $superUsersFiltered->assertDontSee('mod@aries.com', false);

        // 3. NOVA Admin on /users sees ONLY NOVA users (no ARIES users, no Super Admin)
        $novaUsersRes = $this->actingAs($novaAdmin)->get('/users');
        $novaUsersRes->assertStatus(200);
        $novaUsersRes->assertSee('admin@nova.com', false);
        $novaUsersRes->assertDontSee('mod@aries.com', false);
        $novaUsersRes->assertDontSee('super@aries.com', false);

        // 4. NOVA Admin cannot escalate to Super Admin role or edit ARIES user
        $this->actingAs($novaAdmin)->post('/users', [
            'name' => 'Hacker',
            'email' => 'hacker@nova.com',
            'password' => 'secret123',
            'auth_roles_id' => $superRole->auth_roles_id,
            'global_departemen_id' => $nova->global_departemen_id,
        ])->assertStatus(403);

        $this->actingAs($novaAdmin)->delete('/users/' . $ariesMod->auth_users_id)->assertStatus(403);

        // 5. NOVA Admin is BLOCKED (403) from Super Admin routes & non-granted menus
        $this->actingAs($novaAdmin)->get('/departemen')->assertStatus(403);
        $this->actingAs($novaAdmin)->post('/departemen/switch', [
            'global_departemen_id' => $aries->global_departemen_id,
        ])->assertStatus(403);
        $this->actingAs($novaAdmin)->get('/roles')->assertStatus(403);
        $this->actingAs($novaAdmin)->get('/settings')->assertStatus(403);

        // 6. NOVA Admin CAN access /ships and ONLY sees NOVA data even if session tries ARIES
        $shipsRes = $this->actingAs($novaAdmin)
            ->withSession(['active_departemen_id' => $aries->global_departemen_id])
            ->get('/ships');

        $shipsRes->assertStatus(200);
        $shipsRes->assertSee('NOVA Destroyer', false);
        $shipsRes->assertDontSee('ARIES Flagship', false);

        // 7. Super Admin can access /departemen
        $this->actingAs($superAdmin)->get('/departemen')->assertStatus(200);
    }

    public function test_bot_monitor_profile_and_commands_crud_work(): void
    {
        // Prevent live Discord API calls during automated test
        config(['discord.token' => '', 'discord.guild_id' => '']);

        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        // 1. Visiting /bot-monitor auto-seeds the 8 built-in commands for the active departemen
        $pageRes = $this->actingAs($user)->get('/bot-monitor');
        $pageRes->assertStatus(200);
        $this->assertEquals(8, DiscordBotCommand::count());
        $this->assertDatabaseHas('discord.discord_bot_commands', [
            'name' => 'verify-panel',
            'handler_type' => 'builtin:verify-panel',
            'is_builtin' => true,
        ]);

        // 2. Update Bot Profile (name, description/bio, status, activity + avatar & banner upload)
        $fakeAvatar = \Illuminate\Http\UploadedFile::fake()->createWithContent(
            'bot-logo.png',
            base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
        );
        $fakeBanner = \Illuminate\Http\UploadedFile::fake()->createWithContent(
            'bot-banner.png',
            base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
        );

        $profileRes = $this->actingAs($user)->post('/bot-monitor/profile', [
            'username' => 'ARIES Fleet Bot',
            'description' => 'Official Modern Warships Clan Management Bot',
            'status' => 'dnd',
            'activity_type' => 'competing',
            'activity_text' => 'ARIES Clan War',
            'avatar' => $fakeAvatar,
            'banner' => $fakeBanner,
            'remove_avatar' => false,
            'remove_banner' => false,
        ]);
        $profileRes->assertRedirect();
        $profileRes->assertSessionHasNoErrors();
        $this->assertDatabaseHas('discord.discord_bot_settings', [
            'bot_name' => 'ARIES Fleet Bot',
            'bot_description' => 'Official Modern Warships Clan Management Bot',
            'bot_status' => 'dnd',
            'bot_activity_type' => 'competing',
            'bot_activity_text' => 'ARIES Clan War',
        ]);

        $savedSetting = \App\Models\BotSetting::first();
        $this->assertNotEmpty($savedSetting?->bot_avatar_url);
        $this->assertNotEmpty($savedSetting?->bot_banner_url);
        $this->get($savedSetting->bot_avatar_url)->assertStatus(200);
        $this->get($savedSetting->bot_banner_url)->assertStatus(200);

        // Clean up test files
        foreach ([$savedSetting->bot_avatar_url, $savedSetting->bot_banner_url] as $u) {
            $rel = ltrim(str_replace('/uploads/', '', (string) $u), '/');
            $f = \App\Services\MediaStorageService::resolveExistingFile($rel);
            if ($f && is_file($f)) {
                @unlink($f);
            }
        }

        // 3. Create Custom Slash Command
        $createRes = $this->actingAs($user)->post('/bot-monitor/commands', [
            'name' => 'Rules Clan',
            'description' => 'Menampilkan aturan resmi clan ARIES',
            'handler_type' => 'reply_embed',
            'response_template' => 'Halo {user}, patuhi aturan clan {clan}!',
            'embed_config' => [
                'title' => 'Aturan Clan ARIES',
                'color' => '#4F46E5',
                'footer' => 'ARIES Command Center',
                'ephemeral' => false,
            ],
            'is_enabled' => true,
            'sync_now' => false,
        ]);
        $createRes->assertRedirect();

        $cmd = DiscordBotCommand::where('name', 'rules-clan')->firstOrFail();
        $this->assertEquals('reply_embed', $cmd->handler_type);
        $this->assertFalse($cmd->is_builtin);

        // 4. Update & Rename Slash Command
        $updateRes = $this->actingAs($user)->put('/bot-monitor/commands/' . $cmd->discord_bot_commands_id, [
            'name' => 'aturan-clan',
            'description' => 'Aturan resmi clan diperbarui',
            'handler_type' => 'reply_text',
            'response_template' => 'Aturan baru untuk {username}',
            'is_enabled' => false,
            'sync_now' => false,
        ]);
        $updateRes->assertRedirect();
        $cmd->refresh();
        $this->assertEquals('aturan-clan', $cmd->name);
        $this->assertEquals('reply_text', $cmd->handler_type);
        $this->assertFalse($cmd->is_enabled);

        // 5. Delete Slash Command
        $deleteRes = $this->actingAs($user)->delete('/bot-monitor/commands/' . $cmd->discord_bot_commands_id);
        $deleteRes->assertRedirect();
        $this->assertDatabaseMissing('discord.discord_bot_commands', [
            'discord_bot_commands_id' => $cmd->discord_bot_commands_id,
        ]);
    }

    public function test_language_switcher_switches_between_indonesian_and_english(): void
    {
        // Default locale is Indonesian ('id')
        $defaultPage = $this->get('/signin');
        $defaultPage->assertStatus(200);
        $defaultPage->assertSee('<html lang="id">', false);
        $defaultPage->assertSee('"locale":"id"', false);

        // Switch to English ('en')
        $switchEn = $this->post('/locale', ['locale' => 'en']);
        $switchEn->assertRedirect();
        $switchEn->assertSessionHas('locale', 'en');
        $switchEn->assertCookie('app_locale', 'en');

        $enPage = $this->withSession(['locale' => 'en'])->get('/signin');
        $enPage->assertStatus(200);
        $enPage->assertSee('<html lang="en">', false);
        $enPage->assertSee('"locale":"en"', false);

        // Switch back to Indonesian ('id')
        $switchId = $this->post('/locale', ['locale' => 'id']);
        $switchId->assertRedirect();
        $switchId->assertSessionHas('locale', 'id');

        // Reject unsupported locale
        $invalid = $this->post('/locale', ['locale' => 'fr']);
        $invalid->assertSessionHasErrors('locale');
    }

    public function test_roles_sync_discord_performs_two_way_sync(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        // Simulate placeholder DISCORD_GUILD_ID in .env (like 'your_discord_guild_id_here')
        // and verify auto-detection via /users/@me/guilds resolves the real numeric Snowflake Guild ID!
        config(['services.discord.guild_id' => 'your_discord_guild_id_here']);

        // Configure test Discord token (with placeholder guild_id ignored!)
        app(\App\Services\Discord\BotConfigService::class)->save([
            'discord_token' => 'test-bot-token-for-sync',
            'guild_id' => 'your_discord_guild_id_here',
        ]);

        $this->assertNull(app(\App\Services\Discord\BotConfigService::class)->get('guild_id'));

        // Create 1 unlinked web role that should be pushed to Discord
        $webOnlyRole = RbacRole::create([
            'role_name' => 'Web Officer',
            'role_slug' => 'web_officer',
            'color' => '#16A34A',
            'is_system' => false,
            'is_active' => true,
            'discord_role_id' => null,
        ]);

        // Mock Discord API v10 responses (including /users/@me/guilds auto-detection!)
        \Illuminate\Support\Facades\Http::fake([
            'https://discord.com/api/v10/users/@me/guilds' => \Illuminate\Support\Facades\Http::response([
                ['id' => '999000111222333444', 'name' => 'ARIES Clan Server', 'icon' => null],
            ], 200),
            'https://discord.com/api/v10/guilds/999000111222333444/roles' => function (\Illuminate\Http\Client\Request $request) {
                if ($request->method() === 'GET') {
                    return \Illuminate\Support\Facades\Http::response([
                        ['id' => '999000111222333444', 'name' => '@everyone', 'color' => 0, 'position' => 0, 'managed' => false],
                        ['id' => '111001000000000001', 'name' => 'Fleet Admiral', 'color' => 0x435EBE, 'position' => 5, 'managed' => false],
                        ['id' => '111002000000000002', 'name' => '⚡', 'color' => 0xF59E0B, 'position' => 4, 'managed' => false],
                    ], 200);
                }

                // POST createRole
                return \Illuminate\Support\Facades\Http::response([
                    'id' => '222999000000000003',
                    'name' => $request['name'] ?? 'Web Officer',
                    'color' => $request['color'] ?? 0,
                    'position' => 3,
                ], 200);
            },
            'https://discord.com/api/v10/guilds/999000111222333444/members*' => \Illuminate\Support\Facades\Http::response([
                [
                    'user' => ['id' => '777888999000111222', 'username' => 'captain_aries', 'global_name' => 'Captain ARIES', 'bot' => false],
                    'roles' => ['111001000000000001'],
                ],
            ], 200),
        ]);

        $res = $this->actingAs($user)->post('/roles/sync-discord');
        $res->assertRedirect();
        $res->assertSessionHas('success');

        // 1. Discord roles were pulled into Web RBAC (including emoji-only name safely slugged)
        $this->assertDatabaseHas('auth.auth_roles', [
            'discord_role_id' => '111001000000000001',
            'role_name' => 'Fleet Admiral',
        ]);
        $this->assertDatabaseHas('auth.auth_roles', [
            'discord_role_id' => '111002000000000002',
            'role_name' => '⚡',
        ]);

        // 2. Unlinked Web role was pushed to Discord and linked
        $webOnlyRole->refresh();
        $this->assertEquals('222999000000000003', $webOnlyRole->discord_role_id);

        // 3. Member role assignment synced from Discord
        $fleetRole = RbacRole::where('discord_role_id', '111001000000000001')->firstOrFail();
        $this->assertDatabaseHas('auth.auth_user_roles', [
            'discord_users_id' => '777888999000111222',
            'auth_roles_id' => $fleetRole->auth_roles_id,
        ]);
    }

    public function test_multi_bot_and_multi_server_assignment_hierarchy(): void
    {
        config(['services.discord.token' => '', 'services.discord.guild_id' => '']);

        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        // 1. Departemen -> Many Bots: Create Bot #1 (Primary) and Bot #2 (Secondary)
        $this->actingAs($user)->post('/bot-monitor/bots', [
            'label' => 'ARIES Verification Bot',
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.bot1.token123',
            'is_primary' => true,
        ])->assertRedirect();

        $this->actingAs($user)->post('/bot-monitor/bots', [
            'label' => 'ARIES Clan War Bot',
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.bot2.token456',
            'is_primary' => false,
        ])->assertRedirect();

        $this->assertEquals(2, \App\Models\BotSetting::count());

        $bot1 = \App\Models\BotSetting::where('label', 'ARIES Verification Bot')->firstOrFail();
        $bot2 = \App\Models\BotSetting::where('label', 'ARIES Clan War Bot')->firstOrFail();

        // Select Bot #1 as active
        $this->actingAs($user)->post("/bot-monitor/bots/{$bot1->discord_bot_settings_id}/select")
            ->assertRedirect();

        // 2. Bot -> Many Servers: Assign 2 Discord servers to Bot #1 with distinct channel configs
        $this->actingAs($user)->post('/bot-monitor/servers/assign', [
            'guild_id' => '1230512877606277130',
            'server_name' => 'ARIES Main Server',
            'welcome_channel_id' => '1528937473936199761',
            'verified_role_id' => '1528941116257472683',
            'is_default_server' => true,
        ])->assertRedirect();

        $this->actingAs($user)->post('/bot-monitor/servers/assign', [
            'guild_id' => '987654321098765432',
            'server_name' => 'ARIES Academy Server',
            'welcome_channel_id' => '222222222222222222',
            'verified_role_id' => '333333333333333333',
            'is_default_server' => false,
        ])->assertRedirect();

        $this->assertEquals(2, $bot1->servers()->count());
        $this->assertEquals(0, $bot2->servers()->count());

        // Verify BotConfigService resolves active server's guild_id & welcome_channel_id
        $cfg = app(\App\Services\Discord\BotConfigService::class);
        $this->assertEquals('1230512877606277130', $cfg->get('guild_id'));
        $this->assertEquals('1528937473936199761', $cfg->get('welcome_channel_id'));

        // Switch active server to ARIES Academy Server
        $academyServer = \App\Models\DiscordBotServer::where('discord_guilds_id', '987654321098765432')->firstOrFail();
        $this->actingAs($user)->post("/bot-monitor/servers/{$academyServer->discord_bot_servers_id}/select")
            ->assertRedirect();

        $this->assertEquals('987654321098765432', $cfg->get('guild_id'));
        $this->assertEquals('222222222222222222', $cfg->get('welcome_channel_id'));

        // Update server assignment config
        $this->actingAs($user)->put("/bot-monitor/servers/{$academyServer->discord_bot_servers_id}", [
            'server_name' => 'ARIES Academy Pro',
            'welcome_channel_id' => '444444444444444444',
            'is_active' => true,
        ])->assertRedirect();
        $this->assertDatabaseHas('discord.discord_bot_servers', [
            'discord_bot_servers_id' => $academyServer->discord_bot_servers_id,
            'server_name' => 'ARIES Academy Pro',
            'welcome_channel_id' => '444444444444444444',
        ]);

        // Unassign Academy Server -> automatically falls back to Main Server
        $this->actingAs($user)->delete("/bot-monitor/servers/{$academyServer->discord_bot_servers_id}")
            ->assertRedirect();
        $this->assertEquals(1, $bot1->servers()->count());
        $this->assertEquals('1230512877606277130', $cfg->get('guild_id'));

        // Delete secondary Bot #2 cleanly
        $this->actingAs($user)->delete("/bot-monitor/bots/{$bot2->discord_bot_settings_id}")
            ->assertRedirect();
        $this->assertEquals(1, \App\Models\BotSetting::count());
    }

    public function test_bot_token_inspect_link_resolver_and_oauth_invite_callback_work(): void
    {
        config(['services.discord.token' => '', 'services.discord.guild_id' => '']);

        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            [
                'name' => 'ARIES Administrator',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]
        );

        \Illuminate\Support\Facades\Http::fake([
            'https://discord.com/api/v10/users/@me' => \Illuminate\Support\Facades\Http::response([
                'id' => '1444555666777888999',
                'username' => 'AriesAutoBot',
                'discriminator' => '0',
                'avatar' => null,
            ], 200),
            'https://discord.com/api/v10/users/@me/guilds' => \Illuminate\Support\Facades\Http::response([
                ['id' => '1543771156362952854', 'name' => 'Project ARIES', 'icon' => null],
            ], 200),
            'https://discord.com/api/v10/invites/ariesclan*' => \Illuminate\Support\Facades\Http::response([
                'guild' => ['id' => '778899001122334455', 'name' => 'ARIES Invite Guild', 'icon' => null],
                'approximate_member_count' => 88,
            ], 200),
            'https://discord.com/api/v10/guilds/888999000111222333*' => \Illuminate\Support\Facades\Http::response([
                'id' => '888999000111222333',
                'name' => 'OAuth Connected Server',
                'icon' => null,
                'approximate_member_count' => 42,
            ], 200),
            'https://discord.com/api/v10/applications/*/guilds/*/commands' => \Illuminate\Support\Facades\Http::response([], 200),
        ]);

        // 1. Inspect token flashes auto-detected bot metadata + invite link
        $inspectRes = $this->actingAs($user)->post('/bot-monitor/bots/inspect', [
            'discord_token' => 'MTQ0NDU1NTY2Njc3Nzg4ODk5OQ.fake.token123',
        ]);
        $inspectRes->assertRedirect();
        $inspectRes->assertSessionHas('inspected_bot.ok', true);
        $inspectRes->assertSessionHas('inspected_bot.username', 'AriesAutoBot');

        // 2. Create bot with ONLY token (empty label) -> auto-fills label & auto-assigns discovered guild
        $storeRes = $this->actingAs($user)->post('/bot-monitor/bots', [
            'label' => '',
            'discord_token' => 'MTQ0NDU1NTY2Njc3Nzg4ODk5OQ.fake.token123',
            'is_primary' => true,
        ]);
        $storeRes->assertRedirect('/bot-monitor?tab=servers');
        $bot = \App\Models\BotSetting::where('label', 'AriesAutoBot')->firstOrFail();
        $this->assertEquals('1444555666777888999', $bot->discord_application_id);
        $this->assertDatabaseHas('discord.discord_bot_servers', [
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '1543771156362952854',
            'server_name' => 'Project ARIES',
        ]);

        // 3. Assign server by Discord Channel URL and by Discord Invite Link (discord.gg/...)
        $this->actingAs($user)->post('/bot-monitor/servers/assign', [
            'guild_id' => 'https://discord.com/channels/555666777888999000/111222333444555666',
        ])->assertRedirect();
        $this->assertDatabaseHas('discord.discord_bot_servers', [
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '555666777888999000',
        ]);

        $this->actingAs($user)->post('/bot-monitor/servers/assign', [
            'guild_id' => 'https://discord.gg/ariesclan',
        ])->assertRedirect();
        $this->assertDatabaseHas('discord.discord_bot_servers', [
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '778899001122334455',
            'server_name' => 'ARIES Invite Guild',
        ]);

        // 4. OAuth2 Invite Redirect -> Callback auto-assigns selected Discord server
        $oauthStart = $this->actingAs($user)->get('/bot-monitor/oauth-invite');
        $oauthStart->assertRedirect();
        $location = (string) $oauthStart->headers->get('Location');
        $this->assertStringContainsString('https://discord.com/oauth2/authorize?', $location);
        $this->assertStringContainsString('client_id=1444555666777888999', $location);

        parse_str((string) parse_url($location, PHP_URL_QUERY), $params);
        $this->assertNotEmpty($params['state'] ?? '');

        $callbackRes = $this->actingAs($user)->get(
            '/bot-monitor/oauth-callback?guild_id=888999000111222333&permissions=8&state=' . urlencode((string) $params['state'])
        );
        $callbackRes->assertRedirect('/bot-monitor?tab=servers');
        $callbackRes->assertSessionHas('success');
        $this->assertDatabaseHas('discord.discord_bot_servers', [
            'discord_bot_settings_id' => $bot->discord_bot_settings_id,
            'discord_guilds_id' => '888999000111222333',
            'server_name' => 'OAuth Connected Server',
        ]);
    }
}
