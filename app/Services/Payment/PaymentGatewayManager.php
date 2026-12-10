<?php

namespace App\Services\Payment;

use App\Models\GlobalDepartemen;
use App\Models\GlobalPaymentSetting;
use App\Models\GlobalSubscriptionInvoice;
use App\Models\GlobalSubscriptionPlan;
use App\Models\User;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class PaymentGatewayManager
{
    public function __construct(
        private readonly SubscriptionGateService $subscriptionGate
    ) {}

    /**
     * List payment gateways for Billing checkout UI.
     *
     * @return array<int, array<string, mixed>>
     */
    public function availableGateways(): array
    {
        $cfg = GlobalPaymentSetting::current();
        $list = [];

        if ($cfg->lemonsqueezy_enabled) {
            $configured = !empty($cfg->lemonsqueezy_store_id) && !empty($cfg->getLemonSqueezyApiKey());
            $list[] = [
                'code' => 'lemonsqueezy',
                'name' => 'Lemon Squeezy (Global)',
                'currency' => 'USD',
                'badge' => $cfg->lemonsqueezy_test_mode ? 'Global • Test Mode' : 'Global MoR',
                'methods' => 'Visa, Mastercard, PayPal, Apple Pay, Google Pay',
                'configured' => $configured,
                'is_test_mode' => (bool) $cfg->lemonsqueezy_test_mode,
            ];
        }

        if ($cfg->midtrans_enabled) {
            $configured = !empty($cfg->getMidtransServerKey()) && !empty($cfg->midtrans_client_key);
            $list[] = [
                'code' => 'midtrans',
                'name' => 'Midtrans Snap (Indonesia)',
                'currency' => 'IDR',
                'badge' => $cfg->midtrans_is_production ? 'IDR • Live' : 'IDR • Sandbox',
                'methods' => 'QRIS, Virtual Account (BCA/BNI/BRI/Mandiri), GoPay, OVO, DANA',
                'configured' => $configured,
                'is_test_mode' => !$cfg->midtrans_is_production,
            ];
        }

        if ($cfg->sandbox_enabled) {
            $list[] = [
                'code' => 'sandbox',
                'name' => 'Built-in Sandbox Simulator',
                'currency' => 'USD',
                'badge' => 'Instant Test',
                'methods' => 'Simulasi 1-Klik Checkout & Webhook Otomatis',
                'configured' => true,
                'is_test_mode' => true,
            ];
        }

        if ($cfg->manual_enabled) {
            $list[] = [
                'code' => 'manual',
                'name' => 'Manual Transfer / Invoice',
                'currency' => 'IDR',
                'badge' => 'Manual Approval',
                'methods' => 'Transfer Bank / PayPal / Wise (aktivasi oleh Super Admin)',
                'configured' => true,
                'is_test_mode' => false,
                'instructions' => $cfg->manual_instructions,
            ];
        }

        return $list;
    }

    /**
     * Create an invoice and initialize checkout with the chosen gateway driver.
     */
    public function createCheckout(
        GlobalDepartemen $dep,
        GlobalSubscriptionPlan $plan,
        string $billingCycle,
        string $gateway,
        ?User $actor = null
    ): GlobalSubscriptionInvoice {
        $cfg = GlobalPaymentSetting::current();
        $billingCycle = in_array($billingCycle, ['monthly', 'yearly'], true) ? $billingCycle : 'monthly';
        $currency = $gateway === 'midtrans' || $gateway === 'manual' ? 'IDR' : 'USD';
        $amount = $plan->priceFor($billingCycle, $currency);

        if ($amount <= 0 && $currency === 'IDR' && $plan->priceFor($billingCycle, 'USD') > 0) {
            $currency = 'USD';
            $amount = $plan->priceFor($billingCycle, 'USD');
        }

        $invoice = GlobalSubscriptionInvoice::create([
            'invoice_number' => GlobalSubscriptionInvoice::generateNumber(),
            'global_departemen_id' => $dep->global_departemen_id,
            'global_subscription_plans_id' => $plan->global_subscription_plans_id,
            'billing_cycle' => $billingCycle,
            'gateway' => $gateway,
            'currency' => $currency,
            'amount' => $amount,
            'status' => GlobalSubscriptionInvoice::STATUS_PENDING,
            'expires_at' => now()->addHours(24),
            'created_by_user_id' => $actor?->auth_users_id,
            'plan_snapshot' => [
                'code' => $plan->code,
                'name' => $plan->name,
                'billing_cycle' => $billingCycle,
                'price' => $amount,
                'currency' => $currency,
                'max_bots' => $plan->max_bots,
                'max_servers' => $plan->max_servers,
                'max_users' => $plan->max_users,
                'max_clan_members' => $plan->max_clan_members,
                'max_custom_commands' => $plan->max_custom_commands,
                'features' => $plan->features ?? [],
            ],
        ]);

        // Free plan activates immediately with zero payment needed
        if ($amount <= 0) {
            return $this->subscriptionGate->markInvoicePaid($invoice, [
                'auto_fulfilled' => true,
                'reason' => 'Zero-amount / Free plan',
            ]);
        }

        return match ($gateway) {
            'lemonsqueezy' => $this->initLemonSqueezyCheckout($invoice, $dep, $plan, $cfg, $actor),
            'midtrans' => $this->initMidtransCheckout($invoice, $dep, $plan, $cfg, $actor),
            'sandbox' => $this->initSandboxCheckout($invoice),
            'manual' => $invoice,
            default => throw new RuntimeException("Unsupported payment gateway: {$gateway}"),
        };
    }

    private function initLemonSqueezyCheckout(
        GlobalSubscriptionInvoice $invoice,
        GlobalDepartemen $dep,
        GlobalSubscriptionPlan $plan,
        GlobalPaymentSetting $cfg,
        ?User $actor
    ): GlobalSubscriptionInvoice {
        $apiKey = $cfg->getLemonSqueezyApiKey();
        $storeId = $cfg->lemonsqueezy_store_id;
        $variantId = $invoice->billing_cycle === 'yearly'
            ? $plan->lemonsqueezy_variant_yearly
            : $plan->lemonsqueezy_variant_monthly;

        if (!$apiKey || !$storeId) {
            throw new RuntimeException('Lemon Squeezy API Key & Store ID belum dikonfigurasi oleh Super Admin.');
        }
        if (!$variantId) {
            throw new RuntimeException("Lemon Squeezy Variant ID ({$invoice->billing_cycle}) belum diisi pada paket '{$plan->name}'.");
        }

        $response = Http::withToken($apiKey)
            ->accept('application/vnd.api+json')
            ->contentType('application/vnd.api+json')
            ->timeout(15)
            ->post('https://api.lemonsqueezy.com/v1/checkouts', [
                'data' => [
                    'type' => 'checkouts',
                    'attributes' => [
                        'checkout_options' => [
                            'embed' => false,
                            'button_color' => $dep->effectivePrimaryColor(),
                        ],
                        'checkout_data' => [
                            'email' => $actor?->email ?? '',
                            'name' => $actor?->name ?? $dep->name,
                            'custom' => [
                                'invoice_id' => $invoice->global_subscription_invoices_id,
                                'invoice_number' => $invoice->invoice_number,
                                'departemen_id' => $dep->global_departemen_id,
                            ],
                        ],
                        'product_options' => [
                            'redirect_url' => url("/billing?paid=1&invoice={$invoice->invoice_number}"),
                            'receipt_link_url' => url('/billing'),
                        ],
                        'test_mode' => (bool) $cfg->lemonsqueezy_test_mode,
                    ],
                    'relationships' => [
                        'store' => [
                            'data' => [
                                'type' => 'stores',
                                'id' => (string) $storeId,
                            ],
                        ],
                        'variant' => [
                            'data' => [
                                'type' => 'variants',
                                'id' => (string) $variantId,
                            ],
                        ],
                    ],
                ],
            ]);

        if (!$response->successful()) {
            $err = $response->json('errors.0.detail') ?? $response->body();
            Log::error('Lemon Squeezy checkout creation failed', [
                'invoice' => $invoice->invoice_number,
                'status' => $response->status(),
                'body' => $response->body(),
            ]);
            $invoice->update(['status' => GlobalSubscriptionInvoice::STATUS_FAILED]);
            throw new RuntimeException("Lemon Squeezy API error: {$err}");
        }

        $data = $response->json('data');
        $invoice->update([
            'external_id' => $data['id'] ?? null,
            'checkout_url' => $data['attributes']['url'] ?? null,
            'gateway_payload' => ['checkout_response' => $data],
        ]);

        return $invoice->fresh();
    }

    private function initMidtransCheckout(
        GlobalSubscriptionInvoice $invoice,
        GlobalDepartemen $dep,
        GlobalSubscriptionPlan $plan,
        GlobalPaymentSetting $cfg,
        ?User $actor
    ): GlobalSubscriptionInvoice {
        $serverKey = $cfg->getMidtransServerKey();
        if (!$serverKey) {
            throw new RuntimeException('Midtrans Server Key belum dikonfigurasi oleh Super Admin.');
        }

        $endpoint = $cfg->midtrans_is_production
            ? 'https://app.midtrans.com/snap/v1/transactions'
            : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

        $grossAmount = (int) round($invoice->amount);

        $response = Http::withBasicAuth($serverKey, '')
            ->acceptJson()
            ->timeout(15)
            ->post($endpoint, [
                'transaction_details' => [
                    'order_id' => $invoice->invoice_number,
                    'gross_amount' => $grossAmount,
                ],
                'item_details' => [[
                    'id' => $plan->code . '-' . $invoice->billing_cycle,
                    'price' => $grossAmount,
                    'quantity' => 1,
                    'name' => substr("{$plan->name} ({$invoice->billing_cycle}) - {$dep->code}", 0, 50),
                ]],
                'customer_details' => [
                    'first_name' => $actor?->name ?? $dep->name,
                    'email' => $actor?->email ?? "billing@{$dep->slug}.local",
                ],
                'callbacks' => [
                    'finish' => url("/billing?paid=1&invoice={$invoice->invoice_number}"),
                ],
            ]);

        if (!$response->successful()) {
            $err = $response->json('error_messages.0') ?? $response->body();
            Log::error('Midtrans Snap checkout creation failed', [
                'invoice' => $invoice->invoice_number,
                'status' => $response->status(),
                'body' => $response->body(),
            ]);
            $invoice->update(['status' => GlobalSubscriptionInvoice::STATUS_FAILED]);
            throw new RuntimeException("Midtrans Snap API error: {$err}");
        }

        $json = $response->json();
        $invoice->update([
            'external_id' => $invoice->invoice_number,
            'snap_token' => $json['token'] ?? null,
            'checkout_url' => $json['redirect_url'] ?? null,
            'gateway_payload' => ['snap_response' => $json],
        ]);

        return $invoice->fresh();
    }

    private function initSandboxCheckout(GlobalSubscriptionInvoice $invoice): GlobalSubscriptionInvoice
    {
        $invoice->update([
            'external_id' => 'SBX-' . strtoupper(substr($invoice->global_subscription_invoices_id, 0, 12)),
            'checkout_url' => url("/billing/sandbox/{$invoice->global_subscription_invoices_id}"),
        ]);

        return $invoice->fresh();
    }

    /**
     * Verify & process incoming Lemon Squeezy webhook.
     *
     * @return array{ok:bool,status:int,message:string}
     */
    public function handleLemonSqueezyWebhook(string $rawBody, ?string $signature): array
    {
        $cfg = GlobalPaymentSetting::current();
        $secret = $cfg->getLemonSqueezyWebhookSecret();

        if (!$secret) {
            return ['ok' => false, 'status' => 500, 'message' => 'Lemon Squeezy webhook secret is not configured.'];
        }

        $expected = hash_hmac('sha256', $rawBody, $secret);
        if (!$signature || !hash_equals($expected, $signature)) {
            Log::warning('Invalid Lemon Squeezy webhook signature');
            return ['ok' => false, 'status' => 401, 'message' => 'Invalid signature.'];
        }

        $payload = json_decode($rawBody, true);
        if (!is_array($payload)) {
            return ['ok' => false, 'status' => 400, 'message' => 'Malformed JSON payload.'];
        }

        $eventName = $payload['meta']['event_name'] ?? '';
        $custom = $payload['meta']['custom_data'] ?? [];
        $invoiceId = $custom['invoice_id'] ?? null;
        $invoiceNumber = $custom['invoice_number'] ?? null;

        $invoice = $invoiceId
            ? GlobalSubscriptionInvoice::find($invoiceId)
            : ($invoiceNumber ? GlobalSubscriptionInvoice::where('invoice_number', $invoiceNumber)->first() : null);

        if (!$invoice) {
            return ['ok' => true, 'status' => 200, 'message' => "Ignored event '{$eventName}': invoice not matched."];
        }

        if (in_array($eventName, ['order_created', 'subscription_payment_success'], true)) {
            $orderStatus = $payload['data']['attributes']['status'] ?? 'paid';
            if (in_array($orderStatus, ['paid', 'active'], true)) {
                $this->subscriptionGate->markInvoicePaid($invoice, [
                    'webhook_event' => $eventName,
                    'webhook_received_at' => now()->toIso8601String(),
                    'order_id' => $payload['data']['id'] ?? null,
                ]);
                return ['ok' => true, 'status' => 200, 'message' => "Invoice {$invoice->invoice_number} marked as paid."];
            }
        } elseif ($eventName === 'order_refunded') {
            $invoice->update([
                'status' => GlobalSubscriptionInvoice::STATUS_REFUNDED,
                'gateway_payload' => array_merge($invoice->gateway_payload ?? [], ['refund_event' => $payload]),
            ]);
            return ['ok' => true, 'status' => 200, 'message' => "Invoice {$invoice->invoice_number} marked as refunded."];
        }

        return ['ok' => true, 'status' => 200, 'message' => "Event '{$eventName}' processed."];
    }

    /**
     * Verify & process incoming Midtrans HTTP Notification webhook.
     *
     * @return array{ok:bool,status:int,message:string}
     */
    public function handleMidtransWebhook(array $payload): array
    {
        $cfg = GlobalPaymentSetting::current();
        $serverKey = $cfg->getMidtransServerKey();

        if (!$serverKey) {
            return ['ok' => false, 'status' => 500, 'message' => 'Midtrans server key is not configured.'];
        }

        $orderId = (string) ($payload['order_id'] ?? '');
        $statusCode = (string) ($payload['status_code'] ?? '');
        $grossAmount = (string) ($payload['gross_amount'] ?? '');
        $signatureKey = (string) ($payload['signature_key'] ?? '');

        $expected = hash('sha512', $orderId . $statusCode . $grossAmount . $serverKey);
        if (!$signatureKey || !hash_equals($expected, $signatureKey)) {
            Log::warning('Invalid Midtrans webhook signature', ['order_id' => $orderId]);
            return ['ok' => false, 'status' => 401, 'message' => 'Invalid signature.'];
        }

        $invoice = GlobalSubscriptionInvoice::where('invoice_number', $orderId)->first();
        if (!$invoice) {
            return ['ok' => true, 'status' => 200, 'message' => "Order '{$orderId}' not found; ignored."];
        }

        $txStatus = (string) ($payload['transaction_status'] ?? '');
        $fraudStatus = (string) ($payload['fraud_status'] ?? 'accept');

        if ($txStatus === 'settlement' || ($txStatus === 'capture' && $fraudStatus === 'accept')) {
            $this->subscriptionGate->markInvoicePaid($invoice, [
                'midtrans_webhook' => $payload,
                'webhook_received_at' => now()->toIso8601String(),
            ]);
            return ['ok' => true, 'status' => 200, 'message' => "Invoice {$invoice->invoice_number} settled."];
        }

        if (in_array($txStatus, ['expire', 'cancel', 'deny'], true)) {
            $invoice->update([
                'status' => $txStatus === 'expire'
                    ? GlobalSubscriptionInvoice::STATUS_EXPIRED
                    : GlobalSubscriptionInvoice::STATUS_FAILED,
                'gateway_payload' => array_merge($invoice->gateway_payload ?? [], ['midtrans_webhook' => $payload]),
            ]);
            return ['ok' => true, 'status' => 200, 'message' => "Invoice {$invoice->invoice_number} updated to {$txStatus}."];
        }

        return ['ok' => true, 'status' => 200, 'message' => "Status '{$txStatus}' noted."];
    }
}
