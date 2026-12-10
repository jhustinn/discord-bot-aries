<?php

namespace App\Console\Commands;

use App\Models\GlobalDepartemenSubscription;
use App\Models\Notification;
use Illuminate\Console\Command;

class CheckSubscriptionExpiry extends Command
{
    protected $signature = 'subscriptions:check-expiry';

    protected $description = 'Transition expired client subscriptions to grace period / expired and send renewal reminders.';

    public function handle(): int
    {
        $subs = GlobalDepartemenSubscription::with(['departemen', 'plan'])
            ->whereNotNull('expires_at')
            ->where('billing_cycle', '!=', 'lifetime')
            ->whereNotIn('status', [GlobalDepartemenSubscription::STATUS_SUSPENDED])
            ->get();

        $transitionedGrace = 0;
        $transitionedExpired = 0;
        $remindersSent = 0;

        foreach ($subs as $sub) {
            $dep = $sub->departemen;
            $plan = $sub->plan;
            if (!$dep || !$plan) {
                continue;
            }

            $resolved = $sub->resolvedStatus();
            $daysLeft = $sub->daysRemaining();

            if ($resolved === GlobalDepartemenSubscription::STATUS_GRACE && $sub->status !== GlobalDepartemenSubscription::STATUS_GRACE) {
                $sub->update([
                    'status' => GlobalDepartemenSubscription::STATUS_GRACE,
                    'grace_ends_at' => $sub->effectiveGraceEndsAt(),
                ]);
                $transitionedGrace++;

                $graceLeft = $sub->graceDaysRemaining() ?? 0;
                Notification::withoutGlobalScope('departemen')->create([
                    'global_departemen_id' => $dep->global_departemen_id,
                    'type' => 'subscription_grace',
                    'title' => 'Masa Tenggang Langganan (Grace Period)',
                    'message' => "Paket {$plan->name} telah melewati jatuh tempo. Anda memiliki {$graceLeft} hari masa tenggang sebelum panel terkunci. Segera perpanjang di menu Billing.",
                    'link' => '/billing',
                    'icon' => '⚠️',
                    'is_read' => false,
                ]);
                continue;
            }

            if ($resolved === GlobalDepartemenSubscription::STATUS_EXPIRED && $sub->status !== GlobalDepartemenSubscription::STATUS_EXPIRED) {
                $sub->update(['status' => GlobalDepartemenSubscription::STATUS_EXPIRED]);
                $transitionedExpired++;

                Notification::withoutGlobalScope('departemen')->create([
                    'global_departemen_id' => $dep->global_departemen_id,
                    'type' => 'subscription_expired',
                    'title' => 'Langganan Telah Berakhir',
                    'message' => "Masa tenggang paket {$plan->name} telah habis. Perpanjang sekarang di menu Billing untuk membuka kembali akses panel.",
                    'link' => '/billing',
                    'icon' => '🔒',
                    'is_read' => false,
                ]);
                continue;
            }

            // Send H-7 and H-3 renewal reminders (idempotent per day)
            if ($daysLeft !== null && in_array($daysLeft, [7, 3, 1], true)) {
                $alreadySentToday = Notification::withoutGlobalScope('departemen')
                    ->where('global_departemen_id', $dep->global_departemen_id)
                    ->where('type', 'subscription_reminder')
                    ->whereDate('created_at', today())
                    ->exists();

                if (!$alreadySentToday) {
                    Notification::withoutGlobalScope('departemen')->create([
                        'global_departemen_id' => $dep->global_departemen_id,
                        'type' => 'subscription_reminder',
                        'title' => "Langganan Berakhir dalam {$daysLeft} Hari",
                        'message' => "Paket {$plan->name} untuk {$dep->name} akan berakhir pada {$sub->expires_at->format('d M Y')}. Perpanjang sekarang agar layanan tetap lancar.",
                        'link' => '/billing',
                        'icon' => '🔔',
                        'is_read' => false,
                    ]);
                    $remindersSent++;
                }
            }
        }

        $this->info("Checked {$subs->count()} subscriptions: {$transitionedGrace} -> grace_period, {$transitionedExpired} -> expired, {$remindersSent} reminders sent.");

        return self::SUCCESS;
    }
}
