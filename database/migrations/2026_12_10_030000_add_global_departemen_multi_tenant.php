<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    private const TENANT_TABLES = [
        // schema => [table => short_prefix]
        'system' => [
            'system_notifications' => 'sn',
            'system_audit_logs' => 'sal',
        ],
        'auth' => [
            'auth_users' => 'au',
            'auth_roles' => 'ar',
            'auth_permissions' => 'ap',
            'auth_role_permissions' => 'arp',
            'auth_user_roles' => 'aur',
        ],
        'discord' => [
            'discord_bot_settings' => 'dbs',
            'discord_guilds' => 'dg',
            'discord_users' => 'du',
        ],
        'verification' => [
            'verification_tickets' => 'vt',
            'verification_ticket_transcripts' => 'vtt',
            'verification_players' => 'vp',
        ],
        'game' => [
            'game_ships' => 'gs',
            'game_battle_records' => 'gbr',
            'game_rank_histories' => 'grh',
        ],
        'clan' => [
            'clan_seasons' => 'cs',
            'clan_teams' => 'ct',
            'clan_team_members' => 'ctm',
            'clan_wars' => 'cw',
            'clan_war_rosters' => 'cwr',
            'clan_ranks' => 'cr',
            'clan_points' => 'cp',
            'clan_points_history' => 'cph',
            'clan_player_availabilities' => 'cpa',
        ],
    ];

    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        // 1. Create the "global" PostgreSQL schema
        DB::statement('CREATE SCHEMA IF NOT EXISTS "global"');

        // 2. Create global.global_departemen (Clients / Tenants master table)
        if (!$this->tableExists('global', 'global_departemen')) {
            Schema::create('global.global_departemen', function (Blueprint $table) {
                $table->uuid('global_departemen_id')->primary();
                $table->string('code', 32)->unique();
                $table->string('name', 120);
                $table->string('slug', 100)->unique();
                $table->string('clan_tag', 32)->nullable();
                $table->text('logo_url')->nullable();
                $table->text('description')->nullable();
                $table->boolean('is_active')->default(true);
                $table->boolean('is_default')->default(false);
                $table->jsonb('settings')->nullable();
                $table->timestamps();
            });
        }

        // 3. Seed default client: ARIES
        $aries = DB::table('global.global_departemen')->where('code', 'ARIES')->first();
        if (!$aries) {
            $ariesId = (string) Str::uuid();
            DB::table('global.global_departemen')->insert([
                'global_departemen_id' => $ariesId,
                'code' => 'ARIES',
                'name' => 'ARIES Clan',
                'slug' => 'aries',
                'clan_tag' => 'ARIES',
                'description' => 'Default client — ARIES Modern Warships Clan',
                'is_active' => true,
                'is_default' => true,
                'settings' => json_encode(['theme' => 'brand', 'timezone' => 'Asia/Jakarta']),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            $ariesId = (string) $aries->global_departemen_id;
        }

        // 4. Add global_departemen_id to all 25 domain & master tables, backfill with ARIES, add index & FK
        foreach (self::TENANT_TABLES as $schema => $tables) {
            foreach ($tables as $table => $prefix) {
                if (!$this->tableExists($schema, $table)) {
                    continue;
                }

                if (!$this->columnExists($schema, $table, 'global_departemen_id')) {
                    DB::statement("ALTER TABLE \"{$schema}\".\"{$table}\" ADD COLUMN \"global_departemen_id\" UUID NULL");
                }

                DB::statement(
                    "UPDATE \"{$schema}\".\"{$table}\" SET \"global_departemen_id\" = ? WHERE \"global_departemen_id\" IS NULL",
                    [$ariesId]
                );

                DB::statement("CREATE INDEX IF NOT EXISTS \"idx_{$prefix}_departemen\" ON \"{$schema}\".\"{$table}\" (\"global_departemen_id\")");

                $onDelete = ($schema === 'auth' && $table === 'auth_users') ? 'SET NULL' : 'CASCADE';
                $this->addForeignKeyIfMissing(
                    $schema,
                    $table,
                    "fk_{$prefix}_departemen",
                    'global_departemen_id',
                    'global',
                    'global_departemen',
                    'global_departemen_id',
                    $onDelete
                );
            }
        }

        // 5. Convert global single-tenant UNIQUE constraints into per-departemen UNIQUE constraints
        $this->replaceUniqueWithTenantUnique('auth', 'auth_roles', ['role_slug'], 'uq_ar_dep_role_slug');
        $this->replaceUniqueWithTenantUnique('auth', 'auth_permissions', ['permission_slug'], 'uq_ap_dep_perm_slug');
        $this->replaceUniqueWithTenantUnique('game', 'game_ships', ['name'], 'uq_gs_dep_name');
        $this->replaceUniqueWithTenantUnique('clan', 'clan_ranks', ['rank_name'], 'uq_cr_dep_rank_name');
        $this->replaceUniqueWithTenantUnique('game', 'game_rank_histories', ['discord_users_id', 'season_number'], 'uq_grh_dep_user_season');
    }

    public function down(): void
    {
        // Forward-only multi-tenant upgrade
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

    /**
     * Drop any legacy unique constraint/index matching only $columns (without global_departemen_id),
     * then create a composite unique index on (global_departemen_id, ...$columns).
     */
    private function replaceUniqueWithTenantUnique(string $schema, string $table, array $columns, string $newIndexName): void
    {
        $targetCols = implode(',', $columns);

        // Find unique constraints on this table whose exact column list matches $columns
        $constraints = DB::select("
            SELECT con.conname,
                   string_agg(att.attname, ',' ORDER BY u.ord) AS cols
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
            CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS u(attnum, ord)
            JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = u.attnum
            WHERE nsp.nspname = ? AND rel.relname = ? AND con.contype = 'u'
            GROUP BY con.conname
        ", [$schema, $table]);

        foreach ($constraints as $con) {
            if ($con->cols === $targetCols) {
                DB::statement("ALTER TABLE \"{$schema}\".\"{$table}\" DROP CONSTRAINT IF EXISTS \"{$con->conname}\"");
            }
        }

        // Also drop standalone unique indexes matching only $columns
        $indexes = DB::select("
            SELECT idx_cls.relname AS index_name,
                   string_agg(att.attname, ',' ORDER BY u.ord) AS cols
            FROM pg_index ix
            JOIN pg_class tbl ON tbl.oid = ix.indrelid
            JOIN pg_namespace nsp ON nsp.oid = tbl.relnamespace
            JOIN pg_class idx_cls ON idx_cls.oid = ix.indexrelid
            CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS u(attnum, ord)
            JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = u.attnum
            WHERE nsp.nspname = ? AND tbl.relname = ? AND ix.indisunique = true AND ix.indisprimary = false
            GROUP BY idx_cls.relname
        ", [$schema, $table]);

        foreach ($indexes as $idx) {
            if ($idx->cols === $targetCols) {
                DB::statement("DROP INDEX IF EXISTS \"{$schema}\".\"{$idx->index_name}\"");
            }
        }

        $quotedCols = implode(', ', array_map(fn ($c) => "\"{$c}\"", array_merge(['global_departemen_id'], $columns)));
        DB::statement("CREATE UNIQUE INDEX IF NOT EXISTS \"{$newIndexName}\" ON \"{$schema}\".\"{$table}\" ({$quotedCols})");
    }
};
