<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class GlobalDepartemen extends Model
{
    use HasUuids;

    protected static function booted(): void
    {
        static::saved(fn () => Cache::forget('inertia_departemen_list'));
        static::deleted(fn () => Cache::forget('inertia_departemen_list'));
    }

    protected $table = 'global.global_departemen';
    protected $primaryKey = 'global_departemen_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'global_departemen_id',
        'code',
        'name',
        'brand_name',
        'slug',
        'clan_tag',
        'logo_url',
        'favicon_url',
        'primary_color',
        'description',
        'is_active',
        'is_default',
        'settings',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_default' => 'boolean',
        'settings' => 'array',
    ];

    public function displayBrandName(): string
    {
        return trim((string) ($this->brand_name ?: ($this->code . ' Command')));
    }

    public function effectivePrimaryColor(): string
    {
        $c = trim((string) ($this->primary_color ?: '#435ebe'));
        return preg_match('/^#[0-9a-fA-F]{6}$/', $c) ? $c : '#435ebe';
    }

    public function activeSubscription()
    {
        return $this->hasOne(GlobalDepartemenSubscription::class, 'global_departemen_id', 'global_departemen_id')
            ->latest('created_at');
    }

    public function subscriptions()
    {
        return $this->hasMany(GlobalDepartemenSubscription::class, 'global_departemen_id', 'global_departemen_id')
            ->latest('created_at');
    }

    public function invoices()
    {
        return $this->hasMany(GlobalSubscriptionInvoice::class, 'global_departemen_id', 'global_departemen_id')
            ->latest('created_at');
    }

    public function users()
    {
        return $this->hasMany(User::class, 'global_departemen_id', 'global_departemen_id');
    }

    public function botCommands()
    {
        return $this->hasMany(DiscordBotCommand::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function botServers()
    {
        return $this->hasMany(DiscordBotServer::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function botSettings()
    {
        return $this->hasOne(BotSetting::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen')
            ->orderByDesc('is_primary')
            ->orderBy('discord_bot_settings_id');
    }

    public function bots()
    {
        return $this->hasMany(BotSetting::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen')
            ->orderByDesc('is_primary')
            ->orderBy('discord_bot_settings_id');
    }

    public function guilds()
    {
        return $this->hasMany(DiscordGuild::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function ships()
    {
        return $this->hasMany(Ship::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function roles()
    {
        return $this->hasMany(RbacRole::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function seasons()
    {
        return $this->hasMany(ClanSeason::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function teams()
    {
        return $this->hasMany(ClanTeam::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function players()
    {
        return $this->hasMany(VerifiedPlayer::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }

    public function tickets()
    {
        return $this->hasMany(VerificationTicket::class, 'global_departemen_id', 'global_departemen_id')
            ->withoutGlobalScope('departemen');
    }
}
