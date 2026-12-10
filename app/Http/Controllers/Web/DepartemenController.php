<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ClanRank;
use App\Models\GlobalDepartemen;
use App\Models\RbacPermission;
use App\Models\RbacRole;
use App\Models\Ship;
use App\Services\DepartemenContext;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class DepartemenController extends Controller
{
    public function index(DepartemenContext $context)
    {
        $departemens = GlobalDepartemen::withCount([
            'ships',
            'roles',
            'players',
            'tickets',
            'teams',
            'seasons',
            'guilds',
        ])
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(fn ($d) => [
                'global_departemen_id' => $d->global_departemen_id,
                'code' => $d->code,
                'name' => $d->name,
                'slug' => $d->slug,
                'clan_tag' => $d->clan_tag,
                'logo_url' => $d->logo_url,
                'description' => $d->description,
                'is_active' => (bool) $d->is_active,
                'is_default' => (bool) $d->is_default,
                'ships_count' => (int) $d->ships_count,
                'roles_count' => (int) $d->roles_count,
                'players_count' => (int) $d->players_count,
                'tickets_count' => (int) $d->tickets_count,
                'teams_count' => (int) $d->teams_count,
                'seasons_count' => (int) $d->seasons_count,
                'guilds_count' => (int) $d->guilds_count,
                'created_at' => $d->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Departemen/Index', [
            'departemens' => $departemens,
            'activeDepartemenId' => $context->currentId(),
        ]);
    }

    public function store(Request $request, DepartemenContext $context)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32'],
            'name' => ['required', 'string', 'max:120'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'logo_url' => ['nullable', 'string', 'max:500'],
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

        $dep = GlobalDepartemen::create([
            'code' => $code,
            'name' => $validated['name'],
            'slug' => $slug,
            'clan_tag' => $validated['clan_tag'] ?: $code,
            'logo_url' => $validated['logo_url'] ?? null,
            'description' => $validated['description'] ?? null,
            'is_active' => true,
            'is_default' => false,
            'settings' => ['timezone' => 'Asia/Jakarta'],
        ]);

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

    public function update(Request $request, string $id)
    {
        $dep = GlobalDepartemen::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'clan_tag' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if ($dep->is_default && array_key_exists('is_active', $validated) && !$validated['is_active']) {
            return back()->with('error', 'Default client (ARIES) tidak dapat dinonaktifkan.');
        }

        $dep->update([
            'name' => $validated['name'],
            'clan_tag' => $validated['clan_tag'] ?? $dep->clan_tag,
            'description' => $validated['description'] ?? null,
            'logo_url' => $validated['logo_url'] ?? null,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $dep->is_active,
        ]);

        return back()->with('success', "Client '{$dep->name}' berhasil diperbarui.");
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
