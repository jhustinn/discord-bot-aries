<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\GlobalPaymentSetting;
use App\Models\GlobalSubscriptionInvoice;
use App\Models\GlobalSubscriptionPlan;
use App\Services\DepartemenContext;
use App\Services\MediaStorageService;
use App\Services\Payment\PaymentGatewayManager;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class BillingController extends Controller
{
    public function index(
        Request $request,
        DepartemenContext $context,
        SubscriptionGateService $gate,
        PaymentGatewayManager $payments
    ) {
        $dep = $context->current();
        $depId = $dep?->global_departemen_id;

        $subscription = $depId ? $gate->summary($depId, true) : null;

        $plans = GlobalSubscriptionPlan::where('is_active', true)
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
            ]);

        $invoices = $depId
            ? GlobalSubscriptionInvoice::with('plan:global_subscription_plans_id,code,name')
                ->where('global_departemen_id', $depId)
                ->orderByDesc('created_at')
                ->limit(50)
                ->get()
                ->map(fn (GlobalSubscriptionInvoice $inv) => [
                    'id' => $inv->global_subscription_invoices_id,
                    'invoice_number' => $inv->invoice_number,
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
                ])
            : collect();

        $cfg = GlobalPaymentSetting::current();

        return Inertia::render('Billing/Index', [
            'subscription' => $subscription,
            'plans' => $plans,
            'invoices' => $invoices,
            'gateways' => $payments->availableGateways(),
            'defaultGateway' => $cfg->default_gateway,
            'manualInstructions' => $cfg->manual_instructions,
            'featureCatalog' => GlobalSubscriptionPlan::FEATURE_CATALOG,
            'paidNotice' => $request->query('paid') ? $request->query('invoice') : null,
        ]);
    }

    public function checkout(
        Request $request,
        DepartemenContext $context,
        PaymentGatewayManager $payments
    ) {
        $validated = $request->validate([
            'plan_id' => ['required', 'string'],
            'billing_cycle' => ['required', 'in:monthly,yearly'],
            'gateway' => ['required', 'in:lemonsqueezy,midtrans,sandbox,manual'],
        ]);

        $dep = $context->current();
        if (!$dep) {
            return back()->with('error', 'Departemen aktif tidak ditemukan.');
        }

        $plan = GlobalSubscriptionPlan::where('is_active', true)->findOrFail($validated['plan_id']);

        try {
            $invoice = $payments->createCheckout(
                dep: $dep,
                plan: $plan,
                billingCycle: $validated['billing_cycle'],
                gateway: $validated['gateway'],
                actor: $request->user()
            );
        } catch (\Throwable $e) {
            return back()->with('error', $e->getMessage());
        }

        if ($invoice->status === GlobalSubscriptionInvoice::STATUS_PAID) {
            return redirect('/billing')->with('success', "Paket {$plan->name} berhasil diaktifkan ({$invoice->invoice_number})!");
        }

        if ($validated['gateway'] === 'sandbox') {
            return redirect("/billing/sandbox/{$invoice->global_subscription_invoices_id}");
        }

        if (in_array($validated['gateway'], ['lemonsqueezy', 'midtrans'], true) && $invoice->checkout_url) {
            return Inertia::location($invoice->checkout_url);
        }

        return back()->with(
            'success',
            "Invoice {$invoice->invoice_number} berhasil dibuat. Silakan selesaikan pembayaran manual lalu hubungi Super Admin untuk aktivasi."
        );
    }

    public function sandboxPage(string $invoiceId, DepartemenContext $context)
    {
        $invoice = GlobalSubscriptionInvoice::with(['plan', 'departemen'])->findOrFail($invoiceId);

        if (!auth()->user()?->isSuperAdmin() && $invoice->global_departemen_id !== $context->currentId()) {
            abort(403);
        }

        return Inertia::render('Billing/SandboxCheckout', [
            'invoice' => [
                'id' => $invoice->global_subscription_invoices_id,
                'invoice_number' => $invoice->invoice_number,
                'departemen_name' => $invoice->departemen?->name,
                'plan_name' => $invoice->plan?->name,
                'billing_cycle' => $invoice->billing_cycle,
                'currency' => $invoice->currency,
                'amount' => (float) $invoice->amount,
                'status' => $invoice->status,
                'expires_at' => $invoice->expires_at?->toIso8601String(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
            ],
        ]);
    }

    public function sandboxComplete(
        Request $request,
        string $invoiceId,
        DepartemenContext $context,
        SubscriptionGateService $gate
    ) {
        $invoice = GlobalSubscriptionInvoice::findOrFail($invoiceId);

        if (!auth()->user()?->isSuperAdmin() && $invoice->global_departemen_id !== $context->currentId()) {
            abort(403);
        }

        $action = $request->input('action', 'pay');

        if ($action === 'pay') {
            $gate->markInvoicePaid($invoice, [
                'sandbox_simulated' => true,
                'simulated_by' => $request->user()?->email,
                'simulated_at' => now()->toIso8601String(),
            ]);

            return redirect('/billing?paid=1&invoice=' . urlencode($invoice->invoice_number))
                ->with('success', "Simulasi pembayaran {$invoice->invoice_number} berhasil! Paket langganan langsung aktif.");
        }

        $invoice->update([
            'status' => $action === 'expire'
                ? GlobalSubscriptionInvoice::STATUS_EXPIRED
                : GlobalSubscriptionInvoice::STATUS_FAILED,
        ]);

        return redirect('/billing')->with('error', "Simulasi pembayaran {$invoice->invoice_number} ditandai sebagai {$invoice->status}.");
    }

    /**
     * Allow Client Admin (when plan includes custom_branding) or Super Admin to update branding from /settings.
     */
    public function updateBranding(
        Request $request,
        DepartemenContext $context,
        SubscriptionGateService $gate,
        MediaStorageService $media
    ) {
        $user = $request->user();
        $dep = $context->current();
        if (!$dep) {
            return back()->with('error', 'Client aktif tidak ditemukan.');
        }

        if (!$gate->hasFeature('custom_branding', $dep->global_departemen_id, $user)) {
            return back()->with('error', 'Fitur Custom Logo & Branding tersedia mulai paket Pro. Silakan upgrade di menu Billing.');
        }

        $canCustomizeTheme = $gate->hasFeature('custom_theme_color', $dep->global_departemen_id, $user);

        $validated = $request->validate([
            'brand_name' => ['nullable', 'string', 'max:120'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'primary_color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'logo' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,svg,gif', 'max:4096'],
            'favicon' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,ico,svg', 'max:2048'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_favicon' => ['nullable', 'boolean'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'default_locale' => ['nullable', 'in:id,en'],
            'support_contact' => ['nullable', 'string', 'max:200'],
            'footer_text' => ['nullable', 'string', 'max:200'],
        ]);

        $logoUrl = $dep->logo_url;
        if ($request->boolean('remove_logo')) {
            $logoUrl = null;
        }
        if ($request->hasFile('logo')) {
            $file = $request->file('logo');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $stored = $media->store(
                (string) file_get_contents($file->getRealPath()),
                'branding/' . strtolower($dep->code) . '-logo-' . time() . '.' . $ext
            );
            if ($stored) {
                $logoUrl = $stored;
            }
        }

        $faviconUrl = $dep->favicon_url;
        $primaryColor = $dep->effectivePrimaryColor();

        if ($canCustomizeTheme) {
            if ($request->boolean('remove_favicon')) {
                $faviconUrl = null;
            }
            if ($request->hasFile('favicon')) {
                $file = $request->file('favicon');
                $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
                $stored = $media->store(
                    (string) file_get_contents($file->getRealPath()),
                    'branding/' . strtolower($dep->code) . '-favicon-' . time() . '.' . $ext
                );
                if ($stored) {
                    $faviconUrl = $stored;
                }
            }
            if (!empty($validated['primary_color'])) {
                $primaryColor = $validated['primary_color'];
            }
        }

        $settings = $dep->settings ?? [];
        foreach (['timezone', 'default_locale', 'support_contact', 'footer_text'] as $k) {
            if (array_key_exists($k, $validated)) {
                $settings[$k] = $validated[$k];
            }
        }

        $dep->update([
            'brand_name' => array_key_exists('brand_name', $validated)
                ? ($validated['brand_name'] ?: $dep->code . ' Command')
                : $dep->brand_name,
            'clan_tag' => ($validated['clan_tag'] ?? null) ?: $dep->clan_tag,
            'logo_url' => $logoUrl,
            'favicon_url' => $faviconUrl,
            'primary_color' => $primaryColor,
            'settings' => $settings,
        ]);

        return back()->with('success', 'Branding & pengaturan sistem berhasil disimpan.');
    }
}
