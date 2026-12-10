<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add white-label branding columns to global.global_departemen
        Schema::table('global.global_departemen', function (Blueprint $table) {
            if (!Schema::hasColumn('global.global_departemen', 'favicon_url')) {
                $table->string('favicon_url', 500)->nullable()->after('logo_url');
            }
            if (!Schema::hasColumn('global.global_departemen', 'brand_name')) {
                $table->string('brand_name', 120)->nullable()->after('name');
            }
            if (!Schema::hasColumn('global.global_departemen', 'primary_color')) {
                $table->string('primary_color', 32)->nullable()->default('#435ebe')->after('favicon_url');
            }
        });

        // 2. Create global.global_subscription_plans
        if (!Schema::hasTable('global.global_subscription_plans')) {
            Schema::create('global.global_subscription_plans', function (Blueprint $table) {
                $table->uuid('global_subscription_plans_id')->primary();
                $table->string('code', 40)->unique();
                $table->string('name', 120);
                $table->text('description')->nullable();
                $table->string('badge_text', 40)->nullable();
                $table->decimal('price_monthly_usd', 10, 2)->default(0);
                $table->decimal('price_yearly_usd', 10, 2)->default(0);
                $table->unsignedBigInteger('price_monthly_idr')->default(0);
                $table->unsignedBigInteger('price_yearly_idr')->default(0);
                $table->integer('trial_days')->default(14);
                $table->integer('grace_days')->default(5);
                $table->integer('max_bots')->default(1);
                $table->integer('max_servers')->default(1);
                $table->integer('max_users')->default(3);
                $table->integer('max_clan_members')->default(50);
                $table->integer('max_custom_commands')->default(5);
                $table->jsonb('allowed_menus')->nullable();
                $table->jsonb('features')->nullable();
                $table->string('lemonsqueezy_variant_monthly', 80)->nullable();
                $table->string('lemonsqueezy_variant_yearly', 80)->nullable();
                $table->boolean('is_active')->default(true);
                $table->boolean('is_default')->default(false);
                $table->integer('sort_order')->default(0);
                $table->timestamps();
            });
        }

        // 3. Create global.global_departemen_subscriptions
        if (!Schema::hasTable('global.global_departemen_subscriptions')) {
            Schema::create('global.global_departemen_subscriptions', function (Blueprint $table) {
                $table->uuid('global_departemen_subscriptions_id')->primary();
                $table->uuid('global_departemen_id')->index('idx_gds_dep');
                $table->uuid('global_subscription_plans_id')->index('idx_gds_plan');
                $table->string('status', 32)->default('active')->index('idx_gds_status');
                $table->string('billing_cycle', 24)->default('monthly');
                $table->timestamp('starts_at')->nullable();
                $table->timestamp('expires_at')->nullable()->index('idx_gds_expires');
                $table->timestamp('grace_ends_at')->nullable();
                $table->boolean('auto_renew')->default(false);
                $table->string('external_subscription_id', 120)->nullable();
                $table->jsonb('custom_overrides')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->foreign('global_departemen_id', 'fk_gds_dep')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');

                $table->foreign('global_subscription_plans_id', 'fk_gds_plan')
                    ->references('global_subscription_plans_id')
                    ->on('global.global_subscription_plans')
                    ->onDelete('restrict');
            });
        }

        // 4. Create global.global_subscription_invoices
        if (!Schema::hasTable('global.global_subscription_invoices')) {
            Schema::create('global.global_subscription_invoices', function (Blueprint $table) {
                $table->uuid('global_subscription_invoices_id')->primary();
                $table->string('invoice_number', 40)->unique();
                $table->uuid('global_departemen_id')->index('idx_gsi_dep');
                $table->uuid('global_subscription_plans_id')->index('idx_gsi_plan');
                $table->uuid('global_departemen_subscriptions_id')->nullable();
                $table->string('billing_cycle', 24)->default('monthly');
                $table->string('gateway', 32)->default('sandbox');
                $table->string('currency', 8)->default('USD');
                $table->decimal('amount', 14, 2)->default(0);
                $table->string('status', 24)->default('pending')->index('idx_gsi_status');
                $table->string('external_id', 160)->nullable()->index('idx_gsi_ext');
                $table->text('checkout_url')->nullable();
                $table->text('snap_token')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->timestamp('expires_at')->nullable();
                $table->jsonb('plan_snapshot')->nullable();
                $table->jsonb('gateway_payload')->nullable();
                $table->unsignedBigInteger('created_by_user_id')->nullable();
                $table->timestamps();

                $table->foreign('global_departemen_id', 'fk_gsi_dep')
                    ->references('global_departemen_id')
                    ->on('global.global_departemen')
                    ->onDelete('cascade');

                $table->foreign('global_subscription_plans_id', 'fk_gsi_plan')
                    ->references('global_subscription_plans_id')
                    ->on('global.global_subscription_plans')
                    ->onDelete('restrict');

                $table->foreign('global_departemen_subscriptions_id', 'fk_gsi_sub')
                    ->references('global_departemen_subscriptions_id')
                    ->on('global.global_departemen_subscriptions')
                    ->onDelete('set null');
            });
        }

        // 5. Create global.global_payment_settings (Global Super Admin config)
        if (!Schema::hasTable('global.global_payment_settings')) {
            Schema::create('global.global_payment_settings', function (Blueprint $table) {
                $table->bigIncrements('global_payment_settings_id');
                $table->string('default_gateway', 32)->default('sandbox');
                $table->boolean('lemonsqueezy_enabled')->default(false);
                $table->boolean('lemonsqueezy_test_mode')->default(true);
                $table->string('lemonsqueezy_store_id', 80)->nullable();
                $table->text('lemonsqueezy_api_key_encrypted')->nullable();
                $table->text('lemonsqueezy_webhook_secret_encrypted')->nullable();
                $table->boolean('midtrans_enabled')->default(false);
                $table->boolean('midtrans_is_production')->default(false);
                $table->string('midtrans_merchant_id', 80)->nullable();
                $table->string('midtrans_client_key', 160)->nullable();
                $table->text('midtrans_server_key_encrypted')->nullable();
                $table->boolean('sandbox_enabled')->default(true);
                $table->boolean('manual_enabled')->default(true);
                $table->text('manual_instructions')->nullable();
                $table->integer('default_grace_days')->default(5);
                $table->timestamps();
            });
        }

        // 6. Seed default plans if table is empty
        $now = now();
        $starterId = (string) Str::uuid();
        $proId = (string) Str::uuid();
        $enterpriseId = (string) Str::uuid();

        if (DB::table('global.global_subscription_plans')->count() === 0) {
            DB::table('global.global_subscription_plans')->insert([
                [
                    'global_subscription_plans_id' => $starterId,
                    'code' => 'starter',
                    'name' => 'Starter',
                    'description' => 'Ideal for small communities getting started with automated Discord verification and member management.',
                    'badge_text' => 'Free / Trial',
                    'price_monthly_usd' => 0.00,
                    'price_yearly_usd' => 0.00,
                    'price_monthly_idr' => 0,
                    'price_yearly_idr' => 0,
                    'trial_days' => 14,
                    'grace_days' => 3,
                    'max_bots' => 1,
                    'max_servers' => 1,
                    'max_users' => 3,
                    'max_clan_members' => 50,
                    'max_custom_commands' => 5,
                    'allowed_menus' => json_encode([
                        'dashboard',
                        'users',
                        'roles',
                        'tickets',
                        'bot-monitor',
                        'discord-members',
                        'channels',
                        'members',
                        'ships',
                        'billing',
                        'settings',
                    ]),
                    'features' => json_encode([
                        'channel_moderation',
                    ]),
                    'is_active' => true,
                    'is_default' => true,
                    'sort_order' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'global_subscription_plans_id' => $proId,
                    'code' => 'pro',
                    'name' => 'Pro Clan',
                    'description' => 'Full clan operations suite, multi-server bots, 2-way Discord RBAC sync, Gemini Vision OCR, and custom branding.',
                    'badge_text' => 'Popular',
                    'price_monthly_usd' => 15.00,
                    'price_yearly_usd' => 149.00,
                    'price_monthly_idr' => 199000,
                    'price_yearly_idr' => 1990000,
                    'trial_days' => 14,
                    'grace_days' => 5,
                    'max_bots' => 3,
                    'max_servers' => 5,
                    'max_users' => 15,
                    'max_clan_members' => 300,
                    'max_custom_commands' => 30,
                    'allowed_menus' => json_encode([
                        'dashboard',
                        'users',
                        'roles',
                        'tickets',
                        'bot-monitor',
                        'discord-members',
                        'channels',
                        'members',
                        'ships',
                        'records',
                        'teams',
                        'wars',
                        'seasons',
                        'billing',
                        'settings',
                    ]),
                    'features' => json_encode([
                        'custom_branding',
                        'ocr_gemini',
                        'discord_role_sync',
                        'welcome_hooks',
                        'clan_operations',
                        'channel_moderation',
                    ]),
                    'is_active' => true,
                    'is_default' => false,
                    'sort_order' => 2,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'global_subscription_plans_id' => $enterpriseId,
                    'code' => 'enterprise',
                    'name' => 'Enterprise Unlimited',
                    'description' => 'Unlimited bots, servers, members, and full white-label system customization (logo, favicon, theme colors, priority support).',
                    'badge_text' => 'Unlimited',
                    'price_monthly_usd' => 39.00,
                    'price_yearly_usd' => 390.00,
                    'price_monthly_idr' => 499000,
                    'price_yearly_idr' => 4990000,
                    'trial_days' => 14,
                    'grace_days' => 7,
                    'max_bots' => -1,
                    'max_servers' => -1,
                    'max_users' => -1,
                    'max_clan_members' => -1,
                    'max_custom_commands' => -1,
                    'allowed_menus' => json_encode([
                        'dashboard',
                        'users',
                        'roles',
                        'tickets',
                        'bot-monitor',
                        'discord-members',
                        'channels',
                        'members',
                        'ships',
                        'records',
                        'teams',
                        'wars',
                        'seasons',
                        'billing',
                        'settings',
                    ]),
                    'features' => json_encode([
                        'custom_branding',
                        'custom_theme_color',
                        'ocr_gemini',
                        'discord_role_sync',
                        'welcome_hooks',
                        'clan_operations',
                        'channel_moderation',
                        'priority_support',
                    ]),
                    'is_active' => true,
                    'is_default' => false,
                    'sort_order' => 3,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            ]);
        } else {
            $enterpriseId = (string) (DB::table('global.global_subscription_plans')->where('code', 'enterprise')->value('global_subscription_plans_id')
                ?? DB::table('global.global_subscription_plans')->value('global_subscription_plans_id'));
            $starterId = (string) (DB::table('global.global_subscription_plans')->where('code', 'starter')->value('global_subscription_plans_id')
                ?? $enterpriseId);
        }

        // 7. Seed default payment settings row
        if (DB::table('global.global_payment_settings')->count() === 0) {
            DB::table('global.global_payment_settings')->insert([
                'default_gateway' => 'sandbox',
                'lemonsqueezy_enabled' => false,
                'lemonsqueezy_test_mode' => true,
                'midtrans_enabled' => false,
                'midtrans_is_production' => false,
                'sandbox_enabled' => true,
                'manual_enabled' => true,
                'manual_instructions' => 'Transfer via Bank / PayPal / Wise and contact Super Admin with your Invoice Number for instant activation.',
                'default_grace_days' => 5,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        // 8. Assign subscriptions to all existing departemens (default client gets Enterprise Lifetime)
        $departemens = DB::table('global.global_departemen')->get();
        foreach ($departemens as $dep) {
            $hasSub = DB::table('global.global_departemen_subscriptions')
                ->where('global_departemen_id', $dep->global_departemen_id)
                ->exists();
            if ($hasSub) {
                continue;
            }

            $isDefault = (bool) $dep->is_default;
            DB::table('global.global_departemen_subscriptions')->insert([
                'global_departemen_subscriptions_id' => (string) Str::uuid(),
                'global_departemen_id' => $dep->global_departemen_id,
                'global_subscription_plans_id' => $isDefault ? $enterpriseId : $starterId,
                'status' => $isDefault ? 'active' : 'trial',
                'billing_cycle' => $isDefault ? 'lifetime' : 'trial',
                'starts_at' => $now,
                'expires_at' => $isDefault ? null : $now->copy()->addDays(14),
                'grace_ends_at' => $isDefault ? null : $now->copy()->addDays(19),
                'auto_renew' => false,
                'notes' => $isDefault ? 'Primary platform owner — Lifetime Enterprise.' : 'Auto-assigned initial 14-day trial.',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('global.global_subscription_invoices');
        Schema::dropIfExists('global.global_departemen_subscriptions');
        Schema::dropIfExists('global.global_subscription_plans');
        Schema::dropIfExists('global.global_payment_settings');

        Schema::table('global.global_departemen', function (Blueprint $table) {
            foreach (['favicon_url', 'brand_name', 'primary_color'] as $col) {
                if (Schema::hasColumn('global.global_departemen', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
