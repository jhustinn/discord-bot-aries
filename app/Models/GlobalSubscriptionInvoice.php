<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class GlobalSubscriptionInvoice extends Model
{
    use HasUuids;

    public const STATUS_PENDING = 'pending';
    public const STATUS_PAID = 'paid';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_FAILED = 'failed';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_REFUNDED = 'refunded';

    protected $table = 'global.global_subscription_invoices';
    protected $primaryKey = 'global_subscription_invoices_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'global_subscription_invoices_id',
        'invoice_number',
        'global_departemen_id',
        'global_subscription_plans_id',
        'global_departemen_subscriptions_id',
        'billing_cycle',
        'gateway',
        'currency',
        'amount',
        'status',
        'external_id',
        'checkout_url',
        'snap_token',
        'paid_at',
        'expires_at',
        'plan_snapshot',
        'gateway_payload',
        'created_by_user_id',
    ];

    protected $casts = [
        'amount' => 'float',
        'paid_at' => 'datetime',
        'expires_at' => 'datetime',
        'plan_snapshot' => 'array',
        'gateway_payload' => 'array',
    ];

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

    public function subscription()
    {
        return $this->belongsTo(
            GlobalDepartemenSubscription::class,
            'global_departemen_subscriptions_id',
            'global_departemen_subscriptions_id'
        );
    }

    public static function generateNumber(): string
    {
        $prefix = 'INV-' . now()->format('Ym') . '-';
        $count = self::where('invoice_number', 'like', $prefix . '%')->count();

        do {
            $count++;
            $candidate = $prefix . str_pad((string) $count, 4, '0', STR_PAD_LEFT);
        } while (self::where('invoice_number', $candidate)->exists());

        return $candidate;
    }
}
