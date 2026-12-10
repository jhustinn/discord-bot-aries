<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordUser;
use App\Models\GlobalDepartemen;
use App\Models\RbacRole;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class UserController extends Controller
{
    public static function isSuperAdminSlug(?string $slug): bool
    {
        return in_array(strtolower((string) $slug), ['super_admin', 'superadmin'], true);
    }

    public function index(Request $request)
    {
        /** @var User $authUser */
        $authUser = $request->user();
        $isSuperAdmin = $authUser->isSuperAdmin();

        $selectedDepartemenId = $isSuperAdmin
            ? (string) $request->query('departemen', '')
            : (string) $authUser->global_departemen_id;

        // 1. Web / System Users (auth.auth_users)
        $usersQuery = User::with(['departemen', 'rbacRole'])
            ->orderByRaw("CASE WHEN role = 'superadmin' THEN 0 ELSE 1 END")
            ->orderBy('created_at', 'asc');

        if ($isSuperAdmin) {
            if ($selectedDepartemenId !== '') {
                $usersQuery->where('global_departemen_id', $selectedDepartemenId);
            }
        } else {
            // Admin Departemen only sees users in their own departemen (excluding Super Admin accounts)
            $usersQuery
                ->where('global_departemen_id', $authUser->global_departemen_id)
                ->where('role', '!=', User::ROLE_SUPERADMIN);
        }

        $users = $usersQuery->get()->map(fn (User $u) => [
            'id' => $u->auth_users_id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role,
            'auth_roles_id' => $u->auth_roles_id,
            'role_label' => $u->roleLabel(),
            'rbac_role' => $u->rbacRole ? [
                'role_id' => $u->rbacRole->auth_roles_id,
                'role_name' => $u->rbacRole->role_name,
                'role_slug' => $u->rbacRole->role_slug,
                'color' => $u->rbacRole->color ?: '#4F46E5',
                'icon' => $u->rbacRole->icon ?: '🛡️',
                'is_system' => (bool) $u->rbacRole->is_system,
            ] : null,
            'is_superadmin' => $u->isSuperAdmin(),
            'is_active' => (bool) $u->is_active,
            'global_departemen_id' => $u->global_departemen_id,
            'departemen' => $u->departemen ? [
                'global_departemen_id' => $u->departemen->global_departemen_id,
                'code' => $u->departemen->code,
                'name' => $u->departemen->name,
            ] : null,
            'allowed_menus' => $u->allowed_menus,
            'effective_menus' => $u->effectiveMenus(),
            'created_at' => $u->created_at?->toIso8601String(),
        ])->values();

        // 2. Roles from auth.auth_roles (exact same source as /roles)
        $rolesQuery = RbacRole::withoutGlobalScope('departemen')
            ->where('is_active', true)
            ->orderBy('is_system', 'desc')
            ->orderBy('role_name');

        if (!$isSuperAdmin) {
            $rolesQuery->where('global_departemen_id', $authUser->global_departemen_id);
        }

        $roles = $rolesQuery->get()
            ->filter(fn (RbacRole $r) => $isSuperAdmin || !self::isSuperAdminSlug($r->role_slug))
            ->map(fn (RbacRole $r) => [
                'role_id' => $r->auth_roles_id,
                'global_departemen_id' => $r->global_departemen_id,
                'role_name' => $r->role_name,
                'role_slug' => $r->role_slug,
                'color' => $r->color ?: '#4F46E5',
                'icon' => $r->icon ?: '🛡️',
                'is_system' => (bool) $r->is_system,
                'is_superadmin_role' => self::isSuperAdminSlug($r->role_slug),
                'discord_role_name' => $r->discord_role_name,
            ])
            ->values();

        // 3. Departemen list (all for Super Admin, own only for Admin)
        $departemensQuery = GlobalDepartemen::orderBy('is_default', 'desc')->orderBy('name');
        if (!$isSuperAdmin) {
            $departemensQuery->where('global_departemen_id', $authUser->global_departemen_id);
        }
        $departemens = $departemensQuery->get()->map(fn ($d) => [
            'global_departemen_id' => $d->global_departemen_id,
            'code' => $d->code,
            'name' => $d->name,
            'is_default' => (bool) $d->is_default,
        ])->values();

        // 4. Discord Users directory (tab 2)
        $discordQuery = DiscordUser::withoutGlobalScope('departemen')->orderBy('created_at', 'desc');
        if ($selectedDepartemenId !== '') {
            $discordQuery->where('global_departemen_id', $selectedDepartemenId);
        }
        $discordUsers = $discordQuery->get()->map(fn ($u) => [
            'user_id' => $u->discord_users_id,
            'username' => $u->username,
            'global_name' => $u->global_name,
            'avatar' => $u->avatar,
            'global_departemen_id' => $u->global_departemen_id,
            'joined_at' => $u->joined_at?->toIso8601String() ?? $u->created_at?->toIso8601String(),
        ])->values();

        return Inertia::render('Users/Index', [
            'users' => $users,
            'discordUsers' => $discordUsers,
            'roles' => $roles,
            'departemens' => $departemens,
            'selectedDepartemenId' => $isSuperAdmin ? $selectedDepartemenId : (string) $authUser->global_departemen_id,
            'canFilterDepartemen' => $isSuperAdmin,
            'menuCatalog' => User::MENU_CATALOG,
            'defaultDepartemenMenus' => User::DEPARTEMEN_MENUS,
        ]);
    }

    public function store(Request $request)
    {
        /** @var User $authUser */
        $authUser = $request->user();
        $isSuperAdmin = $authUser->isSuperAdmin();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', Rule::unique(User::class, 'email')],
            'password' => ['required', 'string', 'min:6', 'max:100'],
            'auth_roles_id' => ['required', 'string'],
            'global_departemen_id' => ['nullable', 'string'],
            'allowed_menus' => ['nullable', 'array'],
            'allowed_menus.*' => ['string', Rule::in(User::DEPARTEMEN_MENUS)],
            'is_active' => ['nullable', 'boolean'],
        ]);

        // Resolve target departemen (Admin Departemen is always locked to their own departemen)
        $depId = $isSuperAdmin
            ? ($validated['global_departemen_id'] ?: $authUser->global_departemen_id)
            : $authUser->global_departemen_id;

        $quota = app(\App\Services\Subscription\SubscriptionGateService::class)->checkQuota('users', $depId, $authUser);
        if (!$quota['allowed']) {
            return back()->with('error', $quota['message']);
        }

        if (!$depId || !GlobalDepartemen::where('global_departemen_id', $depId)->exists()) {
            return back()->withErrors(['global_departemen_id' => 'Departemen tidak valid.']);
        }

        // Resolve role from auth.auth_roles (exact same roles as /roles)
        $rbacRole = RbacRole::withoutGlobalScope('departemen')->find($validated['auth_roles_id']);
        if (!$rbacRole) {
            return back()->withErrors(['auth_roles_id' => 'Role tidak ditemukan di daftar Roles (/roles).']);
        }

        $isSelectedSuper = self::isSuperAdminSlug($rbacRole->role_slug);

        if (!$isSuperAdmin) {
            if ($isSelectedSuper) {
                abort(403, 'Admin Departemen tidak diperbolehkan membuat akun Super Admin.');
            }
            if ($rbacRole->global_departemen_id !== $authUser->global_departemen_id) {
                abort(403, 'Role harus berasal dari departemen Anda.');
            }
        }

        $user = User::create([
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'role' => $isSelectedSuper ? User::ROLE_SUPERADMIN : User::ROLE_ADMIN,
            'auth_roles_id' => $rbacRole->auth_roles_id,
            'global_departemen_id' => $depId,
            'allowed_menus' => $isSelectedSuper ? null : ($validated['allowed_menus'] ?? User::DEPARTEMEN_MENUS),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        return back()->with('success', "User '{$user->name}' dengan role '{$rbacRole->role_name}' berhasil dibuat.");
    }

    public function update(Request $request, int $id)
    {
        /** @var User $authUser */
        $authUser = $request->user();
        $isSuperAdmin = $authUser->isSuperAdmin();

        $target = User::findOrFail($id);

        if (!$isSuperAdmin) {
            if ($target->global_departemen_id !== $authUser->global_departemen_id || $target->isSuperAdmin()) {
                abort(403, 'Anda hanya dapat mengedit user di departemen Anda.');
            }
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => [
                'required',
                'email',
                'max:150',
                Rule::unique(User::class, 'email')->ignore($target->auth_users_id, 'auth_users_id'),
            ],
            'password' => ['nullable', 'string', 'min:6', 'max:100'],
            'auth_roles_id' => ['required', 'string'],
            'global_departemen_id' => ['nullable', 'string'],
            'allowed_menus' => ['nullable', 'array'],
            'allowed_menus.*' => ['string', Rule::in(User::DEPARTEMEN_MENUS)],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $rbacRole = RbacRole::withoutGlobalScope('departemen')->find($validated['auth_roles_id']);
        if (!$rbacRole) {
            return back()->withErrors(['auth_roles_id' => 'Role tidak ditemukan di daftar Roles (/roles).']);
        }

        $isSelectedSuper = self::isSuperAdminSlug($rbacRole->role_slug);

        if (!$isSuperAdmin) {
            if ($isSelectedSuper) {
                abort(403, 'Admin Departemen tidak diperbolehkan menetapkan role Super Admin.');
            }
            if ($rbacRole->global_departemen_id !== $authUser->global_departemen_id) {
                abort(403, 'Role harus berasal dari departemen Anda.');
            }
        }

        // Prevent demoting or deactivating the last active Super Admin
        $willBeInactiveOrDemoted = !$isSelectedSuper
            || (array_key_exists('is_active', $validated) && !$validated['is_active']);

        if ($target->isSuperAdmin() && $willBeInactiveOrDemoted) {
            $otherSuperAdmins = User::where('role', User::ROLE_SUPERADMIN)
                ->where('is_active', true)
                ->where('auth_users_id', '!=', $target->auth_users_id)
                ->count();
            if ($otherSuperAdmins === 0) {
                return back()->with('error', 'Minimal harus ada 1 Super Admin yang aktif.');
            }
        }

        $depId = $isSuperAdmin
            ? ($validated['global_departemen_id'] ?: $target->global_departemen_id)
            : $authUser->global_departemen_id;

        $updateData = [
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'role' => $isSelectedSuper ? User::ROLE_SUPERADMIN : User::ROLE_ADMIN,
            'auth_roles_id' => $rbacRole->auth_roles_id,
            'global_departemen_id' => $depId,
            'allowed_menus' => $isSelectedSuper ? null : ($validated['allowed_menus'] ?? User::DEPARTEMEN_MENUS),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $target->is_active,
        ];

        if (!empty($validated['password'])) {
            $updateData['password'] = Hash::make($validated['password']);
        }

        $target->update($updateData);

        return back()->with('success', "User '{$target->name}' ({$rbacRole->role_name}) berhasil diperbarui.");
    }

    public function destroy(Request $request, int $id)
    {
        /** @var User $authUser */
        $authUser = $request->user();
        $target = User::findOrFail($id);

        if ($authUser->auth_users_id === $target->auth_users_id) {
            return back()->with('error', 'Anda tidak dapat menghapus akun Anda sendiri.');
        }

        if (!$authUser->isSuperAdmin()) {
            if ($target->global_departemen_id !== $authUser->global_departemen_id || $target->isSuperAdmin()) {
                abort(403, 'Anda hanya dapat menghapus user di departemen Anda.');
            }
        }

        if ($target->isSuperAdmin()) {
            $otherSuperAdmins = User::where('role', User::ROLE_SUPERADMIN)
                ->where('is_active', true)
                ->where('auth_users_id', '!=', $target->auth_users_id)
                ->count();
            if ($otherSuperAdmins === 0) {
                return back()->with('error', 'Tidak dapat menghapus Super Admin terakhir.');
            }
        }

        $name = $target->name;
        $target->delete();

        return back()->with('success', "User '{$name}' berhasil dihapus.");
    }
}
