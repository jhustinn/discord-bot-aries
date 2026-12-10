<?php

use App\Models\DiscordBotCommand;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        // 1. Add bot profile & presence columns to discord.discord_bot_settings
        $profileColumns = [
            'bot_name' => 'VARCHAR(80) NULL',
            'bot_description' => 'TEXT NULL',
            'bot_avatar_url' => 'TEXT NULL',
            'bot_banner_url' => 'TEXT NULL',
            'bot_status' => "VARCHAR(20) NOT NULL DEFAULT 'online'",
            'bot_activity_type' => "VARCHAR(20) NOT NULL DEFAULT 'watching'",
            'bot_activity_text' => 'VARCHAR(128) NULL',
        ];

        foreach ($profileColumns as $col => $ddl) {
            if (!$this->columnExists('discord', 'discord_bot_settings', $col)) {
                DB::statement("ALTER TABLE discord.discord_bot_settings ADD COLUMN \"{$col}\" {$ddl}");
            }
        }

        // 2. Create discord.discord_bot_commands
        if (!$this->tableExists('discord', 'discord_bot_commands')) {
            Schema::create('discord.discord_bot_commands', function (Blueprint $table) {
                $table->uuid('discord_bot_commands_id')->primary();
                $table->uuid('global_departemen_id')->index();
                $table->string('name', 32);
                $table->string('description', 100);
                $table->string('handler_type', 40)->default('reply_text');
                $table->jsonb('options_schema')->nullable();
                $table->text('response_template')->nullable();
                $table->jsonb('embed_config')->nullable();
                $table->jsonb('action_config')->nullable();
                $table->string('default_member_permissions', 32)->nullable();
                $table->boolean('is_builtin')->default(false);
                $table->boolean('is_enabled')->default(true);
                $table->timestamps();
            });

            DB::statement('ALTER TABLE discord.discord_bot_commands ADD CONSTRAINT fk_dbc_departemen FOREIGN KEY (global_departemen_id) REFERENCES "global".global_departemen (global_departemen_id) ON DELETE CASCADE');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS uq_dbc_dep_name ON discord.discord_bot_commands (global_departemen_id, name)');
        }

        // 3. Seed default built-in commands for every existing departemen
        $depIds = DB::table('global.global_departemen')->pluck('global_departemen_id');
        foreach ($depIds as $depId) {
            DiscordBotCommand::ensureDefaultsForDepartemen((string) $depId);
        }
    }

    public function down(): void
    {
        // Forward-only migration
    }

    private function tableExists(string $schema, string $table): bool
    {
        return DB::selectOne(
            'SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = ? LIMIT 1',
            [$schema, $table]
        ) !== null;
    }

    private function columnExists(string $schema, string $table, string $column): bool
    {
        return DB::selectOne(
            'SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ? LIMIT 1',
            [$schema, $table, $column]
        ) !== null;
    }
};
