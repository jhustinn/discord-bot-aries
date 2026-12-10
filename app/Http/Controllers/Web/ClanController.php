<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\BattleRecord;
use App\Models\ClanPoint;
use App\Models\ClanSeason;
use App\Models\ClanTeam;
use App\Models\ClanWar;
use App\Models\DiscordUser;
use App\Models\Notification;
use App\Models\RankHistory;
use App\Models\Ship;
use App\Models\TeamMember;
use App\Models\VerifiedPlayer;
use App\Models\WarRoster;
use App\Services\BattleRecordService;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ClanController extends Controller
{
    // ─── SHIPS ───────────────────────────────────────────────────────────────

    public function ships()
    {
        $counts = Ship::selectRaw('class, count(*) as total')
            ->groupBy('class')
            ->pluck('total', 'class');

        $classes = [];
        foreach (BattleRecordService::SHIP_CLASSES as $key => $meta) {
            $classes[] = [
                'id' => $key,
                'name' => $meta['name'],
                'icon' => $meta['icon'],
                'count' => (int) ($counts[$key] ?? 0),
            ];
        }

        $ships = Ship::orderBy('class')
            ->orderBy('tier', 'desc')
            ->orderBy('name')
            ->get()
            ->map(fn ($s) => [
                'id' => $s->game_ships_id,
                'game_ships_id' => $s->game_ships_id,
                'name' => $s->name,
                'class' => $s->class,
                'tier' => $s->tier,
                'category' => $s->category,
                'country' => $s->country,
                'aliases' => $s->aliases ?? [],
                'description' => $s->description,
                'is_active' => (bool) $s->is_active,
            ]);

        return Inertia::render('Ships/Index', [
            'ships' => $ships,
            'classes' => $classes,
        ]);
    }

    public function storeShip(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'class' => ['required', 'string', 'max:60'],
            'tier' => ['required', 'integer', 'min:1', 'max:3'],
            'category' => ['required', 'string', 'max:50'],
            'country' => ['nullable', 'string', 'max:60'],
            'aliases' => ['nullable', 'array'],
            'description' => ['nullable', 'string'],
        ]);

        Ship::create([
            'name' => $validated['name'],
            'class' => $validated['class'],
            'tier' => $validated['tier'],
            'category' => $validated['category'],
            'country' => $validated['country'] ?? null,
            'aliases' => $validated['aliases'] ?? [],
            'description' => $validated['description'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', "Ship '{$validated['name']}' added to master catalog.");
    }

    public function updateShip(Request $request, string $id)
    {
        $ship = Ship::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'class' => ['required', 'string', 'max:60'],
            'tier' => ['required', 'integer', 'min:1', 'max:3'],
            'category' => ['required', 'string', 'max:50'],
            'country' => ['nullable', 'string', 'max:60'],
            'aliases' => ['nullable', 'array'],
            'description' => ['nullable', 'string'],
        ]);

        $ship->update($validated);
        return back()->with('success', "Ship '{$ship->name}' updated.");
    }

    public function destroyShip(string $id)
    {
        $ship = Ship::findOrFail($id);
        $ship->delete();
        return back()->with('success', 'Ship deleted.');
    }

    // ─── BATTLE RECORDS ──────────────────────────────────────────────────────

    public function records(Request $request, BattleRecordService $battleRecords)
    {
        $activeClass = (string) $request->query('class', 'frigates');
        if (!array_key_exists($activeClass, BattleRecordService::SHIP_CLASSES)) {
            $activeClass = 'frigates';
        }

        $leaderboard = $battleRecords->getClassLeaderboard($activeClass);
        $allRecords = BattleRecord::orderBy('submitted_at', 'desc')
            ->limit(200)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->game_battle_records_id,
                'discord_user_id' => $r->discord_users_id,
                'player_id' => $r->verification_players_id,
                'player_name' => $r->player_name,
                'ship_name' => $r->ship_name,
                'ship_class' => $r->ship_class,
                'damage' => (int) $r->damage,
                'kills' => (int) $r->kills,
                'assists' => (int) $r->assists,
                'map_name' => $r->map_name,
                'screenshot_url' => MediaStorageService::normalizeUrl($r->screenshot_url),
                'is_ship_record' => (bool) $r->is_ship_record,
                'status' => $r->status,
                'submitted_at' => $r->submitted_at,
            ]);

        return Inertia::render('Records/Index', [
            'activeClass' => $activeClass,
            'shipClasses' => BattleRecordService::SHIP_CLASSES,
            'leaderboard' => $leaderboard,
            'records' => $allRecords,
        ]);
    }

    public function syncRecordLeaderboards(BattleRecordService $battleRecords, DiscordRestService $discord)
    {
        $results = $battleRecords->syncLeaderboardsToDiscord($discord);
        $syncedCount = collect($results)->where('synced', true)->count();

        return back()->with('success', "Synced {$syncedCount} class leaderboard(s) to Discord channels.");
    }

    public function destroyRecord(string $id)
    {
        BattleRecord::findOrFail($id)->delete();
        return back()->with('success', 'Battle record deleted.');
    }

    // ─── CLAN MEMBERS (/members) ─────────────────────────────────────────────

    public function members(DiscordRestService $discord)
    {
        $teamsByPlayer = TeamMember::with('team')
            ->get()
            ->groupBy('verification_players_id');

        $pointsByPlayer = ClanPoint::orderBy('total_points', 'desc')
            ->get()
            ->keyBy('verification_players_id');

        $discordUsersById = DiscordUser::withoutGlobalScope('departemen')
            ->get()
            ->keyBy('discord_users_id');

        $liveDiscordById = collect($discord->isConfigured() ? $discord->getAllMembers() : [])
            ->keyBy('id');

        $members = VerifiedPlayer::orderBy('created_at', 'desc')
            ->get()
            ->map(function ($p) use ($teamsByPlayer, $pointsByPlayer, $discordUsersById, $liveDiscordById) {
                $du = $p->discord_users_id ? $discordUsersById->get($p->discord_users_id) : null;
                $live = $p->discord_users_id ? $liveDiscordById->get($p->discord_users_id) : null;
                $pt = $pointsByPlayer->get($p->verification_players_id);
                $teamLinks = $teamsByPlayer->get($p->verification_players_id, collect());

                return [
                    'player_id' => $p->verification_players_id,
                    'discord_user_id' => $p->discord_users_id,
                    'player_name' => $p->player_name,
                    'player_level' => (int) ($p->player_level ?? 1),
                    'clan_tag' => $p->clan_tag,
                    'region' => $p->region,
                    'timezone' => $p->timezone,
                    'status' => $p->status ?: 'ACTIVE',
                    'notes' => $p->notes,
                    'verified_at' => $p->verified_at?->toIso8601String(),
                    'verified_by' => $p->verified_by,
                    'ticket_id' => $p->verification_tickets_id,
                    'created_at' => $p->created_at?->toIso8601String(),
                    'discord' => ($live || $du) ? [
                        'username' => $live['username'] ?? $du?->username,
                        'display_name' => $live['displayName'] ?? $du?->global_name ?? $du?->username,
                        'avatar' => $live['avatar'] ?? $du?->avatar,
                        'roles' => $live['roles'] ?? [],
                    ] : null,
                    'teams' => $teamLinks->map(fn ($tm) => [
                        'team_id' => $tm->clan_teams_id,
                        'team_name' => $tm->team?->team_name ?? 'Team',
                        'team_tier' => $tm->team?->team_tier,
                        'role' => $tm->role,
                    ])->values()->toArray(),
                    'clan_points' => (int) ($pt?->total_points ?? 0),
                    'clan_rank' => $pt?->rank ?? 'Unranked',
                ];
            })
            ->values();

        // Build selectable Discord member list (live + DB) for linking a clan member to Discord
        $discordOptions = collect($liveDiscordById->values())
            ->filter(fn ($m) => empty($m['isBot']))
            ->map(fn ($m) => [
                'user_id' => $m['id'],
                'username' => $m['username'],
                'display_name' => $m['displayName'] ?? $m['username'],
                'avatar' => $m['avatar'] ?? null,
            ])
            ->keyBy('user_id');

        foreach ($discordUsersById as $du) {
            if (!$discordOptions->has($du->discord_users_id) && !$du->is_bot) {
                $discordOptions->put($du->discord_users_id, [
                    'user_id' => $du->discord_users_id,
                    'username' => $du->username,
                    'display_name' => $du->global_name ?: $du->username,
                    'avatar' => $du->avatar,
                ]);
            }
        }

        $defaultClanTag = app(\App\Services\DepartemenContext::class)->current()?->clan_tag ?: 'ARIES';

        return Inertia::render('Members/Index', [
            'members' => $members,
            'discordUsers' => $discordOptions->values()->toArray(),
            'defaultClanTag' => $defaultClanTag,
        ]);
    }

    public function players(DiscordRestService $discord)
    {
        return $this->members($discord);
    }

    public function storePlayer(Request $request)
    {
        $quota = app(\App\Services\Subscription\SubscriptionGateService::class)
            ->checkQuota('clan_members', null, $request->user());
        if (!$quota['allowed']) {
            return back()->with('error', $quota['message']);
        }

        $validated = $request->validate([
            'player_id' => ['required', 'string', 'max:64'],
            'discord_user_id' => ['nullable', 'string', 'max:64'],
            'player_name' => ['required', 'string', 'max:100'],
            'player_level' => ['nullable', 'integer', 'min:1', 'max:100'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'region' => ['nullable', 'string', 'max:32'],
            'timezone' => ['nullable', 'string', 'max:32'],
            'status' => ['nullable', 'string', 'max:32'],
            'notes' => ['nullable', 'string'],
        ]);

        $discordUserId = !empty($validated['discord_user_id']) ? trim($validated['discord_user_id']) : null;
        if ($discordUserId) {
            DiscordUser::firstOrCreate(
                ['discord_users_id' => $discordUserId],
                ['username' => $validated['player_name'], 'is_verified' => true]
            );
        }

        $defaultTag = app(\App\Services\DepartemenContext::class)->current()?->clan_tag ?: 'ARIES';
        VerifiedPlayer::updateOrCreate(
            ['verification_players_id' => $validated['player_id']],
            [
                'discord_users_id' => $discordUserId,
                'player_name' => $validated['player_name'],
                'player_level' => $validated['player_level'] ?? 1,
                'clan_tag' => $validated['clan_tag'] ?? $defaultTag,
                'region' => $validated['region'] ?? 'GLOBAL',
                'timezone' => $validated['timezone'] ?? 'UTC',
                'status' => $validated['status'] ?? 'ACTIVE',
                'notes' => $validated['notes'] ?? null,
                'verified_at' => now(),
                'verified_by' => $request->user()?->name ?? 'Admin',
            ]
        );

        return back()->with('success', "Player '{$validated['player_name']}' saved.");
    }

    public function updatePlayer(Request $request, string $playerId)
    {
        $player = VerifiedPlayer::findOrFail($playerId);
        $validated = $request->validate([
            'player_name' => ['required', 'string', 'max:100'],
            'player_level' => ['nullable', 'integer', 'min:1', 'max:100'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'region' => ['nullable', 'string', 'max:32'],
            'timezone' => ['nullable', 'string', 'max:32'],
            'status' => ['nullable', 'string', 'max:32'],
            'notes' => ['nullable', 'string'],
        ]);

        $player->update($validated);
        return back()->with('success', "Player '{$player->player_name}' updated.");
    }

    public function destroyPlayer(string $playerId)
    {
        VerifiedPlayer::findOrFail($playerId)->delete();
        return back()->with('success', 'Player deleted.');
    }

    // ─── TEAMS ───────────────────────────────────────────────────────────────

    public function teams()
    {
        $teams = ClanTeam::with(['members.player'])
            ->orderBy('team_tier')
            ->orderBy('team_name')
            ->get()
            ->map(fn ($t) => [
                'team_id' => $t->clan_teams_id,
                'team_name' => $t->team_name,
                'team_tier' => $t->team_tier,
                'description' => $t->description,
                'max_members' => $t->max_members,
                'captain_player_id' => $t->captain_player_id,
                'is_active' => (bool) $t->is_active,
                'members' => $t->members->map(fn ($m) => [
                    'id' => $m->clan_team_members_id,
                    'player_id' => $m->verification_players_id,
                    'role' => $m->role,
                    'player_name' => $m->player?->player_name ?? $m->verification_players_id,
                    'player_level' => $m->player?->player_level ?? 1,
                ])->values()->toArray(),
            ]);

        $players = VerifiedPlayer::orderBy('player_name')
            ->get(['verification_players_id', 'player_name', 'player_level'])
            ->map(fn ($p) => [
                'player_id' => $p->verification_players_id,
                'player_name' => $p->player_name,
                'player_level' => $p->player_level,
            ]);

        return Inertia::render('Teams/Index', [
            'teams' => $teams,
            'players' => $players,
        ]);
    }

    public function storeTeam(Request $request)
    {
        $validated = $request->validate([
            'team_name' => ['required', 'string', 'max:100'],
            'team_tier' => ['required', 'string', 'max:20'],
            'description' => ['nullable', 'string'],
            'max_members' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        ClanTeam::create([
            'team_name' => $validated['team_name'],
            'team_tier' => $validated['team_tier'],
            'description' => $validated['description'] ?? null,
            'max_members' => $validated['max_members'] ?? 10,
            'is_active' => true,
        ]);

        return back()->with('success', "Team '{$validated['team_name']}' created.");
    }

    public function destroyTeam(string $teamId)
    {
        $team = ClanTeam::findOrFail($teamId);
        TeamMember::where('clan_teams_id', $team->clan_teams_id)->delete();
        $team->delete();
        return back()->with('success', 'Team deleted.');
    }

    public function addTeamMember(Request $request, string $teamId)
    {
        $validated = $request->validate([
            'player_id' => ['required', 'string'],
            'role' => ['nullable', 'string', 'max:30'],
        ]);

        TeamMember::updateOrCreate(
            ['clan_teams_id' => $teamId, 'verification_players_id' => $validated['player_id']],
            ['role' => $validated['role'] ?? 'MEMBER', 'joined_at' => now()]
        );

        return back()->with('success', 'Member added to team.');
    }

    public function removeTeamMember(string $teamId, string $playerId)
    {
        TeamMember::where('clan_teams_id', $teamId)->where('verification_players_id', $playerId)->delete();
        return back()->with('success', 'Member removed from team.');
    }

    // ─── WARS ────────────────────────────────────────────────────────────────

    public function wars()
    {
        $wars = ClanWar::orderBy('scheduled_at', 'desc')
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(fn ($w) => [
                'war_id' => $w->clan_wars_id,
                'our_team_id' => $w->clan_teams_id,
                'opponent_name' => $w->opponent_name,
                'opponent_team' => $w->opponent_team,
                'war_type' => $w->war_type,
                'team_size' => $w->team_size,
                'scheduled_at' => $w->scheduled_at?->toIso8601String(),
                'duration_minutes' => $w->duration_minutes,
                'status' => $w->status,
                'our_score' => $w->our_score,
                'their_score' => $w->their_score,
                'result' => $w->result,
                'strategy_notes' => $w->strategy_notes,
                'war_notes' => $w->war_notes,
                'created_by' => $w->created_by,
                'created_at' => $w->created_at?->toIso8601String(),
            ]);

        $teams = ClanTeam::orderBy('team_name')
            ->get(['clan_teams_id', 'team_name', 'team_tier'])
            ->map(fn ($t) => [
                'team_id' => $t->clan_teams_id,
                'team_name' => $t->team_name,
                'team_tier' => $t->team_tier,
            ]);

        return Inertia::render('Wars/Index', [
            'wars' => $wars,
            'teams' => $teams,
        ]);
    }

    public function storeWar(Request $request)
    {
        $validated = $request->validate([
            'opponent_name' => ['required', 'string', 'max:120'],
            'opponent_team' => ['nullable', 'string', 'max:120'],
            'our_team_id' => ['nullable', 'string'],
            'war_type' => ['nullable', 'string', 'max:40'],
            'team_size' => ['nullable', 'integer', 'min:1', 'max:20'],
            'scheduled_at' => ['nullable', 'date'],
            'duration_minutes' => ['nullable', 'integer', 'min:5', 'max:300'],
            'strategy_notes' => ['nullable', 'string'],
        ]);

        $war = ClanWar::create([
            'clan_teams_id' => $validated['our_team_id'] ?: null,
            'opponent_name' => $validated['opponent_name'],
            'opponent_team' => $validated['opponent_team'] ?? null,
            'war_type' => $validated['war_type'] ?? 'REGULAR',
            'team_size' => $validated['team_size'] ?? 5,
            'scheduled_at' => $validated['scheduled_at'] ?? now()->addDay(),
            'duration_minutes' => $validated['duration_minutes'] ?? 30,
            'status' => 'SCHEDULED',
            'strategy_notes' => $validated['strategy_notes'] ?? null,
            'created_by' => $request->user()?->name ?? 'Admin',
        ]);

        if (!empty($war->clan_teams_id)) {
            $members = TeamMember::where('clan_teams_id', $war->clan_teams_id)->get();
            foreach ($members as $m) {
                WarRoster::firstOrCreate([
                    'clan_wars_id' => $war->clan_wars_id,
                    'verification_players_id' => $m->verification_players_id,
                ], [
                    'team_side' => 'OUR',
                    'role' => $m->role,
                    'availability' => 'PENDING',
                ]);
            }
        }

        return back()->with('success', "Clan war vs {$war->opponent_name} scheduled.");
    }

    public function updateWar(Request $request, string $warId)
    {
        $war = ClanWar::findOrFail($warId);
        $validated = $request->validate([
            'status' => ['nullable', 'string'],
            'our_score' => ['nullable', 'integer'],
            'their_score' => ['nullable', 'integer'],
            'result' => ['nullable', 'string'],
            'war_notes' => ['nullable', 'string'],
        ]);

        $war->update($validated);
        return back()->with('success', 'Clan war updated.');
    }

    public function destroyWar(string $warId)
    {
        $war = ClanWar::findOrFail($warId);
        WarRoster::where('clan_wars_id', $war->clan_wars_id)->delete();
        $war->delete();
        return back()->with('success', 'Clan war deleted.');
    }

    // ─── SEASONS & RANK SUBMISSIONS ──────────────────────────────────────────

    public function seasons()
    {
        $seasons = ClanSeason::orderBy('season_number', 'desc')
            ->get()
            ->map(fn ($s) => [
                'season_id' => $s->clan_seasons_id,
                'season_name' => $s->season_name,
                'season_number' => $s->season_number,
                'description' => $s->description,
                'start_date' => $s->start_date?->toIso8601String(),
                'end_date' => $s->end_date?->toIso8601String(),
                'duration_days' => $s->duration_days,
                'status' => $s->status,
                'total_wars' => $s->total_wars,
                'total_points' => $s->total_points,
                'created_at' => $s->created_at?->toIso8601String(),
            ]);

        $leaderboard = ClanPoint::with('player')
            ->orderBy('total_points', 'desc')
            ->limit(20)
            ->get()
            ->map(fn ($cp) => [
                'id' => $cp->clan_points_id,
                'player_id' => $cp->verification_players_id,
                'player_name' => $cp->player?->player_name ?? $cp->verification_players_id,
                'total_points' => $cp->total_points,
                'rank' => $cp->rank ?? 'Unranked',
            ]);

        $rankSubmissions = RankHistory::orderBy('submitted_at', 'desc')
            ->limit(100)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->game_rank_histories_id,
                'discord_user_id' => $r->discord_users_id,
                'player_id' => $r->verification_players_id,
                'player_name' => $r->player_name,
                'player_level' => $r->player_level,
                'season_number' => $r->season_number,
                'season_name' => $r->season_name,
                'current_rank' => $r->current_rank,
                'best_rank' => $r->best_rank,
                'rank_points' => $r->rank_points,
                'clan_points' => $r->clan_points,
                'permanent_image_url' => MediaStorageService::normalizeUrl($r->permanent_image_url),
                'submitted_at' => $r->submitted_at,
            ]);

        return Inertia::render('Seasons/Index', [
            'seasons' => $seasons,
            'leaderboard' => $leaderboard,
            'rankSubmissions' => $rankSubmissions,
        ]);
    }

    public function storeSeason(Request $request)
    {
        $validated = $request->validate([
            'season_name' => ['required', 'string', 'max:100'],
            'season_number' => ['required', 'integer', 'min:1'],
            'description' => ['nullable', 'string'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'duration_days' => ['nullable', 'integer', 'min:1'],
        ]);

        ClanSeason::create([
            'season_name' => $validated['season_name'],
            'season_number' => $validated['season_number'],
            'description' => $validated['description'] ?? null,
            'start_date' => $validated['start_date'] ?? now(),
            'end_date' => $validated['end_date'] ?? now()->addDays((int) ($validated['duration_days'] ?? 30)),
            'duration_days' => $validated['duration_days'] ?? 30,
            'status' => 'ACTIVE',
        ]);

        return back()->with('success', "Season '{$validated['season_name']}' created.");
    }

    public function destroyRankSubmission(string $id)
    {
        RankHistory::findOrFail($id)->delete();
        return back()->with('success', 'Rank submission deleted.');
    }

    // ─── NOTIFICATIONS ───────────────────────────────────────────────────────

    public function markNotificationRead(string $id)
    {
        Notification::where('system_notifications_id', $id)->update(['is_read' => true]);
        return back();
    }

    public function markAllNotificationsRead()
    {
        Notification::where('is_read', false)->update(['is_read' => true]);
        return back();
    }

    public function destroyNotification(string $id)
    {
        Notification::where('system_notifications_id', $id)->delete();
        return back();
    }

    public function clearReadNotifications()
    {
        Notification::where('is_read', true)->delete();
        return back();
    }
}
