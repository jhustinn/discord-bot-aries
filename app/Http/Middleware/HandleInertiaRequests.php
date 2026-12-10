<?php

namespace App\Http\Middleware;

use App\Models\GlobalDepartemen;
use App\Models\Notification;
use App\Services\DepartemenContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        if ($user) {
            // Preload rbacRole once per request so isSuperAdmin / roleLabel / effectiveMenus never re-query
            $user->loadMissing('rbacRole');
        }

        return [
            ...parent::share($request),
            'locale' => app()->getLocale(),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->auth_users_id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'avatar' => $user->avatar,
                    'discord_users_id' => $user->discord_users_id,
                    'global_departemen_id' => $user->global_departemen_id,
                    'role' => $user->role,
                    'role_label' => $user->roleLabel(),
                    'is_superadmin' => $user->isSuperAdmin(),
                    'allowed_menus' => $user->effectiveMenus(),
                ] : null,
            ],
            'departemen' => function () use ($user) {
                if (!$user) {
                    return [
                        'can_switch' => false,
                        'current' => null,
                        'list' => [],
                    ];
                }

                $depContext = app(DepartemenContext::class);
                $currentDep = $depContext->current();
                $departemenList = [];

                if ($user->isSuperAdmin()) {
                    $fetchList = fn () => GlobalDepartemen::where('is_active', true)
                        ->orderBy('is_default', 'desc')
                        ->orderBy('name')
                        ->get(['global_departemen_id', 'code', 'name', 'slug', 'clan_tag', 'is_default'])
                        ->map(fn ($d) => [
                            'global_departemen_id' => $d->global_departemen_id,
                            'code' => $d->code,
                            'name' => $d->name,
                            'slug' => $d->slug,
                            'clan_tag' => $d->clan_tag,
                            'is_default' => (bool) $d->is_default,
                        ])
                        ->values()
                        ->toArray();

                    $departemenList = app()->runningUnitTests()
                        ? $fetchList()
                        : Cache::remember('inertia_departemen_list', 60, $fetchList);
                } elseif ($currentDep) {
                    $departemenList = [[
                        'global_departemen_id' => $currentDep->global_departemen_id,
                        'code' => $currentDep->code,
                        'name' => $currentDep->name,
                        'slug' => $currentDep->slug,
                        'clan_tag' => $currentDep->clan_tag,
                        'is_default' => (bool) $currentDep->is_default,
                    ]];
                }

                return [
                    'can_switch' => $user->isSuperAdmin(),
                    'current' => $currentDep ? [
                        'global_departemen_id' => $currentDep->global_departemen_id,
                        'code' => $currentDep->code,
                        'name' => $currentDep->name,
                        'slug' => $currentDep->slug,
                        'clan_tag' => $currentDep->clan_tag,
                        'is_default' => (bool) $currentDep->is_default,
                    ] : null,
                    'list' => $departemenList,
                ];
            },
            'notifications' => function () use ($user) {
                if (!$user) {
                    return ['items' => [], 'unread_count' => 0];
                }

                $depId = app(DepartemenContext::class)->currentId() ?? 'default';
                $fetchNotifs = function () {
                    $items = Notification::orderBy('created_at', 'desc')
                        ->limit(30)
                        ->get([
                            'system_notifications_id',
                            'type',
                            'title',
                            'message',
                            'link',
                            'icon',
                            'is_read',
                            'meta',
                            'created_at',
                        ])
                        ->map(fn ($n) => [
                            'id' => $n->system_notifications_id,
                            'type' => $n->type,
                            'title' => $n->title,
                            'message' => $n->message,
                            'link' => $n->link,
                            'icon' => $n->icon,
                            'is_read' => (bool) $n->is_read,
                            'meta' => $n->meta,
                            'created_at' => $n->created_at?->toIso8601String(),
                        ])
                        ->toArray();

                    $unreadCount = Notification::where('is_read', false)->count();

                    return [
                        'items' => $items,
                        'unread_count' => $unreadCount,
                    ];
                };

                return app()->runningUnitTests()
                    ? $fetchNotifs()
                    : Cache::remember("inertia_notifs_{$depId}", 15, $fetchNotifs);
            },
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }
}
