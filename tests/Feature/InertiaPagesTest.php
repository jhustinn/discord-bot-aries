<?php

namespace Tests\Feature;

use App\Models\BattleRecord;
use App\Models\ClanSeason;
use App\Models\ClanTeam;
use App\Models\ClanWar;
use App\Models\DiscordGuild;
use App\Models\DiscordUser;
use App\Models\RbacPermission;
use App\Models\RbacRole;
use App\Models\RbacUserRole;
use App\Models\Ship;
use App\Models\User;
use App\Models\VerificationTicket;
use App\Models\VerificationTicketTranscript;
use App\Models\VerifiedPlayer;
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
            ['name' => 'ARIES Administrator', 'password' => Hash::make('admin123')]
        );

        $pages = [
            '/' => 'Dashboard\/Index',
            '/tickets' => 'Tickets\/Index',
            '/users' => 'Users\/Index',
            '/ships' => 'Ships\/Index',
            '/records' => 'Records\/Index',
            '/players' => 'Players\/Index',
            '/teams' => 'Teams\/Index',
            '/wars' => 'Wars\/Index',
            '/seasons' => 'Seasons\/Index',
            '/settings' => 'Settings\/Index',
            '/roles' => 'Roles\/Index',
            '/members' => 'Members\/Index',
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
            ['name' => 'ARIES Administrator', 'password' => Hash::make('admin123')]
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
}
