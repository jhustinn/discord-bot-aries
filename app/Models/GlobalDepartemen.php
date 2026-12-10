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
        'slug',
        'clan_tag',
        'logo_url',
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
