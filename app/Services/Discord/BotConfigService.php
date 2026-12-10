<?php

namespace App\Services\Discord;

use App\Models\BotSetting;
use App\Services\DepartemenContext;
use Illuminate\Support\Facades\Cache;

class BotConfigService
{
    private const CACHE_KEY = 'bot_settings_record';

    public function current(): ?BotSetting
    {
        try {
            return BotSetting::first();
        } catch (\Throwable) {
            return null;
        }
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $record = $this->current();
        $dep = app(DepartemenContext::class)->current();
        $allowEnvFallback = !$dep || (bool) $dep->is_default;

        $val = match ($key) {
            'discord_token' => $record?->discord_token ?: ($allowEnvFallback ? config('services.discord.token') : null),
            'guild_id' => $record?->guild_id ?: ($allowEnvFallback ? config('services.discord.guild_id') : null),
            'welcome_channel_id' => $record?->welcome_channel_id ?: ($allowEnvFallback ? config('services.discord.welcome_channel_id') : null),
            'ticket_category_id' => $record?->ticket_category_id ?: ($allowEnvFallback ? config('services.discord.ticket_category_id') : null),
            'closed_category_id' => $record?->closed_category_id ?: ($allowEnvFallback ? config('services.discord.closed_category_id') : null),
            'verified_role_id' => $record?->verified_role_id ?: ($allowEnvFallback ? config('services.discord.verified_role_id') : null),
            'gemini_api_key' => $record?->gemini_api_key ?: ($allowEnvFallback ? config('services.ocr.gemini_api_key') : null),
            'ocr_api_key' => $record?->ocr_api_key ?: config('services.ocr.ocr_space_key', 'helloworld'),
            'auto_reconnect' => $record ? (bool) $record->auto_reconnect : true,
            default => $default,
        };

        return ($val !== null && $val !== '') ? $val : $default;
    }

    public function save(array $data): BotSetting
    {
        $record = BotSetting::first() ?? new BotSetting();

        // Only update secrets if non-empty new value provided
        if (!empty($data['discord_token'])) {
            $record->discord_token = trim((string) $data['discord_token']);
        }
        if (!empty($data['gemini_api_key'])) {
            $record->gemini_api_key = trim((string) $data['gemini_api_key']);
        }

        foreach ([
            'guild_id',
            'welcome_channel_id',
            'ticket_category_id',
            'closed_category_id',
            'verified_role_id',
            'ocr_api_key',
            'bot_name',
            'bot_description',
            'bot_avatar_url',
            'bot_banner_url',
            'bot_status',
            'bot_activity_type',
            'bot_activity_text',
        ] as $field) {
            if (array_key_exists($field, $data)) {
                $val = trim((string) ($data[$field] ?? ''));
                $record->{$field} = $val !== '' ? $val : null;
            }
        }

        if (array_key_exists('auto_reconnect', $data)) {
            $record->auto_reconnect = (bool) $data['auto_reconnect'];
        }

        $record->save();

        // Clear cached Discord bot user & guild lookups when settings change
        Cache::forget('discord_bot_user');
        Cache::forget('discord_default_guild_id');
        Cache::forget('discord_bot_guilds');
        Cache::forget(self::CACHE_KEY);

        return $record;
    }

    public function maskedForUi(): array
    {
        $token = (string) ($this->get('discord_token') ?? '');
        $gemini = (string) ($this->get('gemini_api_key') ?? '');

        return [
            'has_discord_token' => $token !== '',
            'discord_token_preview' => $this->maskSecret($token),
            'guild_id' => (string) ($this->get('guild_id') ?? ''),
            'welcome_channel_id' => (string) ($this->get('welcome_channel_id') ?? ''),
            'ticket_category_id' => (string) ($this->get('ticket_category_id') ?? ''),
            'closed_category_id' => (string) ($this->get('closed_category_id') ?? ''),
            'verified_role_id' => (string) ($this->get('verified_role_id') ?? ''),
            'has_gemini_api_key' => $gemini !== '',
            'gemini_api_key_preview' => $this->maskSecret($gemini),
            'ocr_api_key' => (string) ($this->get('ocr_api_key') ?? 'helloworld'),
            'auto_reconnect' => (bool) $this->get('auto_reconnect', true),
        ];
    }

    private function maskSecret(string $secret): string
    {
        if ($secret === '') {
            return '';
        }
        $len = strlen($secret);
        if ($len <= 10) {
            return str_repeat('•', $len);
        }
        return substr($secret, 0, 6) . '••••••••••' . substr($secret, -4);
    }
}
