<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE SCHEMA IF NOT EXISTS discord');

        if (!Schema::hasTable('discord.discord_custom_events')) {
            Schema::create('discord.discord_custom_events', function (Blueprint $table) {
                $table->uuid('discord_custom_events_id')->primary();
                $table->uuid('global_departemen_id')->index();
                $table->string('event_key', 80);
                $table->string('name', 120);
                $table->text('description')->nullable();
                $table->string('icon', 16)->default('⚡');
                $table->string('trigger_mode', 24)->default('webhook'); // webhook | schedule | manual
                $table->string('webhook_token', 80)->unique();
                $table->string('schedule_cron', 64)->nullable();
                $table->string('schedule_timezone', 64)->default('Asia/Jakarta');
                $table->jsonb('default_payload')->nullable();
                $table->boolean('is_enabled')->default(true);
                $table->unsignedInteger('trigger_count')->default(0);
                $table->timestamp('last_triggered_at')->nullable();
                $table->timestamps();

                $table->unique(['global_departemen_id', 'event_key'], 'discord_custom_events_dep_key_unique');
                $table->foreign('global_departemen_id')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('discord.discord_custom_events');
    }
};
