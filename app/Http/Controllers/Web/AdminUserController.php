<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\GlobalDepartemen;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class AdminUserController extends Controller
{
    public function index()
    {
        $users = User::with('departemen')
            ->orderByRaw("CASE WHEN role = 'superadmin' THEN 0 ELSE 1 END")
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->auth_users_id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'role_label' => $u->roleLabel(),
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
            ]);

        $departemens = GlobalDepartemen::orderBy('is_default', 'desc')
            ->orderBy('name')
            ->get()
            ->map(fn ($d) => [
                'global_departemen_id' => $d->global_departemen_id,
                'code' => $d->code,
                'name' => $d->name,
                'is_default' => (bool) $d->is_default,
            ]);

        return Inertia::render('AdminUsers/Index', [
            'adminUsers' => $users,
            'departemens' => $departemens,
            'menuCatalog' => User::MENU_CATALOG,
            'defaultDepartemenMenus' => User::DEPARTEMEN_MENUS,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', Rule::unique(User::class, 'email')],
            'password' => ['required', 'string', 'min:6', 'max:100'],
            'role' => ['required', Rule::in([User::ROLE_SUPERADMIN, User::ROLE_ADMIN])],
            'global_departemen_id' => [
                Rule::requiredIf(fn () => $request->input('role') === User::ROLE_ADMIN),
                'nullable',
                'string',
            ],
            'allowed_menus' => ['nullable', 'array'],
            'allowed_menus.*' => ['string', Rule::in(User::DEPARTEMEN_MENUS)],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $depId = $validated['global_departemen_id'] ?: null;
        if ($depId && !GlobalDepartemen::where('global_departemen_id', $depId)->exists()) {
            return back()->withErrors(['global_departemen_id' => 'Departemen tidak valid.']);
        }

        $isSuper = $validated['role'] === User::ROLE_SUPERADMIN;

        $user = User::create([
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'global_departemen_id' => $depId,
            'allowed_menus' => $isSuper ? null : ($validated['allowed_menus'] ?? User::DEPARTEMEN_MENUS),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        return back()->with('success', "Akun {$user->roleLabel()} '{$user->name}' berhasil dibuat.");
    }

    public function update(Request $request, int $id)
    {
        $target = User::findOrFail($id);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => [
                'required',
                'email',
                'max:150',
                Rule::unique(User::class, 'email')->ignore($target->auth_users_id, 'auth_users_id'),
            ],
            'password' => ['nullable', 'string', 'min:6', 'max:100'],
            'role' => ['required', Rule::in([User::ROLE_SUPERADMIN, User::ROLE_ADMIN])],
            'global_departemen_id' => [
                Rule::requiredIf(fn () => $request->input('role') === User::ROLE_ADMIN),
                'nullable',
                'string',
            ],
            'allowed_menus' => ['nullable', 'array'],
            'allowed_menus.*' => ['string', Rule::in(User::DEPARTEMEN_MENUS)],
            'is_active' => ['nullable', 'boolean'],
        ]);

        // Prevent demoting or deactivating the last active Super Admin
        $willBeInactiveOrDemoted = ($validated['role'] !== User::ROLE_SUPERADMIN)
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

        $isSuper = $validated['role'] === User::ROLE_SUPERADMIN;

        $updateData = [
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'role' => $validated['role'],
            'global_departemen_id' => $validated['global_departemen_id'] ?: $target->global_departemen_id,
            'allowed_menus' => $isSuper ? null : ($validated['allowed_menus'] ?? User::DEPARTEMEN_MENUS),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $target->is_active,
        ];

        if (!empty($validated['password'])) {
            $updateData['password'] = Hash::make($validated['password']);
        }

        $target->update($updateData);

        return back()->with('success', "Akun '{$target->name}' berhasil diperbarui.");
    }

    public function destroy(Request $request, int $id)
    {
        $target = User::findOrFail($id);

        if ($request->user()?->auth_users_id === $target->auth_users_id) {
            return back()->with('error', 'Anda tidak dapat menghapus akun Anda sendiri.');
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

        return back()->with('success', "Akun '{$name}' berhasil dihapus.");
    }
}
