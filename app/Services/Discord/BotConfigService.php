<?php

namespace App\Services\Discord;

use App\Models\BotSetting;
use App\Services\DepartemenContext;
use Illuminate\Support\Facades\Cache;

class BotConfigService
{
    private const CACHE_KEY = 'bot_settings_record';

    private const SNOWFLAKE_FIELDS = [
        'guild_id',
        'welcome_channel_id',
        'ticket_category_id',
        'closed_category_id',
        'verified_role_id',
    ];

    public static function isValidSnowflake(mixed $value): bool
    {
        if (!is_scalar($value)) {
            return false;
        }
        $clean = trim((string) $value);
        return $clean !== '' && preg_match('/^\d{15,22}$/', $clean) === 1;
    }

    public static function isPlaceholderSecret(mixed $value): bool
    {
        if (!is_scalar($value)) {
            return true;
        }
        $clean = strtolower(trim((string) $value));
        if ($clean === '') {
            return true;
        }
        foreach (['your_', '_here', 'changeme', 'replace_me', 'placeholder'] as $needle) {
            if (str_contains($clean, $needle)) {
                return true;
            }
        }
        return false;
    }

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

        if (in_array($key, self::SNOWFLAKE_FIELDS, true)) {
            $dbVal = $record?->{$key};
            if (self::isValidSnowflake($dbVal)) {
                return trim((string) $dbVal);
            }
            if ($allowEnvFallback) {
                $envVal = config("services.discord.{$key}");
                if (self::isValidSnowflake($envVal)) {
                    return trim((string) $envVal);
                }
            }
            return $default;
        }

        if ($key === 'discord_token') {
            if (!self::isPlaceholderSecret($record?->discord_token)) {
                return trim((string) $record->discord_token);
            }
            $envToken = $allowEnvFallback ? config('services.discord.token') : null;
            return !self::isPlaceholderSecret($envToken) ? trim((string) $envToken) : $default;
        }

        if ($key === 'gemini_api_key') {
            if (!self::isPlaceholderSecret($record?->gemini_api_key)) {
                return trim((string) $record->gemini_api_key);
            }
            $envGemini = $allowEnvFallback ? config('services.ocr.gemini_api_key') : null;
            return !self::isPlaceholderSecret($envGemini) ? trim((string) $envGemini) : $default;
        }

        $val = match ($key) {
            'ocr_api_key' => $record?->ocr_api_key ?: config('services.ocr.ocr_space_key', 'helloworld'),
            'auto_reconnect' => $record ? (bool) $record->auto_reconnect : true,
            default => $default,
        };

        return ($val !== null && $val !== '') ? $val : $default;
    }

    public function save(array $data): BotSetting
    {
        $record = BotSetting::first() ?? new BotSetting();

        // Only update secrets if non-empty real value provided
        if (!empty($data['discord_token']) && !self::isPlaceholderSecret($data['discord_token'])) {
            $record->discord_token = trim((string) $data['discord_token']);
        }
        if (!empty($data['gemini_api_key']) && !self::isPlaceholderSecret($data['gemini_api_key'])) {
            $record->gemini_api_key = trim((string) $data['gemini_api_key']);
        }

        foreach (self::SNOWFLAKE_FIELDS as $field) {
            if (array_key_exists($field, $data)) {
                $val = trim((string) ($data[$field] ?? ''));
                $record->{$field} = self::isValidSnowflake($val) ? $val : null;
            }
        }

        foreach ([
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
