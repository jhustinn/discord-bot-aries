<?php

namespace App\Http\Middleware;

use App\Services\AuditLogger;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RecordAuditActivity
{
    private const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

    private const SKIP_PATHS = [
        'locale',
        'signin',
        'logout',
        'tickets/logs/clear',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        try {
            if (!in_array($request->method(), self::WRITE_METHODS, true)) {
                return $response;
            }

            $user = $request->user();
            if (!$user) {
                return $response;
            }

            if ($request->attributes->get('_audit_logged')) {
                return $response;
            }

            $path = trim($request->path(), '/');
            if (in_array($path, self::SKIP_PATHS, true) || str_starts_with($path, 'tickets/logs/')) {
                return $response;
            }

            $segments = array_values(array_filter(explode('/', $path)));
            $category = $this->resolveCategory($segments);
            $action = $this->resolveAction($request, $segments);

            $hasFlashError = $request->hasSession() && (
                $request->session()->has('error') || $request->session()->has('errors')
            );
            $status = ($response->getStatusCode() >= 400 || $hasFlashError) ? 'failed' : 'success';

            $details = [
                'http_status' => $response->getStatusCode(),
                'input' => AuditLogger::sanitize($request->except(['_token', '_method'])),
            ];

            if ($request->hasSession()) {
                $flashSuccess = $request->session()->get('success');
                $flashError = $request->session()->get('error');
                if (is_string($flashSuccess) && $flashSuccess !== '') {
                    $details['flash_success'] = mb_substr($flashSuccess, 0, 500);
                }
                if (is_string($flashError) && $flashError !== '') {
                    $details['flash_error'] = mb_substr($flashError, 0, 500);
                }
            }

            $routeParams = $request->route()?->parameters() ?? [];
            $targetId = null;
            if (!empty($routeParams)) {
                $firstVal = reset($routeParams);
                $targetId = is_scalar($firstVal) ? (string) $firstVal : null;
            }

            AuditLogger::record([
                'action' => $action,
                'action_category' => $category,
                'user_id' => (string) $user->auth_users_id,
                'username' => (string) $user->name,
                'target_id' => $targetId,
                'target_type' => $this->resolveTargetType($segments),
                'target_name' => $request->input('name')
                    ?? $request->input('player_name')
                    ?? $request->input('title')
                    ?? $request->input('label')
                    ?? $targetId,
                'details' => $details,
                'status' => $status,
                'source' => 'web_panel',
            ]);
        } catch (\Throwable) {
            // Never interfere with the HTTP response
        }

        return $response;
    }

    /**
     * @param  string[]  $segments
     */
    private function resolveCategory(array $segments): string
    {
        $first = strtolower($segments[0] ?? '');
        $second = strtolower($segments[1] ?? '');

        if ($first === 'discord' && $second === 'members') {
            return 'MODERATION';
        }
        if ($first === 'discord' && $second === 'hooks') {
            return 'BOT';
        }

        return match ($first) {
            'tickets' => 'TICKETS',
            'channels' => 'DISCORD',
            'roles' => 'ROLES',
            'users' => 'USERS',
            'bot-monitor' => 'BOT',
            'members', 'ships', 'records', 'teams', 'wars', 'seasons' => 'CLAN',
            'departemen', 'subscriptions', 'billing', 'settings' => 'SYSTEM',
            default => 'SYSTEM',
        };
    }

    /**
     * @param  string[]  $segments
     */
    private function resolveAction(Request $request, array $segments): string
    {
        $routeName = $request->route()?->getName();
        if (is_string($routeName) && $routeName !== '') {
            $normalized = strtoupper(preg_replace('/[^a-zA-Z0-9]+/', '_', $routeName) ?? $routeName);
            $normalized = trim($normalized, '_');
            if ($normalized !== '') {
                return $normalized;
            }
        }

        $clean = [];
        foreach ($segments as $seg) {
            // Skip numeric/UUID/snowflake IDs in action label
            if (preg_match('/^\d{1,22}$/', $seg) || preg_match('/^[0-9a-f]{8}-[0-9a-f-]{27}$/i', $seg)) {
                continue;
            }
            $clean[] = strtoupper(preg_replace('/[^a-zA-Z0-9]+/', '_', $seg) ?? $seg);
        }

        $verb = match ($request->method()) {
            'POST' => 'CREATE',
            'PUT', 'PATCH' => 'UPDATE',
            'DELETE' => 'DELETE',
            default => $request->method(),
        };

        $slug = implode('_', array_filter($clean));
        return $slug !== '' ? "{$slug}_{$verb}" : "HTTP_{$verb}";
    }

    /**
     * @param  string[]  $segments
     */
    private function resolveTargetType(array $segments): string
    {
        $first = strtolower($segments[0] ?? 'system');
        $second = strtolower($segments[1] ?? '');

        if ($first === 'discord' && $second === 'members') {
            return 'member';
        }
        if ($first === 'discord' && $second === 'hooks') {
            return 'hook';
        }

        return match ($first) {
            'tickets' => 'ticket',
            'channels' => 'channel',
            'roles' => 'role',
            'users' => 'user',
            'bot-monitor' => 'bot',
            'members' => 'player',
            'ships' => 'ship',
            'records' => 'record',
            'teams' => 'team',
            'wars' => 'war',
            'seasons' => 'season',
            'departemen' => 'departemen',
            'subscriptions', 'billing' => 'subscription',
            'settings' => 'settings',
            default => $first ?: 'system',
        };
    }
}
