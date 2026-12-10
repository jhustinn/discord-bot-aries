<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class GlobalSubscriptionPlan extends Model
{
    use HasUuids;

    public const FEATURE_CATALOG = [
        'custom_branding' => [
            'label_id' => 'Custom Logo & Nama Sistem',
            'label_en' => 'Custom Logo & System Name',
            'desc_id' => 'Upload logo sistem & ubah nama brand panel client.',
            'desc_en' => 'Upload custom system logo & panel brand name.',
        ],
        'custom_theme_color' => [
            'label_id' => 'Full White-Label (Favicon & Warna Tema)',
            'label_en' => 'Full White-Label (Favicon & Accent Color)',
            'desc_id' => 'Upload favicon tab browser & ubah warna aksen utama.',
            'desc_en' => 'Upload custom browser favicon & customize primary accent color.',
        ],
        'ocr_gemini' => [
            'label_id' => 'OCR Gemini Vision AI',
            'label_en' => 'Gemini Vision AI OCR',
            'desc_id' => 'Ekstraksi otomatis screenshot profil & skor menggunakan Gemini Vision.',
            'desc_en' => 'Automated profile & score screenshot parsing via Gemini Vision.',
        ],
        'discord_role_sync' => [
            'label_id' => 'Sinkronisasi Role Discord 2-Arah',
            'label_en' => 'Two-Way Discord Role Sync',
            'desc_id' => 'Sinkronisasi 1:1 antara role Discord server dan Web RBAC.',
            'desc_en' => '1:1 two-way sync between Discord server roles and Web RBAC.',
        ],
        'welcome_hooks' => [
            'label_id' => 'Welcome Bot & Event Hooks',
            'label_en' => 'Welcome Bot & Event Hooks',
            'desc_id' => 'Otomasi sambutan member baru & webhook event server Discord.',
            'desc_en' => 'Automated member greeting & Discord server event hooks.',
        ],
        'clan_operations' => [
            'label_id' => 'Modul Operasi Clan Lengkap',
            'label_en' => 'Full Clan Operations Suite',
            'desc_id' => 'Akses Master Kapal, Rekor Pertempuran, Tim, Clan War & Musim.',
            'desc_en' => 'Access Ships, Battle Records, Teams, Clan Wars & Seasons.',
        ],
        'channel_moderation' => [
            'label_id' => 'Moderasi Channel & Member Discord',
            'label_en' => 'Discord Channel & Member Moderation',
            'desc_id' => 'Kelola channel, chat langsung, timeout, kick & ban dari panel.',
            'desc_en' => 'Manage channels, live chat, timeout, kick & ban from the panel.',
        ],
        'priority_support' => [
            'label_id' => 'Dukungan Prioritas',
            'label_en' => 'Priority Support',
            'desc_id' => 'Prioritas penanganan kendala teknis & SLA respons cepat.',
            'desc_en' => 'Priority technical assistance & fast-response SLA.',
        ],
    ];

    protected $table = 'global.global_subscription_plans';
    protected $primaryKey = 'global_subscription_plans_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'global_subscription_plans_id',
        'code',
        'name',
        'description',
        'badge_text',
        'price_monthly_usd',
        'price_yearly_usd',
        'price_monthly_idr',
        'price_yearly_idr',
        'trial_days',
        'grace_days',
        'max_bots',
        'max_servers',
        'max_users',
        'max_clan_members',
        'max_custom_commands',
        'allowed_menus',
        'features',
        'lemonsqueezy_variant_monthly',
        'lemonsqueezy_variant_yearly',
        'is_active',
        'is_default',
        'sort_order',
    ];

    protected $casts = [
        'price_monthly_usd' => 'float',
        'price_yearly_usd' => 'float',
        'price_monthly_idr' => 'integer',
        'price_yearly_idr' => 'integer',
        'trial_days' => 'integer',
        'grace_days' => 'integer',
        'max_bots' => 'integer',
        'max_servers' => 'integer',
        'max_users' => 'integer',
        'max_clan_members' => 'integer',
        'max_custom_commands' => 'integer',
        'allowed_menus' => 'array',
        'features' => 'array',
        'is_active' => 'boolean',
        'is_default' => 'boolean',
        'sort_order' => 'integer',
    ];

    protected static function booted(): void
    {
        static::saved(fn () => Cache::forget('global_subscription_plans_active'));
        static::deleted(fn () => Cache::forget('global_subscription_plans_active'));
    }

    public function subscriptions()
    {
        return $this->hasMany(
            GlobalDepartemenSubscription::class,
            'global_subscription_plans_id',
            'global_subscription_plans_id'
        );
    }

    public function hasFeature(string $feature): bool
    {
        return in_array($feature, $this->features ?? [], true);
    }

    public function priceFor(string $billingCycle, string $currency = 'USD'): float
    {
        $isYearly = $billingCycle === 'yearly';
        if (strtoupper($currency) === 'IDR') {
            return (float) ($isYearly ? $this->price_yearly_idr : $this->price_monthly_idr);
        }

        return (float) ($isYearly ? $this->price_yearly_usd : $this->price_monthly_usd);
    }
}
