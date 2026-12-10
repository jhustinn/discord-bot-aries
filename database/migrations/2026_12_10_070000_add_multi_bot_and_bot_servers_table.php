<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Enhance discord.discord_bot_settings to support Departemen -> Many Bots
        Schema::table('discord.discord_bot_settings', function (Blueprint $table) {
            if (!Schema::hasColumn('discord.discord_bot_settings', 'label')) {
                $table->string('label', 120)->nullable()->after('global_departemen_id');
            }
            if (!Schema::hasColumn('discord.discord_bot_settings', 'discord_application_id')) {
                $table->string('discord_application_id', 64)->nullable()->after('label');
            }
            if (!Schema::hasColumn('discord.discord_bot_settings', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('auto_reconnect');
            }
            if (!Schema::hasColumn('discord.discord_bot_settings', 'is_primary')) {
                $table->boolean('is_primary')->default(false)->after('is_active');
            }
        });

        // Mark existing bot rows as primary & give them a clean label
        DB::statement("
            UPDATE discord.discord_bot_settings
            SET
                label = COALESCE(NULLIF(label, ''), NULLIF(bot_name, ''), 'Primary Bot'),
                is_primary = true,
                is_active = true
            WHERE label IS NULL OR label = ''
        ");

        // 2. Create discord.discord_bot_servers (Bot -> Many Discord Servers with per-server config)
        if (!Schema::hasTable('discord.discord_bot_servers')) {
            Schema::create('discord.discord_bot_servers', function (Blueprint $table) {
                $table->uuid('discord_bot_servers_id')->primary();
                $table->uuid('global_departemen_id')->index('idx_dbs_dep');
                $table->unsignedBigInteger('discord_bot_settings_id')->index('idx_dbs_bot');
                $table->string('discord_guilds_id', 64)->index('idx_dbs_guild');
                $table->string('server_name', 255)->nullable();
                $table->text('server_icon')->nullable();
                $table->string('welcome_channel_id', 64)->nullable();
                $table->string('ticket_category_id', 64)->nullable();
                $table->string('closed_category_id', 64)->nullable();
                $table->string('verified_role_id', 64)->nullable();
                $table->boolean('is_active')->default(true);
                $table->boolean('is_default_server')->default(false);
                $table->timestamp('assigned_at')->nullable();
                $table->timestamps();

                $table->unique(['discord_bot_settings_id', 'discord_guilds_id'], 'uq_dbs_bot_guild');

                $table->foreign('global_departemen_id', 'fk_dbs_dep')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');

                $table->foreign('discord_bot_settings_id', 'fk_dbs_bot')
                    ->references('discord_bot_settings_id')
                    ->on('discord.discord_bot_settings')
                    ->onDelete('cascade');
            });
        }

        // 3. Link discord.discord_bot_commands optionally to a specific bot
        Schema::table('discord.discord_bot_commands', function (Blueprint $table) {
            if (!Schema::hasColumn('discord.discord_bot_commands', 'discord_bot_settings_id')) {
                $table->unsignedBigInteger('discord_bot_settings_id')->nullable()->after('global_departemen_id')->index('idx_dbc_bot');
                $table->foreign('discord_bot_settings_id', 'fk_dbc_bot')
                    ->references('discord_bot_settings_id')
                    ->on('discord.discord_bot_settings')
                    ->onDelete('set null');
            }
        });

        // 4. Backfill existing bot -> server assignments cleanly (zero data loss)
        $bots = DB::table('discord.discord_bot_settings')->get();
        foreach ($bots as $bot) {
            $depId = $bot->global_departemen_id;
            if (!$depId) {
                continue;
            }

            // Link existing commands in this departemen to the primary bot
            DB::table('discord.discord_bot_commands')
                ->where('global_departemen_id', $depId)
                ->whereNull('discord_bot_settings_id')
                ->update(['discord_bot_settings_id' => $bot->discord_bot_settings_id]);

            // Collect guilds already registered for this departemen or configured on the bot
            $guilds = DB::table('discord.discord_guilds')
                ->where('global_departemen_id', $depId)
                ->get();

            $hasDefault = false;
            foreach ($guilds as $g) {
                if (!preg_match('/^\d{15,22}$/', (string) $g->discord_guilds_id)) {
                    continue;
                }
                $isDef = (!$hasDefault && ((string) $bot->guild_id === (string) $g->discord_guilds_id || $guilds->count() === 1));
                if ($isDef) {
                    $hasDefault = true;
                }
                DB::table('discord.discord_bot_servers')->updateOrInsert(
                    [
                        'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                        'discord_guilds_id' => (string) $g->discord_guilds_id,
                    ],
                    [
                        'discord_bot_servers_id' => (string) Str::uuid(),
                        'global_departemen_id' => $depId,
                        'server_name' => $g->name,
                        'server_icon' => $g->icon,
                        'welcome_channel_id' => $bot->welcome_channel_id,
                        'ticket_category_id' => $bot->ticket_category_id,
                        'closed_category_id' => $bot->closed_category_id,
                        'verified_role_id' => $bot->verified_role_id,
                        'is_active' => true,
                        'is_default_server' => $isDef,
                        'assigned_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]
                );
            }

            // If bot had a valid Snowflake guild_id not yet in discord_guilds, assign it too
            if (!empty($bot->guild_id) && preg_match('/^\d{15,22}$/', (string) $bot->guild_id)) {
                $exists = DB::table('discord.discord_bot_servers')
                    ->where('discord_bot_settings_id', $bot->discord_bot_settings_id)
                    ->where('discord_guilds_id', (string) $bot->guild_id)
                    ->exists();
                if (!$exists) {
                    DB::table('discord.discord_bot_servers')->insert([
                        'discord_bot_servers_id' => (string) Str::uuid(),
                        'global_departemen_id' => $depId,
                        'discord_bot_settings_id' => $bot->discord_bot_settings_id,
                        'discord_guilds_id' => (string) $bot->guild_id,
                        'server_name' => 'Discord Server ' . $bot->guild_id,
                        'welcome_channel_id' => $bot->welcome_channel_id,
                        'ticket_category_id' => $bot->ticket_category_id,
                        'closed_category_id' => $bot->closed_category_id,
                        'verified_role_id' => $bot->verified_role_id,
                        'is_active' => true,
                        'is_default_server' => !$hasDefault,
                        'assigned_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('discord.discord_bot_commands', 'discord_bot_settings_id')) {
            Schema::table('discord.discord_bot_commands', function (Blueprint $table) {
                $table->dropForeign('fk_dbc_bot');
                $table->dropIndex('idx_dbc_bot');
                $table->dropColumn('discord_bot_settings_id');
            });
        }

        Schema::dropIfExists('discord.discord_bot_servers');

        Schema::table('discord.discord_bot_settings', function (Blueprint $table) {
            foreach (['label', 'discord_application_id', 'is_active', 'is_primary'] as $col) {
                if (Schema::hasColumn('discord.discord_bot_settings', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
