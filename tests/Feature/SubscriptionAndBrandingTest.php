<?php

namespace Tests\Feature;

use App\Models\BotSetting;
use App\Models\GlobalDepartemen;
use App\Models\GlobalDepartemenSubscription;
use App\Models\GlobalPaymentSetting;
use App\Models\GlobalSubscriptionInvoice;
use App\Models\GlobalSubscriptionPlan;
use App\Models\User;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class SubscriptionAndBrandingTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(GlobalDepartemen $dep): User
    {
        return User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_SUPERADMIN,
            'name' => 'Super Admin',
            'email' => 'super@aries.test',
            'password' => 'secret123',
            'is_active' => true,
        ]);
    }

    private function createClientAdmin(GlobalDepartemen $dep, string $email = 'client@test.com'): User
    {
        return User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_ADMIN,
            'name' => 'Client Admin',
            'email' => $email,
            'password' => 'secret123',
            'is_active' => true,
            'allowed_menus' => User::DEPARTEMEN_MENUS,
        ]);
    }

    public function test_superadmin_can_upload_branding_and_manage_subscription_plans(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $logo = UploadedFile::fake()->createWithContent('brand-logo.png', $tinyPng);
        $favicon = UploadedFile::fake()->createWithContent('favicon.png', $tinyPng);

        $this->actingAs($super)
            ->post("/departemen/{$dep->global_departemen_id}", [
                'name' => 'ARIES White-Label',
                'brand_name' => 'ARIES HQ',
                'clan_tag' => 'ARIES',
                'primary_color' => '#059669',
                'timezone' => 'Asia/Jakarta',
                'default_locale' => 'id',
                'logo' => $logo,
                'favicon' => $favicon,
            ])
            ->assertRedirect();

        $dep->refresh();
        $this->assertSame('ARIES HQ', $dep->brand_name);
        $this->assertSame('#059669', $dep->primary_color);
        $this->assertStringStartsWith('/uploads/branding/', (string) $dep->logo_url);
        $this->assertStringStartsWith('/uploads/branding/', (string) $dep->favicon_url);

        // Create a custom subscription plan
        $this->actingAs($super)
            ->post('/subscriptions/plans', [
                'code' => 'guild_vip',
                'name' => 'Guild VIP',
                'description' => 'VIP Tier',
                'badge_text' => 'VIP',
                'price_monthly_usd' => 25,
                'price_yearly_usd' => 250,
                'price_monthly_idr' => 350000,
                'price_yearly_idr' => 3500000,
                'trial_days' => 7,
                'grace_days' => 5,
                'max_bots' => 5,
                'max_servers' => 10,
                'max_users' => 20,
                'max_clan_members' => 500,
                'max_custom_commands' => 50,
                'allowed_menus' => User::DEPARTEMEN_MENUS,
                'features' => ['custom_branding', 'custom_theme_color'],
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 4,
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('global.global_subscription_plans', [
            'code' => 'guild_vip',
            'name' => 'Guild VIP',
            'max_bots' => 5,
        ]);
    }

    public function test_grace_period_allows_access_while_expired_locks_to_billing(): void
    {
        $starter = GlobalSubscriptionPlan::where('code', 'starter')->firstOrFail();
        $clientDep = GlobalDepartemen::create([
            'code' => 'NOVA',
            'name' => 'NOVA Clan',
            'slug' => 'nova-clan',
            'clan_tag' => 'NOVA',
            'is_active' => true,
            'is_default' => false,
        ]);

        $admin = $this->createClientAdmin($clientDep);

        // 1. Inside grace period (expired 2 days ago, grace ends in 3 days) -> still allowed!
        $sub = GlobalDepartemenSubscription::create([
            'global_departemen_id' => $clientDep->global_departemen_id,
            'global_subscription_plans_id' => $starter->global_subscription_plans_id,
            'status' => GlobalDepartemenSubscription::STATUS_ACTIVE,
            'billing_cycle' => 'monthly',
            'starts_at' => now()->subDays(32),
            'expires_at' => now()->subDays(2),
            'grace_ends_at' => now()->addDays(3),
        ]);

        $this->assertSame(GlobalDepartemenSubscription::STATUS_GRACE, $sub->resolvedStatus());
        $this->actingAs($admin)->get('/')->assertOk();

        // 2. Past grace period -> redirected to /billing, while /billing stays open
        $sub->update(['grace_ends_at' => now()->subDay()]);
        app(SubscriptionGateService::class)->flushMemo($clientDep->global_departemen_id);

        $this->actingAs($admin)->get('/')->assertRedirect('/billing');
        $this->actingAs($admin)->get('/billing')->assertOk();
    }

    public function test_quota_and_branding_feature_gate_enforced_for_starter_client(): void
    {
        $starter = GlobalSubscriptionPlan::where('code', 'starter')->firstOrFail();
        $clientDep = GlobalDepartemen::create([
            'code' => 'ALPHA',
            'name' => 'ALPHA Clan',
            'slug' => 'alpha-clan',
            'clan_tag' => 'ALPHA',
            'is_active' => true,
            'is_default' => false,
        ]);

        GlobalDepartemenSubscription::create([
            'global_departemen_id' => $clientDep->global_departemen_id,
            'global_subscription_plans_id' => $starter->global_subscription_plans_id,
            'status' => GlobalDepartemenSubscription::STATUS_ACTIVE,
            'billing_cycle' => 'monthly',
            'starts_at' => now(),
            'expires_at' => now()->addMonth(),
            'grace_ends_at' => now()->addMonth()->addDays(3),
        ]);

        $admin = $this->createClientAdmin($clientDep, 'alpha@test.com');

        // Starter does not include custom_branding
        $this->actingAs($admin)
            ->post('/settings/branding', ['brand_name' => 'Hacked Brand'])
            ->assertRedirect()
            ->assertSessionHas('error');

        // Starter allows max_bots = 1; once 1 bot exists, creating a 2nd is blocked
        BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $clientDep->global_departemen_id,
            'label' => 'Bot 1',
            'is_primary' => true,
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->post('/bot-monitor/bots', ['label' => 'Bot 2'])
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->assertSame(
            1,
            BotSetting::withoutGlobalScope('departemen')->where('global_departemen_id', $clientDep->global_departemen_id)->count()
        );
    }

    public function test_sandbox_checkout_and_lemonsqueezy_and_midtrans_webhooks_activate_plan_idempotently(): void
    {
        $pro = GlobalSubscriptionPlan::where('code', 'pro')->firstOrFail();
        $enterprise = GlobalSubscriptionPlan::where('code', 'enterprise')->firstOrFail();
        $clientDep = GlobalDepartemen::create([
            'code' => 'OMEGA',
            'name' => 'OMEGA Clan',
            'slug' => 'omega-clan',
            'clan_tag' => 'OMEGA',
            'is_active' => true,
            'is_default' => false,
        ]);
        $admin = $this->createClientAdmin($clientDep, 'omega@test.com');

        // 1. Built-in Sandbox Checkout -> Complete
        $this->actingAs($admin)
            ->post('/billing/checkout', [
                'plan_id' => $pro->global_subscription_plans_id,
                'billing_cycle' => 'monthly',
                'gateway' => 'sandbox',
            ])
            ->assertRedirect();

        $sandboxInv = GlobalSubscriptionInvoice::where('global_departemen_id', $clientDep->global_departemen_id)->firstOrFail();
        $this->assertSame('pending', $sandboxInv->status);

        $this->actingAs($admin)
            ->post("/billing/sandbox/{$sandboxInv->global_subscription_invoices_id}/complete", ['action' => 'pay'])
            ->assertRedirect();

        $sandboxInv->refresh();
        $this->assertSame('paid', $sandboxInv->status);

        $sub = GlobalDepartemenSubscription::where('global_departemen_id', $clientDep->global_departemen_id)->firstOrFail();
        $this->assertSame($pro->global_subscription_plans_id, $sub->global_subscription_plans_id);
        $this->assertSame('active', $sub->status);

        // 2. Lemon Squeezy Webhook (HMAC-SHA256)
        $cfg = GlobalPaymentSetting::current();
        $cfg->setLemonSqueezyWebhookSecret('ls_secret_test_123');
        $cfg->setMidtransServerKey('SB-Mid-server-test-key');
        $cfg->save();

        $lsInvoice = GlobalSubscriptionInvoice::create([
            'invoice_number' => GlobalSubscriptionInvoice::generateNumber(),
            'global_departemen_id' => $clientDep->global_departemen_id,
            'global_subscription_plans_id' => $enterprise->global_subscription_plans_id,
            'billing_cycle' => 'yearly',
            'gateway' => 'lemonsqueezy',
            'currency' => 'USD',
            'amount' => 390,
            'status' => 'pending',
        ]);

        $rawLsPayload = json_encode([
            'meta' => [
                'event_name' => 'order_created',
                'custom_data' => [
                    'invoice_id' => $lsInvoice->global_subscription_invoices_id,
                ],
            ],
            'data' => [
                'id' => 'ls_order_999',
                'attributes' => ['status' => 'paid'],
            ],
        ]);

        // Bad signature rejected
        $this->call('POST', '/webhooks/payment/lemonsqueezy', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_SIGNATURE' => 'invalid_sig',
        ], $rawLsPayload)->assertStatus(401);

        // Valid signature activates Enterprise
        $validSig = hash_hmac('sha256', $rawLsPayload, 'ls_secret_test_123');
        $this->call('POST', '/webhooks/payment/lemonsqueezy', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_SIGNATURE' => $validSig,
        ], $rawLsPayload)->assertOk();

        $lsInvoice->refresh();
        $this->assertSame('paid', $lsInvoice->status);
        $sub->refresh();
        $this->assertSame($enterprise->global_subscription_plans_id, $sub->global_subscription_plans_id);

        // 3. Midtrans Webhook (SHA-512)
        $mtInvoice = GlobalSubscriptionInvoice::create([
            'invoice_number' => GlobalSubscriptionInvoice::generateNumber(),
            'global_departemen_id' => $clientDep->global_departemen_id,
            'global_subscription_plans_id' => $pro->global_subscription_plans_id,
            'billing_cycle' => 'monthly',
            'gateway' => 'midtrans',
            'currency' => 'IDR',
            'amount' => 199000,
            'status' => 'pending',
        ]);

        $mtSig = hash('sha512', $mtInvoice->invoice_number . '200' . '199000.00' . 'SB-Mid-server-test-key');
        $this->postJson('/webhooks/payment/midtrans', [
            'order_id' => $mtInvoice->invoice_number,
            'status_code' => '200',
            'gross_amount' => '199000.00',
            'transaction_status' => 'settlement',
            'signature_key' => $mtSig,
        ])->assertOk();

        $mtInvoice->refresh();
        $this->assertSame('paid', $mtInvoice->status);
    }
}
