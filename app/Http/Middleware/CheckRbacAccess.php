<?php

namespace App\Http\Middleware;

use App\Services\DepartemenContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class CheckRbacAccess
{
    /**
     * Enforce role-based access control:
     *  - rbac:superadmin        -> Super Admin only (global / cross-departemen routes)
     *  - rbac:menu,<menuKey>    -> Allowed for Super Admin or Admin Departemen with access to <menuKey>
     */
    public function handle(Request $request, Closure $next, string $rule, ?string $menuKey = null): Response
    {
        $user = $request->user();

        if (!$user) {
            return redirect('/signin');
        }

        if ($user->is_active === false) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            return redirect('/signin')->withErrors([
                'email' => 'Akun Anda telah dinonaktifkan oleh Super Admin.',
            ]);
        }

        // Non-superadmin users must ALWAYS operate strictly within their own departemen
        if (!$user->isSuperAdmin()) {
            if (empty($user->global_departemen_id)) {
                abort(403, 'Akun Admin Anda belum ditugaskan ke departemen mana pun.');
            }
            app(DepartemenContext::class)->setCurrent($user->global_departemen_id);
        }

        if ($rule === 'superadmin') {
            if (!$user->isSuperAdmin()) {
                abort(403, 'Akses ditolak: Halaman ini khusus untuk Super Admin.');
            }
            return $next($request);
        }

        if ($rule === 'menu' && $menuKey) {
            if (!$user->canAccessMenu($menuKey)) {
                abort(403, "Akses ditolak: Role Anda tidak memiliki izin untuk mengakses menu '{$menuKey}'.");
            }
            return $next($request);
        }

        return $next($request);
    }
}
