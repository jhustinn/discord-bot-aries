<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('discord.discord_event_hooks')) {
            Schema::create('discord.discord_event_hooks', function (Blueprint $table) {
                $table->uuid('discord_event_hooks_id')->primary();
                $table->uuid('global_departemen_id')->index('idx_deh_dep');
                $table->string('discord_guilds_id', 64)->nullable()->index('idx_deh_guild');
                $table->string('name', 120);
                $table->string('event_type', 50)->index('idx_deh_event');
                $table->string('action_type', 40);
                $table->string('channel_id', 64)->nullable();
                $table->string('role_id', 64)->nullable();
                $table->text('webhook_url')->nullable();
                $table->text('webhook_secret_encrypted')->nullable();
                $table->jsonb('filter_config')->nullable();
                $table->text('message_template')->nullable();
                $table->jsonb('embed_config')->nullable();
                $table->boolean('is_enabled')->default(true)->index('idx_deh_enabled');
                $table->unsignedBigInteger('trigger_count')->default(0);
                $table->timestamp('last_triggered_at')->nullable();
                $table->text('last_error')->nullable();
                $table->timestamps();

                $table->foreign('global_departemen_id', 'fk_deh_dep')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');
            });
        }

        if (!Schema::hasTable('discord.discord_event_hook_logs')) {
            Schema::create('discord.discord_event_hook_logs', function (Blueprint $table) {
                $table->uuid('discord_event_hook_logs_id')->primary();
                $table->uuid('global_departemen_id')->index('idx_dehl_dep');
                $table->uuid('discord_event_hooks_id')->index('idx_dehl_hook');
                $table->string('event_type', 50);
                $table->string('action_type', 40);
                $table->string('status', 20)->index('idx_dehl_status');
                $table->integer('http_status')->nullable();
                $table->string('target', 255)->nullable();
                $table->text('summary')->nullable();
                $table->jsonb('payload')->nullable();
                $table->integer('duration_ms')->nullable();
                $table->timestamp('created_at')->useCurrent()->index('idx_dehl_created');

                $table->foreign('global_departemen_id', 'fk_dehl_dep')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');

                $table->foreign('discord_event_hooks_id', 'fk_dehl_hook')
                    ->references('discord_event_hooks_id')
                    ->on('discord.discord_event_hooks')
                    ->onDelete('cascade');
            });
        }

        // Ensure 'discord-hooks' menu is added to existing Pro & Enterprise plans cleanly
        if (Schema::hasTable('global.global_subscription_plans')) {
            $plans = DB::table('global.global_subscription_plans')->get();
            foreach ($plans as $p) {
                $features = json_decode((string) ($p->features ?? '[]'), true) ?: [];
                $menus = json_decode((string) ($p->allowed_menus ?? '[]'), true) ?: [];
                if (in_array('welcome_hooks', $features, true) && !in_array('discord-hooks', $menus, true)) {
                    $menus[] = 'discord-hooks';
                    DB::table('global.global_subscription_plans')
                        ->where('global_subscription_plans_id', $p->global_subscription_plans_id)
                        ->update(['allowed_menus' => json_encode(array_values(array_unique($menus)))]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('discord.discord_event_hook_logs');
        Schema::dropIfExists('discord.discord_event_hooks');
    }
};
