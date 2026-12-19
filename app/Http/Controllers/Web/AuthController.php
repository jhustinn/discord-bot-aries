<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\DepartemenContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;

class AuthController extends Controller
{
    public function showLogin()
    {
        return Inertia::render('Auth/SignIn');
    }

    public function login(Request $request, DepartemenContext $depContext)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        // Ensure default Super Admin account exists for first-time setup
        if (!User::where('email', 'admin@aries.com')->exists()) {
            User::create([
                'name' => 'ARIES Super Administrator',
                'email' => 'admin@aries.com',
                'password' => Hash::make('admin123'),
                'role' => User::ROLE_SUPERADMIN,
                'is_active' => true,
            ]);
        }

        if (Auth::attempt($credentials, $request->boolean('remember'))) {
            /** @var User $user */
            $user = Auth::user();

            if ($user->is_active === false) {
                AuditLogger::record([
                    'action' => 'AUTH_LOGIN_FAILED',
                    'action_category' => 'AUTH',
                    'user_id' => (string) $user->auth_users_id,
                    'username' => (string) $user->name,
                    'target_id' => (string) $user->auth_users_id,
                    'target_type' => 'user',
                    'target_name' => $user->email,
                    'details' => [
                        'attempted_email' => $credentials['email'],
                        'reason' => 'account_deactivated',
                    ],
                    'status' => 'failed',
                    'source' => 'web_panel',
                    'global_departemen_id' => $user->global_departemen_id,
                ]);
                Auth::logout();
                return back()->withErrors([
                    'email' => 'Akun Anda nonaktif. Hubungi Super Admin.',
                ])->onlyInput('email');
            }

            $request->session()->regenerate();

            if ($user->global_departemen_id) {
                session(['active_departemen_id' => $user->global_departemen_id]);
                $depContext->setCurrent($user->global_departemen_id);
            }

            AuditLogger::record([
                'action' => 'AUTH_LOGIN',
                'action_category' => 'AUTH',
                'user_id' => (string) $user->auth_users_id,
                'username' => (string) $user->name,
                'target_id' => (string) $user->auth_users_id,
                'target_type' => 'user',
                'target_name' => $user->email,
                'details' => [
                    'email' => $user->email,
                    'remember' => $request->boolean('remember'),
                ],
                'status' => 'success',
                'source' => 'web_panel',
                'global_departemen_id' => $user->global_departemen_id,
            ]);

            return redirect()->intended('/')->with('success', "Welcome back, {$user->name} ({$user->roleLabel()})!");
        }

        AuditLogger::record([
            'action' => 'AUTH_LOGIN_FAILED',
            'action_category' => 'AUTH',
            'user_id' => 'guest',
            'username' => $credentials['email'],
            'target_type' => 'user',
            'target_name' => $credentials['email'],
            'details' => [
                'attempted_email' => $credentials['email'],
                'reason' => 'invalid_credentials',
            ],
            'status' => 'failed',
            'source' => 'web_panel',
        ]);

        return back()->withErrors([
            'email' => 'Invalid email or password.',
        ])->onlyInput('email');
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            AuditLogger::record([
                'action' => 'AUTH_LOGOUT',
                'action_category' => 'AUTH',
                'user_id' => (string) $user->auth_users_id,
                'username' => (string) $user->name,
                'target_id' => (string) $user->auth_users_id,
                'target_type' => 'user',
                'target_name' => $user->email,
                'status' => 'success',
                'source' => 'web_panel',
                'global_departemen_id' => $user->global_departemen_id,
            ]);
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/signin');
    }
}
