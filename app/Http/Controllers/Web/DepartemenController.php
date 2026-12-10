<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ClanRank;
use App\Models\GlobalDepartemen;
use App\Models\GlobalDepartemenSubscription;
use App\Models\GlobalSubscriptionPlan;
use App\Models\RbacPermission;
use App\Models\RbacRole;
use App\Models\Ship;
use App\Services\DepartemenContext;
use App\Services\MediaStorageService;
use App\Services\Subscription\SubscriptionGateService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Inertia\Inertia;

class DepartemenController extends Controller
{
    public function index(DepartemenContext $context, SubscriptionGateService $gate)
    {
        $departemens = GlobalDepartemen::with(['activeSubscription.plan'])
            ->withCount([
                'ships',
                'roles',
                'players',
                'tickets',
                'teams',
                'seasons',
                'guilds',
                'bots',
                'botServers',
                'users',
            ])
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function (GlobalDepartemen $d) use ($gate) {
                $subSummary = $gate->summary($d->global_departemen_id, true);
                return [
                    'global_departemen_id' => $d->global_departemen_id,
                    'code' => $d->code,
                    'name' => $d->name,
                    'brand_name' => $d->brand_name,
                    'display_brand_name' => $d->displayBrandName(),
                    'slug' => $d->slug,
                    'clan_tag' => $d->clan_tag,
                    'logo_url' => MediaStorageService::normalizeUrl($d->logo_url),
                    'favicon_url' => MediaStorageService::normalizeUrl($d->favicon_url),
                    'primary_color' => $d->effectivePrimaryColor(),
                    'description' => $d->description,
                    'settings' => $d->settings ?? [],
                    'is_active' => (bool) $d->is_active,
                    'is_default' => (bool) $d->is_default,
                    'ships_count' => (int) $d->ships_count,
                    'roles_count' => (int) $d->roles_count,
                    'players_count' => (int) $d->players_count,
                    'tickets_count' => (int) $d->tickets_count,
                    'teams_count' => (int) $d->teams_count,
                    'seasons_count' => (int) $d->seasons_count,
                    'guilds_count' => (int) $d->guilds_count,
                    'bots_count' => (int) $d->bots_count,
                    'servers_count' => (int) $d->bot_servers_count,
                    'users_count' => (int) $d->users_count,
                    'subscription' => $subSummary,
                    'created_at' => $d->created_at?->toIso8601String(),
                ];
            });

        $plans = GlobalSubscriptionPlan::where('is_active', true)
            ->orderBy('sort_order')
            ->get()
            ->map(fn ($p) => [
                'id' => $p->global_subscription_plans_id,
                'code' => $p->code,
                'name' => $p->name,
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
                'features' => $p->features ?? [],
            ]);

