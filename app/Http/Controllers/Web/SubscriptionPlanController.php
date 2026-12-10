<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\GlobalPaymentSetting;
use App\Models\GlobalSubscriptionInvoice;
use App\Models\GlobalSubscriptionPlan;
use App\Models\User;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class SubscriptionPlanController extends Controller
{
    public function index()
    {
        $plans = GlobalSubscriptionPlan::withCount('subscriptions')
            ->orderBy('sort_order')
            ->orderBy('price_monthly_usd')
            ->get()
            ->map(fn (GlobalSubscriptionPlan $p) => [
                'id' => $p->global_subscription_plans_id,
                'code' => $p->code,
                'name' => $p->name,
                'description' => $p->description,
                'badge_text' => $p->badge_text,
                'price_monthly_usd' => (float) $p->price_monthly_usd,
                'price_yearly_usd' => (float) $p->price_yearly_usd,
                'price_monthly_idr' => (int) $p->price_monthly_idr,
                'price_yearly_idr' => (int) $p->price_yearly_idr,
                'trial_days' => (int) $p->trial_days,
                'grace_days' => (int) $p->grace_days,
                'max_bots' => (int) $p->max_bots,
                'max_servers' => (int) $p->max_servers,
                'max_users' => (int) $p->max_users,
                'max_clan_members' => (int) $p->max_clan_members,
                'max_custom_commands' => (int) $p->max_custom_commands,
                'allowed_menus' => array_values($p->allowed_menus ?? []),
                'features' => array_values($p->features ?? []),
                'lemonsqueezy_variant_monthly' => $p->lemonsqueezy_variant_monthly,
                'lemonsqueezy_variant_yearly' => $p->lemonsqueezy_variant_yearly,
                'is_active' => (bool) $p->is_active,
                'is_default' => (bool) $p->is_default,
                'sort_order' => (int) $p->sort_order,
                'subscribers_count' => (int) $p->subscriptions_count,
            ]);

        $cfg = GlobalPaymentSetting::current();
        $lsKey = $cfg->getLemonSqueezyApiKey();
        $lsWebhook = $cfg->getLemonSqueezyWebhookSecret();
        $mtServer = $cfg->getMidtransServerKey();

        $paymentSettings = [
            'default_gateway' => $cfg->default_gateway,
            'lemonsqueezy_enabled' => (bool) $cfg->lemonsqueezy_enabled,
            'lemonsqueezy_test_mode' => (bool) $cfg->lemonsqueezy_test_mode,
            'lemonsqueezy_store_id' => $cfg->lemonsqueezy_store_id ?? '',
            'has_lemonsqueezy_api_key' => !empty($lsKey),
            'lemonsqueezy_api_key_preview' => $cfg->maskSecret($lsKey),
            'has_lemonsqueezy_webhook_secret' => !empty($lsWebhook),
            'lemonsqueezy_webhook_secret_preview' => $cfg->maskSecret($lsWebhook),
            'midtrans_enabled' => (bool) $cfg->midtrans_enabled,
            'midtrans_is_production' => (bool) $cfg->midtrans_is_production,
            'midtrans_merchant_id' => $cfg->midtrans_merchant_id ?? '',
            'midtrans_client_key' => $cfg->midtrans_client_key ?? '',
            'has_midtrans_server_key' => !empty($mtServer),
            'midtrans_server_key_preview' => $cfg->maskSecret($mtServer),
            'sandbox_enabled' => (bool) $cfg->sandbox_enabled,
            'manual_enabled' => (bool) $cfg->manual_enabled,
            'manual_instructions' => $cfg->manual_instructions ?? '',
            'default_grace_days' => (int) $cfg->default_grace_days,
            'webhook_urls' => [
                'lemonsqueezy' => url('/webhooks/payment/lemonsqueezy'),
                'midtrans' => url('/webhooks/payment/midtrans'),
            ],
        ];

        $invoices = GlobalSubscriptionInvoice::with(['departemen:global_departemen_id,code,name', 'plan:global_subscription_plans_id,code,name'])
            ->orderByDesc('created_at')
            ->limit(100)
            ->get()
            ->map(fn (GlobalSubscriptionInvoice $inv) => [
                'id' => $inv->global_subscription_invoices_id,
                'invoice_number' => $inv->invoice_number,
                'departemen_name' => $inv->departemen?->name ?? 'Unknown',
                'departemen_code' => $inv->departemen?->code ?? '-',
                'plan_name' => $inv->plan?->name ?? ($inv->plan_snapshot['name'] ?? '-'),
                'billing_cycle' => $inv->billing_cycle,
                'gateway' => $inv->gateway,
                'currency' => $inv->currency,
                'amount' => (float) $inv->amount,
                'status' => $inv->status,
                'checkout_url' => $inv->checkout_url,
                'paid_at' => $inv->paid_at?->toIso8601String(),
                'expires_at' => $inv->expires_at?->toIso8601String(),
                'created_at' => $inv->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Subscriptions/Index', [
            'plans' => $plans,
            'paymentSettings' => $paymentSettings,
            'invoices' => $invoices,
            'featureCatalog' => GlobalSubscriptionPlan::FEATURE_CATALOG,
            'menuCatalog' => User::MENU_CATALOG,
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validatePlan($request, null);

        if (!empty($data['is_default'])) {
            GlobalSubscriptionPlan::where('is_default', true)->update(['is_default' => false]);
        }

        $plan = GlobalSubscriptionPlan::create($data);

        return back()->with('success', "Paket subscription '{$plan->name}' berhasil dibuat.");
    }

    public function update(Request $request, string $id)
    {
        $plan = GlobalSubscriptionPlan::findOrFail($id);
        $data = $this->validatePlan($request, $plan->global_subscription_plans_id);

        if (!empty($data['is_default'])) {
            GlobalSubscriptionPlan::where('global_subscription_plans_id', '!=', $plan->global_subscription_plans_id)
                ->where('is_default', true)
                ->update(['is_default' => false]);
        }

        $plan->update($data);

        return back()->with('success', "Paket subscription '{$plan->name}' berhasil diperbarui.");
    }

    public function destroy(string $id)
    {
        $plan = GlobalSubscriptionPlan::withCount('subscriptions')->findOrFail($id);

        if ($plan->is_default) {
            return back()->with('error', 'Paket default tidak dapat dihapus.');
        }

        if ($plan->subscriptions_count > 0) {
            return back()->with('error', "Paket '{$plan->name}' masih digunakan oleh {$plan->subscriptions_count} client. Pindahkan client ke paket lain terlebih dahulu.");
        }

        $name = $plan->name;
        $plan->delete();

        return back()->with('success', "Paket '{$name}' berhasil dihapus.");
    }

    public function savePaymentSettings(Request $request)
    {
        $validated = $request->validate([
            'default_gateway' => ['required', 'in:lemonsqueezy,midtrans,sandbox,manual'],
            'lemonsqueezy_enabled' => ['boolean'],
            'lemonsqueezy_test_mode' => ['boolean'],
            'lemonsqueezy_store_id' => ['nullable', 'string', 'max:80'],
            'lemonsqueezy_api_key' => ['nullable', 'string', 'max:500'],
            'lemonsqueezy_webhook_secret' => ['nullable', 'string', 'max:500'],
            'midtrans_enabled' => ['boolean'],
            'midtrans_is_production' => ['boolean'],
            'midtrans_merchant_id' => ['nullable', 'string', 'max:80'],
            'midtrans_client_key' => ['nullable', 'string', 'max:160'],
            'midtrans_server_key' => ['nullable', 'string', 'max:500'],
            'sandbox_enabled' => ['boolean'],
            'manual_enabled' => ['boolean'],
            'manual_instructions' => ['nullable', 'string', 'max:2000'],
            'default_grace_days' => ['required', 'integer', 'min:0', 'max:60'],
        ]);

        $cfg = GlobalPaymentSetting::current();
        $cfg->fill([
            'default_gateway' => $validated['default_gateway'],
            'lemonsqueezy_enabled' => (bool) ($validated['lemonsqueezy_enabled'] ?? false),
            'lemonsqueezy_test_mode' => (bool) ($validated['lemonsqueezy_test_mode'] ?? true),
            'lemonsqueezy_store_id' => $validated['lemonsqueezy_store_id'] ?? null,
            'midtrans_enabled' => (bool) ($validated['midtrans_enabled'] ?? false),
            'midtrans_is_production' => (bool) ($validated['midtrans_is_production'] ?? false),
            'midtrans_merchant_id' => $validated['midtrans_merchant_id'] ?? null,
            'midtrans_client_key' => $validated['midtrans_client_key'] ?? null,
            'sandbox_enabled' => (bool) ($validated['sandbox_enabled'] ?? true),
            'manual_enabled' => (bool) ($validated['manual_enabled'] ?? true),
            'manual_instructions' => $validated['manual_instructions'] ?? null,
            'default_grace_days' => (int) $validated['default_grace_days'],
        ]);

        if (!empty($validated['lemonsqueezy_api_key'])) {
            $cfg->setLemonSqueezyApiKey(trim($validated['lemonsqueezy_api_key']));
        }
        if (!empty($validated['lemonsqueezy_webhook_secret'])) {
            $cfg->setLemonSqueezyWebhookSecret(trim($validated['lemonsqueezy_webhook_secret']));
        }
        if (!empty($validated['midtrans_server_key'])) {
            $cfg->setMidtransServerKey(trim($validated['midtrans_server_key']));
        }

        $cfg->save();

        return back()->with('success', 'Pengaturan Payment Gateway & Masa Tenggang berhasil disimpan terenkripsi.');
    }

    public function approveInvoice(string $invoiceId, SubscriptionGateService $gate)
    {
        $invoice = GlobalSubscriptionInvoice::findOrFail($invoiceId);

        if ($invoice->status === GlobalSubscriptionInvoice::STATUS_PAID) {
            return back()->with('success', "Invoice {$invoice->invoice_number} sudah lunas sebelumnya.");
        }

        $gate->markInvoicePaid($invoice, [
            'approved_manually_by' => auth()->user()?->email,
            'approved_at' => now()->toIso8601String(),
        ]);

        return back()->with('success', "Invoice {$invoice->invoice_number} disetujui & paket subscription langsung aktif!");
    }

    public function cancelInvoice(string $invoiceId)
    {
        $invoice = GlobalSubscriptionInvoice::findOrFail($invoiceId);

        if ($invoice->status !== GlobalSubscriptionInvoice::STATUS_PENDING) {
            return back()->with('error', 'Hanya invoice berstatus pending yang dapat dibatalkan.');
        }

        $invoice->update(['status' => GlobalSubscriptionInvoice::STATUS_CANCELLED]);

        return back()->with('success', "Invoice {$invoice->invoice_number} dibatalkan.");
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePlan(Request $request, ?string $ignoreId): array
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9_-]+$/'],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'badge_text' => ['nullable', 'string', 'max:40'],
            'price_monthly_usd' => ['required', 'numeric', 'min:0'],
            'price_yearly_usd' => ['required', 'numeric', 'min:0'],
            'price_monthly_idr' => ['required', 'integer', 'min:0'],
            'price_yearly_idr' => ['required', 'integer', 'min:0'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:365'],
            'grace_days' => ['required', 'integer', 'min:0', 'max:60'],
            'max_bots' => ['required', 'integer', 'min:-1'],
            'max_servers' => ['required', 'integer', 'min:-1'],
            'max_users' => ['required', 'integer', 'min:-1'],
            'max_clan_members' => ['required', 'integer', 'min:-1'],
            'max_custom_commands' => ['required', 'integer', 'min:-1'],
            'allowed_menus' => ['nullable', 'array'],
            'allowed_menus.*' => ['string'],
            'features' => ['nullable', 'array'],
            'features.*' => ['string'],
            'lemonsqueezy_variant_monthly' => ['nullable', 'string', 'max:80'],
            'lemonsqueezy_variant_yearly' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
            'is_default' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $code = strtolower(trim($validated['code']));
        $dupQuery = GlobalSubscriptionPlan::where('code', $code);
        if ($ignoreId) {
            $dupQuery->where('global_subscription_plans_id', '!=', $ignoreId);
        }
        if ($dupQuery->exists()) {
            abort(422, "Plan code '{$code}' already exists.");
        }

        $allowedMenus = array_values(array_unique(array_merge(
            $validated['allowed_menus'] ?? User::DEPARTEMEN_MENUS,
            ['billing', 'settings']
        )));

        return [
            'code' => $code,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'badge_text' => $validated['badge_text'] ?? null,
            'price_monthly_usd' => (float) $validated['price_monthly_usd'],
            'price_yearly_usd' => (float) $validated['price_yearly_usd'],
            'price_monthly_idr' => (int) $validated['price_monthly_idr'],
            'price_yearly_idr' => (int) $validated['price_yearly_idr'],
            'trial_days' => (int) $validated['trial_days'],
            'grace_days' => (int) $validated['grace_days'],
            'max_bots' => (int) $validated['max_bots'],
            'max_servers' => (int) $validated['max_servers'],
            'max_users' => (int) $validated['max_users'],
            'max_clan_members' => (int) $validated['max_clan_members'],
            'max_custom_commands' => (int) $validated['max_custom_commands'],
            'allowed_menus' => $allowedMenus,
            'features' => array_values(array_unique($validated['features'] ?? [])),
            'lemonsqueezy_variant_monthly' => $validated['lemonsqueezy_variant_monthly'] ?? null,
            'lemonsqueezy_variant_yearly' => $validated['lemonsqueezy_variant_yearly'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'is_default' => (bool) ($validated['is_default'] ?? false),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
        ];
    }
}
