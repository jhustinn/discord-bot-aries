<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    private const SCHEMAS = ['system', 'auth', 'discord', 'verification', 'game', 'clan'];

    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new \RuntimeException('Multi-schema database redesign requires PostgreSQL (DB_CONNECTION=pgsql).');
        }

        // 1. Create domain schemas
        foreach (self::SCHEMAS as $schema) {
            DB::statement("CREATE SCHEMA IF NOT EXISTS \"{$schema}\"");
        }

        // 2. Remove unused legacy Sanctum table
        DB::statement('DROP TABLE IF EXISTS public.personal_access_tokens CASCADE');

        // 3. Move & rename existing tables from public.* into target schemas (ZERO DATA LOSS)
        $moves = [
            // system
            ['notifications', 'system', 'system_notifications', ['id' => 'system_notifications_id']],
            ['audit_logs', 'system', 'system_audit_logs', ['id' => 'system_audit_logs_id']],

            // auth
            ['users', 'auth', 'auth_users', ['id' => 'auth_users_id']],
            ['password_reset_tokens', 'auth', 'auth_password_reset_tokens', []],
            ['rbac_roles', 'auth', 'auth_roles', ['role_id' => 'auth_roles_id']],
            ['rbac_permissions', 'auth', 'auth_permissions', ['permission_id' => 'auth_permissions_id']],
            ['rbac_role_permissions', 'auth', 'auth_role_permissions', [
                'id' => 'auth_role_permissions_id',
                'role_id' => 'auth_roles_id',
                'permission_id' => 'auth_permissions_id',
            ]],
            ['rbac_user_roles', 'auth', 'auth_user_roles', [
                'id' => 'auth_user_roles_id',
                'user_id' => 'discord_users_id',
                'role_id' => 'auth_roles_id',
            ]],

            // discord
            ['bot_settings', 'discord', 'discord_bot_settings', ['id' => 'discord_bot_settings_id']],
            ['discord_users', 'discord', 'discord_users', ['user_id' => 'discord_users_id']],

            // verification
            ['verification_tickets', 'verification', 'verification_tickets', [
                'ticket_id' => 'verification_tickets_id',
                'user_id' => 'discord_users_id',
            ]],
            ['verified_players', 'verification', 'verification_players', [
                'player_id' => 'verification_players_id',
                'discord_user_id' => 'discord_users_id',
                'ticket_id' => 'verification_tickets_id',
            ]],

            // game
            ['ships', 'game', 'game_ships', ['id' => 'game_ships_id']],
            ['battle_records', 'game', 'game_battle_records', [
                'id' => 'game_battle_records_id',
                'discord_user_id' => 'discord_users_id',
                'player_id' => 'verification_players_id',
            ]],
            ['rank_history', 'game', 'game_rank_histories', [
                'id' => 'game_rank_histories_id',
                'discord_user_id' => 'discord_users_id',
                'player_id' => 'verification_players_id',
            ]],

            // clan
            ['clan_season', 'clan', 'clan_seasons', ['season_id' => 'clan_seasons_id']],
            ['clan_teams', 'clan', 'clan_teams', ['team_id' => 'clan_teams_id']],
            ['team_members', 'clan', 'clan_team_members', [
                'id' => 'clan_team_members_id',
                'team_id' => 'clan_teams_id',
                'player_id' => 'verification_players_id',
            ]],
            ['clan_wars', 'clan', 'clan_wars', [
                'war_id' => 'clan_wars_id',
                'our_team_id' => 'clan_teams_id',
            ]],
            ['war_roster', 'clan', 'clan_war_rosters', [
                'id' => 'clan_war_rosters_id',
                'war_id' => 'clan_wars_id',
                'player_id' => 'verification_players_id',
            ]],
            ['clan_ranks', 'clan', 'clan_ranks', [
                'id' => 'clan_ranks_id',
                'role_id' => 'discord_role_id',
            ]],
            ['clan_points', 'clan', 'clan_points', [
                'id' => 'clan_points_id',
                'player_id' => 'verification_players_id',
                'season_id' => 'clan_seasons_id',
            ]],
            ['clan_points_history', 'clan', 'clan_points_history', [
                'id' => 'clan_points_history_id',
                'player_id' => 'verification_players_id',
                'season_id' => 'clan_seasons_id',
            ]],
            ['player_availability', 'clan', 'clan_player_availabilities', [
                'id' => 'clan_player_availabilities_id',
                'player_id' => 'verification_players_id',
            ]],
        ];

        foreach ($moves as [$oldName, $targetSchema, $newName, $columnRenames]) {
            if ($this->tableExists('public', $oldName) && !$this->tableExists($targetSchema, $newName)) {
                DB::statement("ALTER TABLE public.\"{$oldName}\" SET SCHEMA \"{$targetSchema}\"");
                if ($oldName !== $newName) {
                    DB::statement("ALTER TABLE \"{$targetSchema}\".\"{$oldName}\" RENAME TO \"{$newName}\"");
                }
            }

            if ($this->tableExists($targetSchema, $newName)) {
                foreach ($columnRenames as $oldCol => $newCol) {
                    if ($this->columnExists($targetSchema, $newName, $oldCol) && !$this->columnExists($targetSchema, $newName, $newCol)) {
                        DB::statement("ALTER TABLE \"{$targetSchema}\".\"{$newName}\" RENAME COLUMN \"{$oldCol}\" TO \"{$newCol}\"");
                    }
                }
            }
        }

        // 4. Add structural enhancement columns
        if (!$this->columnExists('auth', 'auth_users', 'discord_users_id')) {
            DB::statement('ALTER TABLE auth.auth_users ADD COLUMN discord_users_id VARCHAR(64) NULL');
            DB::statement('ALTER TABLE auth.auth_users ADD COLUMN avatar TEXT NULL');
            DB::statement('CREATE INDEX IF NOT EXISTS idx_auth_users_discord_id ON auth.auth_users (discord_users_id)');
        }

        if (!$this->columnExists('discord', 'discord_users', 'global_name')) {
            DB::statement('ALTER TABLE discord.discord_users ADD COLUMN global_name VARCHAR(255) NULL');
            DB::statement('ALTER TABLE discord.discord_users ADD COLUMN avatar TEXT NULL');
            DB::statement('ALTER TABLE discord.discord_users ADD COLUMN is_bot BOOLEAN NOT NULL DEFAULT FALSE');
        }

        if (!$this->columnExists('game', 'game_battle_records', 'game_ships_id')) {
            DB::statement('ALTER TABLE game.game_battle_records ADD COLUMN game_ships_id UUID NULL');
            // Backfill game_ships_id by matching ship_name
            DB::statement('
                UPDATE game.game_battle_records br
                SET game_ships_id = s.game_ships_id
                FROM game.game_ships s
                WHERE LOWER(br.ship_name) = LOWER(s.name) AND br.game_ships_id IS NULL
            ');
        }

        // 5. Create new dedicated tables: discord.discord_guilds & verification.verification_ticket_transcripts
        if (!$this->tableExists('discord', 'discord_guilds')) {
            Schema::create('discord.discord_guilds', function (Blueprint $table) {
                $table->string('discord_guilds_id', 64)->primary();
                $table->string('name');
                $table->text('icon')->nullable();
                $table->integer('member_count')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (!$this->tableExists('verification', 'verification_ticket_transcripts')) {
            Schema::create('verification.verification_ticket_transcripts', function (Blueprint $table) {
                $table->uuid('verification_ticket_transcripts_id')->primary();
                $table->uuid('verification_tickets_id')->index();
                $table->integer('message_count')->default(0);
                $table->jsonb('messages')->nullable();
                $table->text('plain_text')->nullable();
                $table->timestamp('archived_at')->useCurrent();
                $table->timestamps();
            });

            // Migrate historical TICKET_ARCHIVED rows out of system.system_audit_logs
            $archivedLogs = DB::table('system.system_audit_logs')
                ->where('action', 'TICKET_ARCHIVED')
                ->whereNotNull('target_id')
                ->get();

            foreach ($archivedLogs as $log) {
                if (!Str::isUuid((string) $log->target_id)) {
                    continue;
                }
                $ticketExists = DB::table('verification.verification_tickets')
                    ->where('verification_tickets_id', $log->target_id)
                    ->exists();
                if (!$ticketExists) {
                    continue;
                }
                $details = is_string($log->details) ? json_decode($log->details, true) : (array) $log->details;
                $msgs = $details['transcript'] ?? [];
                DB::table('verification.verification_ticket_transcripts')->insert([
                    'verification_ticket_transcripts_id' => (string) Str::uuid(),
                    'verification_tickets_id' => $log->target_id,
                    'message_count' => (int) ($details['messageCount'] ?? count($msgs)),
                    'messages' => json_encode($msgs),
                    'archived_at' => $log->created_at ?? now(),
                    'created_at' => $log->created_at ?? now(),
                    'updated_at' => now(),
                ]);
            }
        }

        // 6. Clean up orphaned pivot rows before adding Foreign Keys, then add Indexes & Foreign Keys
        DB::statement('DELETE FROM auth.auth_role_permissions WHERE auth_roles_id NOT IN (SELECT auth_roles_id FROM auth.auth_roles)');
        DB::statement('DELETE FROM auth.auth_role_permissions WHERE auth_permissions_id NOT IN (SELECT auth_permissions_id FROM auth.auth_permissions)');
        DB::statement('DELETE FROM auth.auth_user_roles WHERE auth_roles_id NOT IN (SELECT auth_roles_id FROM auth.auth_roles)');
        DB::statement('DELETE FROM clan.clan_team_members WHERE clan_teams_id NOT IN (SELECT clan_teams_id FROM clan.clan_teams)');
        DB::statement('DELETE FROM clan.clan_war_rosters WHERE clan_wars_id NOT IN (SELECT clan_wars_id FROM clan.clan_wars)');

        $this->addForeignKeyIfMissing('auth', 'auth_role_permissions', 'fk_arp_role', 'auth_roles_id', 'auth', 'auth_roles', 'auth_roles_id', 'CASCADE');
        $this->addForeignKeyIfMissing('auth', 'auth_role_permissions', 'fk_arp_perm', 'auth_permissions_id', 'auth', 'auth_permissions', 'auth_permissions_id', 'CASCADE');
        $this->addForeignKeyIfMissing('auth', 'auth_user_roles', 'fk_aur_role', 'auth_roles_id', 'auth', 'auth_roles', 'auth_roles_id', 'CASCADE');
        $this->addForeignKeyIfMissing('verification', 'verification_ticket_transcripts', 'fk_vtt_ticket', 'verification_tickets_id', 'verification', 'verification_tickets', 'verification_tickets_id', 'CASCADE');
        $this->addForeignKeyIfMissing('game', 'game_battle_records', 'fk_gbr_ship', 'game_ships_id', 'game', 'game_ships', 'game_ships_id', 'SET NULL');
        $this->addForeignKeyIfMissing('clan', 'clan_team_members', 'fk_ctm_team', 'clan_teams_id', 'clan', 'clan_teams', 'clan_teams_id', 'CASCADE');
        $this->addForeignKeyIfMissing('clan', 'clan_war_rosters', 'fk_cwr_war', 'clan_wars_id', 'clan', 'clan_wars', 'clan_wars_id', 'CASCADE');

        // 7. Performance Indexes
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vt_status ON verification.verification_tickets (ticket_status)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vt_discord_user ON verification.verification_tickets (discord_users_id)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vp_discord_user ON verification.verification_players (discord_users_id)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_aur_discord_user ON auth.auth_user_roles (discord_users_id)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_sal_category ON system.system_audit_logs (action_category)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_sn_unread ON system.system_notifications (is_read, created_at DESC)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_gbr_ship_id ON game.game_battle_records (game_ships_id)');
    }

    public function down(): void
    {
        // Forward-only schema redesign migration
    }

    private function tableExists(string $schema, string $table): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = ? LIMIT 1',
            [$schema, $table]
        );
        return $row !== null;
    }

    private function columnExists(string $schema, string $table, string $column): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ? LIMIT 1',
            [$schema, $table, $column]
        );
        return $row !== null;
    }

    private function addForeignKeyIfMissing(
        string $schema,
        string $table,
        string $constraint,
        string $column,
        string $refSchema,
        string $refTable,
        string $refColumn,
        string $onDelete = 'CASCADE'
    ): void {
        $exists = DB::selectOne(
            'SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = ? AND table_name = ? AND constraint_name = ? LIMIT 1',
            [$schema, $table, $constraint]
        );

        if (!$exists) {
            DB::statement(
                "ALTER TABLE \"{$schema}\".\"{$table}\" ADD CONSTRAINT \"{$constraint}\" FOREIGN KEY (\"{$column}\") REFERENCES \"{$refSchema}\".\"{$refTable}\" (\"{$refColumn}\") ON DELETE {$onDelete}"
            );
        }
    }
};
