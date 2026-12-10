<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;

class GlobalPaymentSetting extends Model
{
    protected $table = 'global.global_payment_settings';
    protected $primaryKey = 'global_payment_settings_id';

    protected $fillable = [
        'default_gateway',
        'lemonsqueezy_enabled',
        'lemonsqueezy_test_mode',
        'lemonsqueezy_store_id',
        'lemonsqueezy_api_key_encrypted',
        'lemonsqueezy_webhook_secret_encrypted',
        'midtrans_enabled',
        'midtrans_is_production',
        'midtrans_merchant_id',
        'midtrans_client_key',
        'midtrans_server_key_encrypted',
        'sandbox_enabled',
        'manual_enabled',
        'manual_instructions',
        'default_grace_days',
    ];

    protected $casts = [
        'lemonsqueezy_enabled' => 'boolean',
        'lemonsqueezy_test_mode' => 'boolean',
        'midtrans_enabled' => 'boolean',
        'midtrans_is_production' => 'boolean',
        'sandbox_enabled' => 'boolean',
        'manual_enabled' => 'boolean',
        'default_grace_days' => 'integer',
    ];

    protected static function booted(): void
    {
        static::saved(fn () => Cache::forget('global_payment_settings_singleton'));
    }

    public static function current(): self
    {
        return self::first() ?? self::create([
            'default_gateway' => 'sandbox',
            'sandbox_enabled' => true,
            'manual_enabled' => true,
            'default_grace_days' => 5,
        ]);
    }

    public function getLemonSqueezyApiKey(): ?string
    {
        return $this->decryptValue($this->lemonsqueezy_api_key_encrypted);
    }

    public function setLemonSqueezyApiKey(?string $plain): void
    {
        $this->lemonsqueezy_api_key_encrypted = $plain ? Crypt::encryptString($plain) : null;
    }

    public function getLemonSqueezyWebhookSecret(): ?string
    {
        return $this->decryptValue($this->lemonsqueezy_webhook_secret_encrypted);
    }

    public function setLemonSqueezyWebhookSecret(?string $plain): void
    {
        $this->lemonsqueezy_webhook_secret_encrypted = $plain ? Crypt::encryptString($plain) : null;
    }

    public function getMidtransServerKey(): ?string
    {
        return $this->decryptValue($this->midtrans_server_key_encrypted);
    }

    public function setMidtransServerKey(?string $plain): void
    {
        $this->midtrans_server_key_encrypted = $plain ? Crypt::encryptString($plain) : null;
    }

    public function maskSecret(?string $plain): ?string
    {
        if (!$plain) {
            return null;
        }
        $len = strlen($plain);
        if ($len <= 8) {
            return str_repeat('•', $len);
        }

        return substr($plain, 0, 4) . '••••••••' . substr($plain, -4);
    }

    private function decryptValue(?string $encrypted): ?string
    {
        if (!$encrypted) {
            return null;
        }
        try {
            return Crypt::decryptString($encrypted);
        } catch (\Throwable) {
            return null;
        }
    }
}