        return Inertia::render('Departemen/Index', [
            'departemens' => $departemens,
            'plans' => $plans,
            'activeDepartemenId' => $context->currentId(),
        ]);
    }

    public function store(
        Request $request,
        DepartemenContext $context,
        MediaStorageService $media,
        SubscriptionGateService $gate
    ) {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32'],
            'name' => ['required', 'string', 'max:120'],
            'brand_name' => ['nullable', 'string', 'max:120'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'primary_color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'logo' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,svg,gif', 'max:4096'],
            'favicon' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,ico,svg', 'max:2048'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'default_locale' => ['nullable', 'in:id,en'],
            'support_contact' => ['nullable', 'string', 'max:200'],
            'footer_text' => ['nullable', 'string', 'max:200'],
            'plan_id' => ['nullable', 'string'],
            'billing_cycle' => ['nullable', 'in:trial,monthly,yearly,lifetime'],
            'clone_master_data' => ['nullable', 'boolean'],
        ]);

        $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', $validated['code']));
        $slug = Str::slug($validated['name']);
        if ($code === '') {
            return back()->withErrors(['code' => 'Code must contain letters or digits.']);
        }
        if (GlobalDepartemen::where('code', $code)->exists()) {
            return back()->withErrors(['code' => "Client code '{$code}' already exists."]);
        }
        if (GlobalDepartemen::where('slug', $slug)->exists()) {
            $slug .= '-' . strtolower(Str::random(4));
        }

        $logoUrl = $validated['logo_url'] ?? null;
        if ($request->hasFile('logo')) {
            $file = $request->file('logo');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $stored = $media->store(
                (string) file_get_contents($file->getRealPath()),
                'branding/' . strtolower($code) . '-logo-' . time() . '.' . $ext
            );
            if ($stored) {
                $logoUrl = $stored;
            }
        }

        $faviconUrl = null;
        if ($request->hasFile('favicon')) {
            $file = $request->file('favicon');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $stored = $media->store(
                (string) file_get_contents($file->getRealPath()),
                'branding/' . strtolower($code) . '-favicon-' . time() . '.' . $ext
            );
            if ($stored) {
                $faviconUrl = $stored;
            }
        }

        $dep = GlobalDepartemen::create([
            'code' => $code,
            'name' => $validated['name'],
            'brand_name' => ($validated['brand_name'] ?? null) ?: ($code . ' Command'),
            'slug' => $slug,
            'clan_tag' => ($validated['clan_tag'] ?? null) ?: $code,
            'logo_url' => $logoUrl,
            'favicon_url' => $faviconUrl,
            'primary_color' => ($validated['primary_color'] ?? null) ?: '#435ebe',
            'description' => $validated['description'] ?? null,
            'is_active' => true,
            'is_default' => false,
            'settings' => [
                'timezone' => ($validated['timezone'] ?? null) ?: 'Asia/Jakarta',
                'default_locale' => ($validated['default_locale'] ?? null) ?: 'id',
                'support_contact' => $validated['support_contact'] ?? null,
                'footer_text' => $validated['footer_text'] ?? null,
            ],
        ]);

        // Assign initial subscription plan
        $plan = !empty($validated['plan_id'])
            ? GlobalSubscriptionPlan::find($validated['plan_id'])
            : (GlobalSubscriptionPlan::where('is_default', true)->first() ?? GlobalSubscriptionPlan::orderBy('sort_order')->first());

        if ($plan) {
            $gate->activateOrRenew(
                dep: $dep,
                plan: $plan,
                billingCycle: ($validated['billing_cycle'] ?? null) ?: 'trial',
                notes: 'Initial subscription assigned on client creation.'
            );
        }

        $clonedMsg = '';
        if ($request->boolean('clone_master_data', true)) {
            $source = $context->defaultDepartemen();
            if ($source) {
                $clonedShips = 0;
                $clonedPerms = 0;
                $clonedRoles = 0;
                $clonedRanks = 0;

                foreach (Ship::withoutGlobalScope('departemen')->where('global_departemen_id', $source->global_departemen_id)->get() as $ship) {
                    Ship::withoutGlobalScope('departemen')->create([
                        'global_departemen_id' => $dep->global_departemen_id,
                        'name' => $ship->name,
                        'class' => $ship->class,
                        'tier' => $ship->tier,
                        'category' => $ship->category,
                        'country' => $ship->country,
                        'aliases' => $ship->aliases,
                        'image_url' => $ship->image_url,
                        'description' => $ship->description,
                        'is_active' => $ship->is_active,
                    ]);
                    $clonedShips++;
                }

                foreach (RbacPermission::withoutGlobalScope('departemen')->where('global_departemen_id', $source->global_departemen_id)->get() as $perm) {
                    RbacPermission::withoutGlobalScope('departemen')->create([
                        'global_departemen_id' => $dep->global_departemen_id,
                        'permission_name' => $perm->permission_name,
                        'permission_slug' => $perm->permission_slug,
                        'category' => $perm->category,
                        'description' => $perm->description,
                    ]);
                    $clonedPerms++;
                }

                foreach (RbacRole::withoutGlobalScope('departemen')->where('global_departemen_id', $source->global_departemen_id)->where('is_system', true)->get() as $role) {
                    if (in_array(strtolower((string) $role->role_slug), ['super_admin', 'superadmin'], true)) {
                        continue;
                    }
                    RbacRole::withoutGlobalScope('departemen')->create([
                        'global_departemen_id' => $dep->global_departemen_id,
                        'role_name' => $role->role_name,
                        'role_slug' => $role->role_slug,
                        'description' => $role->description,
                        'is_system' => true,
                        'is_active' => true,
                        'color' => $role->color,
                        'icon' => $role->icon,
                    ]);
                    $clonedRoles++;
                }

                foreach (ClanRank::withoutGlobalScope('departemen')->where('global_departemen_id', $source->global_departemen_id)->get() as $rank) {
                    ClanRank::withoutGlobalScope('departemen')->create([
                        'global_departemen_id' => $dep->global_departemen_id,
                        'rank_name' => $rank->rank_name,
                        'min_points' => $rank->min_points,
                        'emoji' => $rank->emoji,
                        'color' => $rank->color,
                        'permissions' => $rank->permissions,
                    ]);
                    $clonedRanks++;
                }

                $clonedMsg = " (cloned {$clonedShips} ships, {$clonedRoles} roles, {$clonedPerms} permissions, {$clonedRanks} ranks)";
            }
        }

        return back()->with('success', "Client '{$dep->name}' ({$dep->code}) berhasil dibuat{$clonedMsg}.");
    }

    public function update(Request $request, string $id, MediaStorageService $media)
    {
        $dep = GlobalDepartemen::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'brand_name' => ['nullable', 'string', 'max:120'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'primary_color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'logo' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,svg,gif', 'max:4096'],
            'favicon' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,ico,svg', 'max:2048'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_favicon' => ['nullable', 'boolean'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'default_locale' => ['nullable', 'in:id,en'],
            'support_contact' => ['nullable', 'string', 'max:200'],
            'footer_text' => ['nullable', 'string', 'max:200'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if ($dep->is_default && array_key_exists('is_active', $validated) && !$validated['is_active']) {
            return back()->with('error', 'Default client (ARIES) tidak dapat dinonaktifkan.');
        }

        $logoUrl = array_key_exists('logo_url', $validated) ? $validated['logo_url'] : $dep->logo_url;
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

        $settings = $dep->settings ?? [];
        foreach (['timezone', 'default_locale', 'support_contact', 'footer_text'] as $k) {
            if (array_key_exists($k, $validated)) {
                $settings[$k] = $validated[$k];
            }
        }

        $dep->update([
            'name' => $validated['name'],
            'brand_name' => array_key_exists('brand_name', $validated)
                ? ($validated['brand_name'] ?: $dep->code . ' Command')
                : $dep->brand_name,
            'clan_tag' => $validated['clan_tag'] ?? $dep->clan_tag,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $dep->description,
            'logo_url' => $logoUrl,
            'favicon_url' => $faviconUrl,
            'primary_color' => $validated['primary_color'] ?? $dep->primary_color ?? '#435ebe',
            'settings' => $settings,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $dep->is_active,
        ]);

        return back()->with('success', "Setup & branding client '{$dep->name}' berhasil diperbarui.");
    }

    /**
     * Super Admin: Assign / change / extend / suspend a client's subscription plan.
     */
    public function updateSubscription(Request $request, string $id, SubscriptionGateService $gate)
    {
        $dep = GlobalDepartemen::findOrFail($id);
        $validated = $request->validate([
            'plan_id' => ['required', 'string'],
            'billing_cycle' => ['required', 'in:trial,monthly,yearly,lifetime'],
            'status' => ['required', 'in:trial,active,grace_period,expired,suspended'],
            'expires_at' => ['nullable', 'date'],
            'grace_days' => ['nullable', 'integer', 'min:0', 'max:60'],
            'notes' => ['nullable', 'string', 'max:500'],
            'custom_overrides' => ['nullable', 'array'],
            'custom_overrides.max_bots' => ['nullable', 'integer', 'min:-1'],
            'custom_overrides.max_servers' => ['nullable', 'integer', 'min:-1'],
            'custom_overrides.max_users' => ['nullable', 'integer', 'min:-1'],
            'custom_overrides.max_clan_members' => ['nullable', 'integer', 'min:-1'],
            'custom_overrides.max_custom_commands' => ['nullable', 'integer', 'min:-1'],
        ]);

        $plan = GlobalSubscriptionPlan::findOrFail($validated['plan_id']);

        if ($dep->is_default && in_array($validated['status'], ['expired', 'suspended'], true)) {
            return back()->with('error', 'Default client (ARIES) tidak dapat disuspend/expired.');
        }

        $customExpires = !empty($validated['expires_at'])
            ? Carbon::parse($validated['expires_at'])->endOfDay()
            : null;

        $overrides = array_filter(
            $validated['custom_overrides'] ?? [],
            fn ($v) => $v !== null && $v !== ''
        );

        $sub = $gate->activateOrRenew(
            dep: $dep,
            plan: $plan,
            billingCycle: $validated['billing_cycle'],
            statusOverride: $validated['status'],
            notes: $validated['notes'] ?? null,
            customOverrides: $overrides,
            customExpiresAt: $validated['billing_cycle'] === 'lifetime' ? null : $customExpires,
        );

        if (isset($validated['grace_days']) && $sub->expires_at) {
            $sub->update([
                'grace_ends_at' => $sub->expires_at->copy()->addDays((int) $validated['grace_days']),
            ]);
            $gate->flushMemo($dep->global_departemen_id);
        }

        return back()->with('success', "Subscription '{$dep->name}' diperbarui ke paket {$plan->name} ({$sub->status}).");
    }

    public function switch(Request $request, DepartemenContext $context)
    {
        $validated = $request->validate([
            'global_departemen_id' => ['required', 'string'],
        ]);

        $dep = $context->switchInSession($validated['global_departemen_id']);
        if (!$dep) {
            return back()->with('error', 'Client tidak ditemukan.');
        }

        return back()->with('success', "Aktif di client: {$dep->name} ({$dep->code}).");
    }

    public function destroy(string $id, DepartemenContext $context)
    {
        $dep = GlobalDepartemen::findOrFail($id);
        if ($dep->is_default) {
            return back()->with('error', 'Default client (ARIES) tidak dapat dihapus.');
        }

        $wasActive = $context->currentId() === $dep->global_departemen_id;
        $name = $dep->name;
        $dep->delete();

        if ($wasActive) {
            $default = $context->defaultDepartemen();
            if ($default) {
                $context->switchInSession($default->global_departemen_id);
            }
        }

        return back()->with('success', "Client '{$name}' dan seluruh data master-nya berhasil dihapus.");
    }
}
