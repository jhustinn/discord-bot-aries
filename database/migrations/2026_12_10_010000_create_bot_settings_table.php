<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bot_settings', function (Blueprint $table) {
            $table->id();
            $table->text('discord_token')->nullable();
            $table->string('guild_id', 64)->nullable();
            $table->string('welcome_channel_id', 64)->nullable();
            $table->string('ticket_category_id', 64)->nullable();
            $table->string('closed_category_id', 64)->nullable();
            $table->string('verified_role_id', 64)->nullable();
            $table->text('gemini_api_key')->nullable();
            $table->string('ocr_api_key', 128)->nullable();
            $table->boolean('auto_reconnect')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bot_settings');
    }
};
