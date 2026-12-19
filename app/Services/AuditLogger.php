<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;

class AuditLogger
{
    private const SENSITIVE_KEY_PATTERN = '/password|secret|token|api_key|server_key|client_key|authorization|cookie/i';

    /**
     * Record a rich audit log entry safely (never throws or breaks the caller).
     *
     * @param  array<string, mixed>  $payload
     */
    public static function record(array $payload): ?AuditLog
    {
        try {
            $request = (app()->bound('request') && (!app()->runningInConsole() || app()->runningUnitTests()))
                ? request()
                : null;
            $authUser = null;
            try {
                $authUser = Auth::user();
            } catch (\Throwable) {
                $authUser = null;
            }

            $rawDetails = is_array($payload['details'] ?? null) ? $payload['details'] : [];
            $source = (string) ($payload['source'] ?? $rawDetails['source'] ?? ($request ? 'web_panel' : 'system'));

            $enriched = $rawDetails;
            $enriched['source'] = $source;

            if ($request && $source === 'web_panel') {
                $request->attributes->set('_audit_logged', true);
                $enriched['ip_address'] ??= $request->ip();
                $enriched['http_method'] ??= $request->method();
                $enriched['request_path'] ??= '/' . ltrim($request->path(), '/');
                $enriched['user_agent'] ??= mb_substr((string) $request->userAgent(), 0, 250);
            } elseif ($request && $source !== 'discord_server' && !isset($enriched['ip_address'])) {
                $enriched['ip_address'] = $request->ip();
            }

            if ($authUser && $source === 'web_panel') {
                $enriched['actor_email'] ??= $authUser->email;
                if (method_exists($authUser, 'roleLabel')) {
                    $enriched['actor_role'] ??= $authUser->roleLabel();
                }
            }

            $sanitizedDetails = self::sanitize($enriched);

            $userId = array_key_exists('user_id', $payload) && $payload['user_id'] !== null && $payload['user_id'] !== ''
                ? (string) $payload['user_id']
                : ($authUser ? (string) $authUser->auth_users_id : 'system');

            $username = array_key_exists('username', $payload) && $payload['username'] !== null && $payload['username'] !== ''
                ? (string) $payload['username']
                : ($authUser ? (string) $authUser->name : 'System');

            $depId = $payload['global_departemen_id'] ?? null;
            if (!$depId) {
                try {
                    $depId = app(DepartemenContext::class)->currentId();
                } catch (\Throwable) {
                    $depId = null;
                }
            }

            $status = strtolower((string) ($payload['status'] ?? 'success'));
            if (!in_array($status, ['success', 'warning', 'failed'], true)) {
                $status = 'success';
            }

            $attributes = [
                'global_departemen_id' => $depId,
                'action' => strtoupper(trim((string) ($payload['action'] ?? 'SYSTEM_ACTION'))),
                'action_category' => strtoupper(trim((string) ($payload['action_category'] ?? 'SYSTEM'))),
                'user_id' => $userId,
                'username' => mb_substr($username, 0, 255),
                'target_id' => isset($payload['target_id']) && $payload['target_id'] !== '' ? (string) $payload['target_id'] : null,
                'target_type' => isset($payload['target_type']) && $payload['target_type'] !== '' ? (string) $payload['target_type'] : null,
                'target_name' => isset($payload['target_name']) && $payload['target_name'] !== '' ? mb_substr((string) $payload['target_name'], 0, 255) : null,
                'details' => $sanitizedDetails,
                'old_value' => self::stringifyValue($payload['old_value'] ?? null),
                'new_value' => self::stringifyValue($payload['new_value'] ?? null),
                'status' => $status,
            ];

            if (!empty($payload['created_at'])) {
                $attributes['created_at'] = $payload['created_at'];
            }

            return AuditLog::withoutGlobalScope('departemen')->create($attributes);
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Recursively sanitize sensitive keys, UploadedFiles, and oversized strings.
     */
    public static function sanitize(mixed $value, ?string $key = null): mixed
    {
        if ($key !== null && preg_match(self::SENSITIVE_KEY_PATTERN, $key)) {
            return '***REDACTED***';
        }

        if ($value instanceof UploadedFile) {
            return [
                'filename' => $value->getClientOriginalName(),
                'size_bytes' => $value->getSize(),
                'mime' => $value->getClientMimeType(),
            ];
        }

        if (is_array($value)) {
            $clean = [];
            foreach ($value as $k => $v) {
                $clean[$k] = self::sanitize($v, is_string($k) ? $k : null);
            }
            return $clean;
        }

        if (is_string($value) && mb_strlen($value) > 1000) {
            return mb_substr($value, 0, 1000) . '… [truncated]';
        }

        if (is_scalar($value) || $value === null) {
            return $value;
        }

        if ($value instanceof \JsonSerializable) {
            return self::sanitize($value->jsonSerialize(), $key);
        }

        return (string) $value;
    }

    private static function stringifyValue(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (is_string($value)) {
            return mb_strlen($value) > 10000 ? mb_substr($value, 0, 10000) . '… [truncated]' : $value;
        }

        if (is_array($value) || is_object($value)) {
            $arr = json_decode(json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}', true);
            $sanitized = is_array($arr) ? self::sanitize($arr) : $value;
            return json_encode($sanitized, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: null;
        }

        return (string) $value;
    }
}
