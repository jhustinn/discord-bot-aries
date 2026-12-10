<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class RestoreBackupSeeder extends Seeder
{
    /**
     * Legacy backup JSON file -> [new_schema_table, pk_column, column_renames]
     */
    private const TABLE_MAP = [
        'discord_users' => [
            'table' => 'discord.discord_users',
            'pk' => 'discord_users_id',
            'map' => ['user_id' => 'discord_users_id'],
        ],
        'verification_tickets' => [
            'table' => 'verification.verification_tickets',
            'pk' => 'verification_tickets_id',
            'map' => ['ticket_id' => 'verification_tickets_id', 'user_id' => 'discord_users_id'],
        ],
        'verified_players' => [
            'table' => 'verification.verification_players',
            'pk' => 'verification_players_id',
            'map' => [
                'player_id' => 'verification_players_id',
                'discord_user_id' => 'discord_users_id',
                'ticket_id' => 'verification_tickets_id',
            ],
        ],
        'battle_records' => [
            'table' => 'game.game_battle_records',
            'pk' => 'game_battle_records_id',
            'map' => [
                'id' => 'game_battle_records_id',
                'discord_user_id' => 'discord_users_id',
                'player_id' => 'verification_players_id',
            ],
        ],
        'rank_history' => [
            'table' => 'game.game_rank_histories',
            'pk' => 'game_rank_histories_id',
            'map' => [
                'id' => 'game_rank_histories_id',
                'discord_user_id' => 'discord_users_id',
                'player_id' => 'verification_players_id',
            ],
        ],
        'clan_season' => [
            'table' => 'clan.clan_seasons',
            'pk' => 'clan_seasons_id',
            'map' => ['season_id' => 'clan_seasons_id'],
        ],
        'clan_ranks' => [
            'table' => 'clan.clan_ranks',
            'pk' => 'clan_ranks_id',
            'map' => ['id' => 'clan_ranks_id', 'role_id' => 'discord_role_id'],
        ],
        'clan_points' => [
            'table' => 'clan.clan_points',
            'pk' => 'clan_points_id',
            'map' => [
                'id' => 'clan_points_id',
                'player_id' => 'verification_players_id',
                'season_id' => 'clan_seasons_id',
            ],
        ],
        'clan_points_history' => [
            'table' => 'clan.clan_points_history',
            'pk' => 'clan_points_history_id',
            'map' => [
                'id' => 'clan_points_history_id',
                'player_id' => 'verification_players_id',
                'season_id' => 'clan_seasons_id',
            ],
        ],
        'clan_teams' => [
            'table' => 'clan.clan_teams',
            'pk' => 'clan_teams_id',
            'map' => ['team_id' => 'clan_teams_id'],
        ],
        'team_members' => [
            'table' => 'clan.clan_team_members',
            'pk' => 'clan_team_members_id',
            'map' => [
                'id' => 'clan_team_members_id',
                'team_id' => 'clan_teams_id',
                'player_id' => 'verification_players_id',
            ],
        ],
        'clan_wars' => [
            'table' => 'clan.clan_wars',
            'pk' => 'clan_wars_id',
            'map' => ['war_id' => 'clan_wars_id', 'our_team_id' => 'clan_teams_id'],
        ],
        'war_roster' => [
            'table' => 'clan.clan_war_rosters',
            'pk' => 'clan_war_rosters_id',
            'map' => [
                'id' => 'clan_war_rosters_id',
                'war_id' => 'clan_wars_id',
                'player_id' => 'verification_players_id',
            ],
        ],
        'player_availability' => [
            'table' => 'clan.clan_player_availabilities',
            'pk' => 'clan_player_availabilities_id',
            'map' => [
                'id' => 'clan_player_availabilities_id',
                'player_id' => 'verification_players_id',
            ],
        ],
        'rbac_roles' => [
            'table' => 'auth.auth_roles',
            'pk' => 'auth_roles_id',
            'map' => ['role_id' => 'auth_roles_id'],
        ],
        'rbac_permissions' => [
            'table' => 'auth.auth_permissions',
            'pk' => 'auth_permissions_id',
            'map' => ['permission_id' => 'auth_permissions_id'],
        ],
        'rbac_role_permissions' => [
            'table' => 'auth.auth_role_permissions',
            'pk' => 'auth_role_permissions_id',
            'map' => [
                'id' => 'auth_role_permissions_id',
                'role_id' => 'auth_roles_id',
                'permission_id' => 'auth_permissions_id',
            ],
        ],
        'rbac_user_roles' => [
            'table' => 'auth.auth_user_roles',
            'pk' => 'auth_user_roles_id',
            'map' => [
                'id' => 'auth_user_roles_id',
                'user_id' => 'discord_users_id',
                'role_id' => 'auth_roles_id',
            ],
        ],
        'audit_logs' => [
            'table' => 'system.system_audit_logs',
            'pk' => 'system_audit_logs_id',
            'map' => ['id' => 'system_audit_logs_id'],
        ],
    ];

    public function run(): void
    {
        $dataDir = base_path('data');
        if (!File::isDirectory($dataDir)) {
            $this->command->warn("Data directory not found at: {$dataDir}");
            return;
        }

        $defaultDepId = DB::table('global.global_departemen')
            ->where('is_default', true)
            ->value('global_departemen_id');

        foreach (self::TABLE_MAP as $legacyName => $cfg) {
            $jsonFile = "{$dataDir}/{$legacyName}.json";
            if (!File::exists($jsonFile)) {
                continue;
            }

            $rows = json_decode(File::get($jsonFile), true);
            if (empty($rows)) {
                continue;
            }

            $count = 0;
            foreach ($rows as $row) {
                $mapped = [];
                foreach ($row as $k => $v) {
                    $newKey = $cfg['map'][$k] ?? $k;
                    $mapped[$newKey] = is_array($v) ? json_encode($v) : $v;
                }

                if ($defaultDepId && empty($mapped['global_departemen_id'])) {
                    $mapped['global_departemen_id'] = $defaultDepId;
                }

                $pkCol = $cfg['pk'];
                if (!isset($mapped[$pkCol])) {
                    continue;
                }

                try {
                    DB::table($cfg['table'])->updateOrInsert(
                        [$pkCol => $mapped[$pkCol]],
                        $mapped
                    );
                    $count++;
                } catch (\Throwable) {
                    // ignore duplicates or foreign key warnings
                }
            }

            $this->command->info("Seeded {$count} rows into '{$cfg['table']}'");
        }
    }
}
