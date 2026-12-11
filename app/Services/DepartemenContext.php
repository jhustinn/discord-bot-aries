<?php

namespace App\Services;

use App\Models\BotSetting;
use App\Models\DiscordBotServer;
use App\Models\DiscordGuild;
use App\Models\GlobalDepartemen;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;

class DepartemenContext
{
    private ?string $overrideId = null;
    private ?GlobalDepartemen $cachedCurrent = null;
    private ?GlobalDepartemen $cachedDefault = null;
    private bool $hasLoadedDefault = false;
    private bool $resolving = false;

    public function currentId(): ?string
    {
        if ($this->resolving) {
            return $this->overrideId;
        }

        // Strict RBAC tenant lock: non-superadmin authenticated users are ALWAYS locked to their own departemen
        try {
            if (Auth::hasUser()) {
                $user = Auth::user();
                if ($user && method_exists($user, 'isSuperAdmin') && !$user->isSuperAdmin()) {
                    return $user->global_departemen_id ?: null;
                }
            }
        } catch (\Throwable) {
            // Ignore when auth guard is not ready
        }

        if ($this->overrideId !== null) {
            return $this->overrideId;
        }

        try {
            if (app()->bound('session') && session()->isStarted()) {
                $sessionId = session('active_departemen_id');
                if (is_string($sessionId) && $sessionId !== '') {
                    return $sessionId;
                }
            }
        } catch (\Throwable) {
            // Session not available in CLI/queue context
        }

        try {
            if (Auth::hasUser()) {
                $userDepId = Auth::user()?->global_departemen_id;
                if (is_string($userDepId) && $userDepId !== '') {
                    return $userDepId;
                }
            }
        } catch (\Throwable) {
            // Ignore when auth guard is not ready
        }

        return $this->defaultDepartemen()?->global_departemen_id;
    }

    public function current(): ?GlobalDepartemen
    {
        $id = $this->currentId();
        if (!$id) {
            return null;
        }

        if ($this->cachedCurrent && $this->cachedCurrent->global_departemen_id === $id) {
            return $this->cachedCurrent;
        }

        try {
            $this->resolving = true;
            $found = GlobalDepartemen::find($id) ?? $this->defaultDepartemen();
            $this->cachedCurrent = $found;
            return $found;
        } catch (\Throwable) {
            return null;
        } finally {
            $this->resolving = false;
        }
    }

    public function defaultDepartemen(): ?GlobalDepartemen
    {
        if ($this->hasLoadedDefault) {
            return $this->cachedDefault;
        }

        try {
            $this->resolving = true;
            $this->cachedDefault = GlobalDepartemen::where('is_default', true)->first()
                ?? GlobalDepartemen::orderBy('created_at')->first();
            $this->hasLoadedDefault = true;
            return $this->cachedDefault;
        } catch (\Throwable) {
            return null;
        } finally {
            $this->resolving = false;
        }
    }

    public function setCurrent(?string $departemenId): void
    {
        $this->overrideId = $departemenId;
        $this->cachedCurrent = null;
    }

    public function switchInSession(string $departemenId): ?GlobalDepartemen
    {
        $dep = GlobalDepartemen::find($departemenId);
        if (!$dep) {
            return null;
        }

        session(['active_departemen_id' => $dep->global_departemen_id]);
        $this->overrideId = $dep->global_departemen_id;
        $this->cachedCurrent = $dep;

        // Clear Discord API caches so switching client immediately uses that client's bot/guild
        Cache::forget('discord_bot_user');
        Cache::forget('discord_default_guild_id');
        Cache::forget('discord_bot_guilds');

        return $dep;
    }

    public function resolveByGuildId(?string $guildId): ?GlobalDepartemen
    {
        if ($guildId) {
            try {
                $botServer = DiscordBotServer::withoutGlobalScope('departemen')
                    ->where('discord_guilds_id', $guildId)
                    ->where('is_active', true)
                    ->first();
                if ($botServer && $botServer->global_departemen_id) {
                    $dep = GlobalDepartemen::find($botServer->global_departemen_id);
                    if ($dep) {
                        return $dep;
                    }
                }

                $guild = DiscordGuild::withoutGlobalScope('departemen')->find($guildId);
                if ($guild && $guild->global_departemen_id) {
                    $dep = GlobalDepartemen::find($guild->global_departemen_id);
                    if ($dep) {
                        return $dep;
                    }
                }

                $setting = BotSetting::withoutGlobalScope('departemen')
                    ->where('guild_id', $guildId)
                    ->first();
                if ($setting && $setting->global_departemen_id) {
                    $dep = GlobalDepartemen::find($setting->global_departemen_id);
                    if ($dep) {
                        return $dep;
                    }
                }
            } catch (\Throwable) {
                // Fallback to default
            }
        }

        return $this->defaultDepartemen();
    }

    public function setCurrentByGuild(?string $guildId): ?GlobalDepartemen
    {
        $dep = $this->resolveByGuildId($guildId);
        $this->setCurrent($dep?->global_departemen_id);
        return $dep;
    }

    public function reset(): void
    {
        $this->overrideId = null;
        $this->cachedCurrent = null;
        $this->cachedDefault = null;
        $this->hasLoadedDefault = false;
        \App\Services\Discord\BotConfigService::flushMemo();
    }
}
