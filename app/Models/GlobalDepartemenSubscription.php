<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class GlobalDepartemenSubscription extends Model
{
    use HasUuids;

    public const STATUS_TRIAL = 'trial';
    public const STATUS_ACTIVE = 'active';
    public const STATUS_GRACE = 'grace_period';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_SUSPENDED = 'suspended';

    protected $table = 'global.global_departemen_subscriptions';
    protected $primaryKey = 'global_departemen_subscriptions_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'global_departemen_subscriptions_id',
        'global_departemen_id',
        'global_subscription_plans_id',
        'status',
        'billing_cycle',
        'starts_at',
        'expires_at',
        'grace_ends_at',
        'auto_renew',
        'external_subscription_id',
        'custom_overrides',
        'notes',
    ];

    protected $casts = [
        'starts_at' => 'datetime',
        'expires_at' => 'datetime',
        'grace_ends_at' => 'datetime',
        'auto_renew' => 'boolean',
        'custom_overrides' => 'array',
    ];

    protected static function booted(): void
    {
        static::saved(function (self $sub) {
            Cache::forget("sub_state_{$sub->global_departemen_id}");
            Cache::forget('inertia_departemen_list');
        });
        static::deleted(function (self $sub) {
            Cache::forget("sub_state_{$sub->global_departemen_id}");
            Cache::forget('inertia_departemen_list');
        });
    }

    public function departemen()
    {
        return $this->belongsTo(GlobalDepartemen::class, 'global_departemen_id', 'global_departemen_id');
    }

    public function plan()
    {
        return $this->belongsTo(
            GlobalSubscriptionPlan::class,
            'global_subscription_plans_id',
            'global_subscription_plans_id'
        );
    }

    public function invoices()
    {
        return $this->hasMany(
            GlobalSubscriptionInvoice::class,
            'global_departemen_subscriptions_id',
            'global_departemen_subscriptions_id'
        );
    }

    /**
     * Evaluate effective live status factoring in expires_at & grace_ends_at.
     */
    public function resolvedStatus(): string
    {
        if ($this->status === self::STATUS_SUSPENDED) {
            return self::STATUS_SUSPENDED;
        }

        if ($this->billing_cycle === 'lifetime' || $this->expires_at === null) {
            return self::STATUS_ACTIVE;
        }

        $now = now();
        if ($now->lte($this->expires_at)) {
            return $this->status === self::STATUS_TRIAL ? self::STATUS_TRIAL : self::STATUS_ACTIVE;
        }

        $graceDays = (int) ($this->plan?->grace_days ?? 5);
        $graceEnds = $this->grace_ends_at ?? $this->expires_at->copy()->addDays(max(0, $graceDays));

        if ($now->lte($graceEnds)) {
            return self::STATUS_GRACE;
        }

        return self::STATUS_EXPIRED;
    }

    public function effectiveGraceEndsAt(): ?\Illuminate\Support\Carbon
    {
        if ($this->billing_cycle === 'lifetime' || $this->expires_at === null) {
            return null;
        }

        if ($this->grace_ends_at) {
            return $this->grace_ends_at;
        }

        $graceDays = (int) ($this->plan?->grace_days ?? 5);
        return $this->expires_at->copy()->addDays(max(0, $graceDays));
    }

    public function daysRemaining(): ?int
    {
        if ($this->billing_cycle === 'lifetime' || $this->expires_at === null) {
            return null;
        }

        return (int) now()->startOfDay()->diffInDays($this->expires_at->copy()->startOfDay(), false);
    }

    public function graceDaysRemaining(): ?int
    {
        $graceEnds = $this->effectiveGraceEndsAt();
        if (!$graceEnds) {
            return null;
        }

        return max(0, (int) now()->startOfDay()->diffInDays($graceEnds->copy()->startOfDay(), false));
    }

    public function effectiveLimit(string $key): int
    {
        $overrides = $this->custom_overrides ?? [];
        if (array_key_exists($key, $overrides) && $overrides[$key] !== null && $overrides[$key] !== '') {
            return (int) $overrides[$key];
        }

        return (int) ($this->plan?->{$key} ?? -1);
    }
}
