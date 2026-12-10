<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        $defaultDepId = DB::table('global.global_departemen')
            ->where('is_default', true)
            ->value('global_departemen_id');

        // 1. Backfill from verification.verification_players
        DB::statement("
            INSERT INTO discord.discord_users (discord_users_id, global_departemen_id, username, global_name, is_bot, joined_at, created_at, updated_at)
            SELECT DISTINCT ON (vp.discord_users_id)
                vp.discord_users_id,
                COALESCE(vp.global_departemen_id, ?::uuid),
                COALESCE(NULLIF(vp.player_name, ''), vp.discord_users_id),
                vp.player_name,
                false,
                COALESCE(vp.verified_at, vp.created_at, NOW()),
                COALESCE(vp.created_at, NOW()),
                NOW()
            FROM verification.verification_players vp
            WHERE vp.discord_users_id IS NOT NULL AND TRIM(vp.discord_users_id) <> ''
            ORDER BY vp.discord_users_id, vp.created_at DESC
            ON CONFLICT (discord_users_id) DO NOTHING
        ", [$defaultDepId]);

        // 2. Backfill from verification.verification_tickets
        DB::statement("
            INSERT INTO discord.discord_users (discord_users_id, global_departemen_id, username, global_name, is_bot, joined_at, created_at, updated_at)
            SELECT DISTINCT ON (vt.discord_users_id)
                vt.discord_users_id,
                COALESCE(vt.global_departemen_id, ?::uuid),
                COALESCE(NULLIF(vt.in_game_name, ''), NULLIF(vt.player_name, ''), vt.discord_users_id),
                COALESCE(NULLIF(vt.player_name, ''), vt.in_game_name),
                false,
                COALESCE(vt.created_at, NOW()),
                COALESCE(vt.created_at, NOW()),
                NOW()
            FROM verification.verification_tickets vt
            WHERE vt.discord_users_id IS NOT NULL AND TRIM(vt.discord_users_id) <> ''
            ORDER BY vt.discord_users_id, vt.created_at DESC
            ON CONFLICT (discord_users_id) DO NOTHING
        ", [$defaultDepId]);

        // 3. Backfill from game.game_battle_records
        DB::statement("
            INSERT INTO discord.discord_users (discord_users_id, global_departemen_id, username, global_name, is_bot, joined_at, created_at, updated_at)
            SELECT DISTINCT ON (gbr.discord_users_id)
                gbr.discord_users_id,
                COALESCE(gbr.global_departemen_id, ?::uuid),
                COALESCE(NULLIF(gbr.player_name, ''), gbr.discord_users_id),
                gbr.player_name,
                false,
                COALESCE(gbr.submitted_at, gbr.created_at, NOW()),
                COALESCE(gbr.created_at, NOW()),
                NOW()
            FROM game.game_battle_records gbr
            WHERE gbr.discord_users_id IS NOT NULL AND TRIM(gbr.discord_users_id) <> ''
            ORDER BY gbr.discord_users_id, gbr.created_at DESC
            ON CONFLICT (discord_users_id) DO NOTHING
        ", [$defaultDepId]);

        // 4. Backfill from auth.auth_user_roles
        DB::statement("
            INSERT INTO discord.discord_users (discord_users_id, global_departemen_id, username, is_bot, joined_at, created_at, updated_at)
            SELECT DISTINCT ON (aur.discord_users_id)
                aur.discord_users_id,
                COALESCE(aur.global_departemen_id, ?::uuid),
                aur.discord_users_id,
                false,
                COALESCE(aur.assigned_at, aur.created_at, NOW()),
                COALESCE(aur.created_at, NOW()),
                NOW()
            FROM auth.auth_user_roles aur
            WHERE aur.discord_users_id IS NOT NULL AND TRIM(aur.discord_users_id) <> ''
            ORDER BY aur.discord_users_id, aur.created_at DESC
            ON CONFLICT (discord_users_id) DO NOTHING
        ", [$defaultDepId]);
    }

    public function down(): void
    {
        // Non-destructive backfill
    }
};
