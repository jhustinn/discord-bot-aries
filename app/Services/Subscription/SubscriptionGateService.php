<?php

namespace App\Services\Subscription;

use App\Models\DiscordBotCommand;
use App\Models\BotSetting;
use App\Models\DiscordBotServer;
use App\Models\GlobalDepartemen;
use App\Models\GlobalDepartemenSubscription;
use App\Models\GlobalPaymentSetting;
use App\Models\GlobalSubscriptionInvoice;
use App\Models\GlobalSubscriptionPlan;
use App\Models\Notification;
use App\Models\User;
use App\Models\VerifiedPlayer;
use App\Services\DepartemenContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SubscriptionGateService
{
    /** @var array<string, GlobalDepartemenSubscription|null> */
    private array $memoSub = [];

    /** @var array<string, array<string, int>> */
    private array $memoUsage = [];

    public function flushMemo(?string $depId = null): void
    {
        if ($depId) {
            unset($this->memoSub[$depId], $this->memoUsage[$depId]);
            return;
        }
        $this->memoSub = [];
        $this->memoUsage = [];
    }

    public function isReady(): bool
    {
        static $ready = null;
        if ($ready === null) {
            $ready = Schema::hasTable('global.global_subscription_plans')
                && Schema::hasTable('global.global_departemen_subscriptions');
        }
        return $ready;
    }

    public function subscriptionFor(?string $depId = null): ?GlobalDepartemenSubscription
    {
        if (!$this->isReady()) {
            return null;
        }

        $depId = $depId ?: app(DepartemenContext::class)->currentId();
        if (!$depId) {
            return null;
        }

        if (array_key_exists($depId, $this->memoSub)) {
            return $this->memoSub[$depId];
        }

        $sub = GlobalDepartemenSubscription::with('plan')
            ->where('global_departemen_id', $depId)
            ->orderByDesc('created_at')
            ->first();

        if (!$sub) {
            $dep = GlobalDepartemen::find($depId);
            if ($dep) {
                $plan = $dep->is_default
                    ? (GlobalSubscriptionPlan::where('code', 'enterprise')->first()
                        ?? GlobalSubscriptionPlan::orderByDesc('sort_order')->first())
                    : (GlobalSubscriptionPlan::where('is_default', true)->first()
                        ?? GlobalSubscriptionPlan::orderBy('sort_order')->first());

                if ($plan) {
                    $now = now();
                    $trialDays = max(1, (int) ($plan->trial_days ?: 14));
                    $graceDays = max(1, (int) ($plan->grace_days ?: 5));

                    $sub = GlobalDepartemenSubscription::create([
                        'global_departemen_id' => $depId,
                        'global_subscription_plans_id' => $plan->global_subscription_plans_id,
                        'status' => $dep->is_default
                            ? GlobalDepartemenSubscription::STATUS_ACTIVE
                            : GlobalDepartemenSubscription::STATUS_TRIAL,
                        'billing_cycle' => $dep->is_default ? 'lifetime' : 'trial',
                        'starts_at' => $now,
                        'expires_at' => $dep->is_default ? null : $now->copy()->addDays($trialDays),
                        'grace_ends_at' => $dep->is_default ? null : $now->copy()->addDays($trialDays + $graceDays),
                        'notes' => $dep->is_default ? 'Auto-provisioned Lifetime Enterprise' : 'Auto-provisioned Trial',
                    ]);
                    $sub->setRelation('plan', $plan);
                }
            }
        }

        return $this->memoSub[$depId] = $sub;
    }

    /**
     * Live resource usage counts for a departemen.
     *
     * @return array{bots:int,servers:int,users:int,clan_members:int,custom_commands:int}
     */
    public function usageCounts(string $depId): array
    {
        if (isset($this->memoUsage[$depId])) {
            return $this->memoUsage[$depId];
        }

        $usage = [
            'bots' => BotSetting::withoutGlobalScope('departemen')
                ->where('global_departemen_id', $depId)
                ->count(),
            'servers' => DiscordBotServer::withoutGlobalScope('departemen')
                ->where('global_departemen_id', $depId)
                ->count(),
            'users' => User::where('global_departemen_id', $depId)->count(),
            'clan_members' => VerifiedPlayer::withoutGlobalScope('departemen')
                ->where('global_departemen_id', $depId)
                ->count(),
            'custom_commands' => DiscordBotCommand::withoutGlobalScope('departemen')
                ->where('global_departemen_id', $depId)
                ->where('is_builtin', false)
                ->count(),
        ];

        return $this->memoUsage[$depId] = $usage;
    }

    /**
     * Complete subscription summary payload shared with Inertia frontend.
     *
     * @return array<string, mixed>|null
     */
    public function summary(?string $depId = null, bool $includeUsage = false): ?array
    {
        $sub = $this->subscriptionFor($depId);
        if (!$sub || !$sub->plan) {
            return null;
        }

        $plan = $sub->plan;
        $resolved = $sub->resolvedStatus();
        $daysRemaining = $sub->daysRemaining();
        $graceDaysRemaining = $sub->graceDaysRemaining();
        $graceEndsAt = $sub->effectiveGraceEndsAt();

        $isLocked = in_array($resolved, [
            GlobalDepartemenSubscription::STATUS_EXPIRED,
            GlobalDepartemenSubscription::STATUS_SUSPENDED,
        ], true);

        $isExpiringSoon = !$isLocked
            && $resolved !== GlobalDepartemenSubscription::STATUS_GRACE
            && $daysRemaining !== null
            && $daysRemaining <= 7
            && $daysRemaining >= 0;

        $limits = [
            'max_bots' => $sub->effectiveLimit('max_bots'),
            'max_servers' => $sub->effectiveLimit('max_servers'),
            'max_users' => $sub->effectiveLimit('max_users'),
            'max_clan_members' => $sub->effectiveLimit('max_clan_members'),
            'max_custom_commands' => $sub->effectiveLimit('max_custom_commands'),
        ];

        $data = [
            'id' => $sub->global_departemen_subscriptions_id,
            'status' => $resolved,
            'raw_status' => $sub->status,
            'billing_cycle' => $sub->billing_cycle,
            'starts_at' => $sub->starts_at?->toIso8601String(),
            'expires_at' => $sub->expires_at?->toIso8601String(),
            'grace_ends_at' => $graceEndsAt?->toIso8601String(),
            'days_remaining' => $daysRemaining,
            'grace_days_remaining' => $graceDaysRemaining,
            'is_active' => in_array($resolved, [
                GlobalDepartemenSubscription::STATUS_ACTIVE,
                GlobalDepartemenSubscription::STATUS_TRIAL,
            ], true),
            'is_trial' => $resolved === GlobalDepartemenSubscription::STATUS_TRIAL,
            'is_grace_period' => $resolved === GlobalDepartemenSubscription::STATUS_GRACE,
            'is_expired' => $resolved === GlobalDepartemenSubscription::STATUS_EXPIRED,
            'is_suspended' => $resolved === GlobalDepartemenSubscription::STATUS_SUSPENDED,
            'is_locked' => $isLocked,
            'is_expiring_soon' => $isExpiringSoon,
            'is_lifetime' => $sub->billing_cycle === 'lifetime' || $sub->expires_at === null,
            'plan' => [
                'id' => $plan->global_subscription_plans_id,
                'code' => $plan->code,
                'name' => $plan->name,
                'badge_text' => $plan->badge_text,
                'grace_days' => (int) $plan->grace_days,
                'price_monthly_usd' => (float) $plan->price_monthly_usd,
                'price_yearly_usd' => (float) $plan->price_yearly_usd,
                'price_monthly_idr' => (int) $plan->price_monthly_idr,
                'price_yearly_idr' => (int) $plan->price_yearly_idr,
            ],
            'features' => array_values($plan->features ?? []),
            'allowed_menus' => array_values($plan->allowed_menus ?? User::DEPARTEMEN_MENUS),
            'limits' => $limits,
            'custom_overrides' => $sub->custom_overrides ?? [],
            'notes' => $sub->notes,
        ];

        if ($includeUsage) {
            $data['usage'] = $this->usageCounts($sub->global_departemen_id);
        }

        return $data;
    }

    public function hasFeature(string $feature, ?string $depId = null, ?User $user = null): bool
    {
        if ($user && $user->isSuperAdmin()) {
            return true;
        }

        $sub = $this->subscriptionFor($depId);
        if (!$sub || !$sub->plan) {
            return true;
        }

        return $sub->plan->hasFeature($feature);
    }

    public function isLocked(?string $depId = null, ?User $user = null): bool
    {
        if ($user && $user->isSuperAdmin()) {
            return false;
        }

        $sub = $this->subscriptionFor($depId);
        if (!$sub) {
            return false;
        }

        return in_array($sub->resolvedStatus(), [
            GlobalDepartemenSubscription::STATUS_EXPIRED,
            GlobalDepartemenSubscription::STATUS_SUSPENDED,
        ], true);
    }

    /**
     * Filter a non-superadmin user's allowed menus through the departemen's active subscription plan.
     *
     * @param  string[]  $rbacMenus
     * @return string[]
     */
    public function filterMenus(array $rbacMenus, ?string $depId = null): array
    {
        $sub = $this->subscriptionFor($depId);
        if (!$sub || !$sub->plan) {
            return $rbacMenus;
        }

        $planMenus = $sub->plan->allowed_menus;
        if (!is_array($planMenus) || count($planMenus) === 0) {
            return $rbacMenus;
        }

        // Always keep billing & settings accessible so client admins can renew/upgrade
        $alwaysAllowed = ['billing', 'settings'];
        if (array_intersect(['discord-members', 'channels', 'tickets'], $planMenus)) {
            $alwaysAllowed[] = 'discord-logs';
        }
        $allowedByPlan = array_unique(array_merge($planMenus, $alwaysAllowed));

        return array_values(array_intersect($rbacMenus, $allowedByPlan));
    }

    /**
     * Enforce numeric quota limits for a resource:
     * 'bots' | 'servers' | 'users' | 'clan_members' | 'custom_commands'
     *
     * @return array{allowed:bool,used:int,limit:int,message:?string}
     */
    public function checkQuota(string $resource, ?string $depId = null, ?User $user = null): array
    {
        if ($user && $user->isSuperAdmin()) {
            return ['allowed' => true, 'used' => 0, 'limit' => -1, 'message' => null];
        }

        $depId = $depId ?: app(DepartemenContext::class)->currentId();
        $sub = $this->subscriptionFor($depId);
        if (!$sub || !$depId) {
            return ['allowed' => true, 'used' => 0, 'limit' => -1, 'message' => null];
        }

        $limitMap = [
            'bots' => ['col' => 'max_bots', 'label' => 'Discord Bot'],
            'servers' => ['col' => 'max_servers', 'label' => 'Discord Server'],
            'users' => ['col' => 'max_users', 'label' => 'Admin Web User'],
            'clan_members' => ['col' => 'max_clan_members', 'label' => 'Clan Member'],
            'custom_commands' => ['col' => 'max_custom_commands', 'label' => 'Custom Slash Command'],
        ];

        if (!isset($limitMap[$resource])) {
            return ['allowed' => true, 'used' => 0, 'limit' => -1, 'message' => null];
        }

        $limit = $sub->effectiveLimit($limitMap[$resource]['col']);
        $usage = $this->usageCounts($depId);
        $used = $usage[$resource] ?? 0;

        if ($limit >= 0 && $used >= $limit) {
            $planName = $sub->plan?->name ?? 'Current Plan';
            $label = $limitMap[$resource]['label'];

            return [
                'allowed' => false,
                'used' => $used,
                'limit' => $limit,
                'message' => "Kuota {$label} untuk paket {$planName} sudah mencapai batas ({$used}/{$limit}). Silakan upgrade paket di menu Billing.",
            ];
        }

        return ['allowed' => true, 'used' => $used, 'limit' => $limit, 'message' => null];
    }

    /**
     * Activate, upgrade, or renew a departemen's subscription.
     */
    public function activateOrRenew(
        GlobalDepartemen $dep,
        GlobalSubscriptionPlan $plan,
        string $billingCycle = 'monthly',
        ?string $statusOverride = null,
        ?string $notes = null,
        ?string $externalSubId = null,
        ?array $customOverrides = null,
        ?\Illuminate\Support\Carbon $customExpiresAt = null
    ): GlobalDepartemenSubscription {
        $now = now();
        $existing = GlobalDepartemenSubscription::where('global_departemen_id', $dep->global_departemen_id)
            ->orderByDesc('created_at')
            ->first();

        $graceDays = max(0, (int) ($plan->grace_days ?: GlobalPaymentSetting::current()->default_grace_days ?: 5));

        if ($customExpiresAt !== null) {
            $expiresAt = $customExpiresAt;
        } elseif ($billingCycle === 'lifetime') {
            $expiresAt = null;
        } elseif ($billingCycle === 'trial') {
            $expiresAt = $now->copy()->addDays(max(1, (int) ($plan->trial_days ?: 14)));
        } else {
            // If renewing the same active plan before expiry, extend from current expires_at
            $base = $now;
            if (
                $existing
                && $existing->global_subscription_plans_id === $plan->global_subscription_plans_id
                && $existing->expires_at
                && $existing->expires_at->isFuture()
            ) {
                $base = $existing->expires_at->copy();
            }

            $expiresAt = $billingCycle === 'yearly'
                ? $base->copy()->addYear()
                : $base->copy()->addMonth();
        }

        $graceEndsAt = $expiresAt ? $expiresAt->copy()->addDays($graceDays) : null;
        $status = $statusOverride ?: ($billingCycle === 'trial'
            ? GlobalDepartemenSubscription::STATUS_TRIAL
            : GlobalDepartemenSubscription::STATUS_ACTIVE);

        $attributes = [
            'global_subscription_plans_id' => $plan->global_subscription_plans_id,
            'status' => $status,
            'billing_cycle' => $billingCycle,
            'starts_at' => $existing?->starts_at && $existing->global_subscription_plans_id === $plan->global_subscription_plans_id
                ? $existing->starts_at
                : $now,
            'expires_at' => $expiresAt,
            'grace_ends_at' => $graceEndsAt,
            'external_subscription_id' => $externalSubId ?? $existing?->external_subscription_id,
            'notes' => $notes ?? $existing?->notes,
        ];

        if ($customOverrides !== null) {
            $attributes['custom_overrides'] = $customOverrides;
        }

        if ($existing) {
            $existing->update($attributes);
            $sub = $existing->fresh(['plan']);
        } else {
            $sub = GlobalDepartemenSubscription::create(array_merge($attributes, [
                'global_departemen_id' => $dep->global_departemen_id,
            ]));
            $sub->load('plan');
        }

        $this->flushMemo($dep->global_departemen_id);

        return $sub;
    }

    /**
     * Idempotent transactional fulfillment when an invoice is paid (by webhook, sandbox, or Super Admin).
     */
    public function markInvoicePaid(GlobalSubscriptionInvoice $invoice, array $gatewayPayload = []): GlobalSubscriptionInvoice
    {
        return DB::transaction(function () use ($invoice, $gatewayPayload) {
            /** @var GlobalSubscriptionInvoice $locked */
            $locked = GlobalSubscriptionInvoice::where(
                'global_subscription_invoices_id',
                $invoice->global_subscription_invoices_id
            )->lockForUpdate()->firstOrFail();

            // Idempotency guard: already fulfilled
            if ($locked->status === GlobalSubscriptionInvoice::STATUS_PAID) {
                return $locked;
            }

            $dep = GlobalDepartemen::findOrFail($locked->global_departemen_id);
            $plan = GlobalSubscriptionPlan::findOrFail($locked->global_subscription_plans_id);

            $sub = $this->activateOrRenew(
                dep: $dep,
                plan: $plan,
                billingCycle: $locked->billing_cycle ?: 'monthly',
                statusOverride: GlobalDepartemenSubscription::STATUS_ACTIVE,
                notes: "Paid via {$locked->gateway} ({$locked->invoice_number})",
                externalSubId: $locked->external_id,
            );

            $locked->update([
                'status' => GlobalSubscriptionInvoice::STATUS_PAID,
                'paid_at' => now(),
                'global_departemen_subscriptions_id' => $sub->global_departemen_subscriptions_id,
                'gateway_payload' => array_merge($locked->gateway_payload ?? [], $gatewayPayload),
            ]);

            Notification::withoutGlobalScope('departemen')->create([
                'global_departemen_id' => $dep->global_departemen_id,
                'type' => 'billing_paid',
                'title' => "Pembayaran {$locked->invoice_number} Berhasil!",
                'message' => "Paket {$plan->name} ({$locked->billing_cycle}) telah aktif otomatis untuk {$dep->name}.",
                'link' => '/billing',
                'icon' => '💳',
                'is_read' => false,
                'meta' => [
                    'invoice_id' => $locked->global_subscription_invoices_id,
                    'invoice_number' => $locked->invoice_number,
                    'plan_code' => $plan->code,
                ],
            ]);

            $this->flushMemo($dep->global_departemen_id);

            return $locked->fresh(['plan', 'subscription']);
        });
    }
}
