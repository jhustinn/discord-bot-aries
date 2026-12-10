<?php

namespace App\Http\Middleware;

use App\Models\Notification;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default on every Inertia response.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $notifications = [];
        $unreadCount = 0;

        if ($user) {
            $notifications = Notification::orderBy('created_at', 'desc')
                ->limit(30)
                ->get()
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
        }

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->auth_users_id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'avatar' => $user->avatar,
                    'discord_users_id' => $user->discord_users_id,
                    'role' => 'Superadmin',
                ] : null,
            ],
            'notifications' => [
                'items' => $notifications,
                'unread_count' => $unreadCount,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }
}
