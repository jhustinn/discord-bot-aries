<?php

namespace App\Services\Discord;

use App\Models\BotSetting;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class BotConfigService
{
    private const CACHE_KEY = 'bot_settings_record';

    public function current(): ?BotSetting
    {
        try {
            if (!Schema::hasTable('bot_settings')) {
                return null;
            }
            return BotSetting::first();
        } catch (\Throwable) {
            return null;
        }
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $record = $this->current();

        $val = match ($key) {
            'discord_token' => $record?->discord_token ?: config('services.discord.token'),
            'guild_id' => $record?->guild_id ?: config('services.discord.guild_id'),
            'welcome_channel_id' => $record?->welcome_channel_id ?: config('services.discord.welcome_channel_id'),
            'ticket_category_id' => $record?->ticket_category_id ?: config('services.discord.ticket_category_id'),
            'closed_category_id' => $record?->closed_category_id ?: config('services.discord.closed_category_id'),
            'verified_role_id' => $record?->verified_role_id ?: config('services.discord.verified_role_id'),
            'gemini_api_key' => $record?->gemini_api_key ?: config('services.ocr.gemini_api_key'),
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
