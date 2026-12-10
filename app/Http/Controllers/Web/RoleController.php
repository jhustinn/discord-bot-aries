<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DiscordUser;
use App\Models\RbacPermission;
use App\Models\RbacRole;
use App\Models\RbacUserRole;
use App\Models\VerifiedPlayer;
use App\Services\Discord\DiscordRestService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class RoleController extends Controller
{
    public function index(
        Request $request,
        DiscordRestService $discord,
        \App\Services\Discord\BotConfigService $botConfig
    ) {
        $servers = $botConfig->activeServersForSelector($discord);
        $requestedGuild = (string) $request->query('guild', '');
        $activeGuildId = $botConfig->resolveSelectedGuildId($requestedGuild !== '' ? $requestedGuild : null, $discord);

        $roles = RbacRole::with('permissions')
            ->withCount(['permissions', 'userRoles'])
            ->orderBy('is_system', 'desc')
            ->orderBy('role_name')
            ->get()
            ->map(fn ($r) => [
                'role_id' => $r->auth_roles_id,
                'role_name' => $r->role_name,
                'role_slug' => $r->role_slug,
                'description' => $r->description,
                'is_system' => (bool) $r->is_system,
                'is_active' => (bool) $r->is_active,
                'discord_role_id' => $r->discord_role_id,
                'discord_role_name' => $r->discord_role_name,
                'color' => $r->color ?: '#4F46E5',
                'icon' => $r->icon ?: '🛡️',
                'members_count' => (int) $r->user_roles_count,
                'permissions_count' => (int) $r->permissions_count,
                'permission_ids' => $r->permissions->pluck('auth_permissions_id')->values()->toArray(),
            ]);

        $permissions = RbacPermission::orderBy('category')
            ->orderBy('permission_name')
            ->get()
            ->map(fn ($p) => [
                'permission_id' => $p->auth_permissions_id,
                'permission_name' => $p->permission_name,
                'permission_slug' => $p->permission_slug,
                'category' => $p->category,
                'description' => $p->description,
            ]);

        $playersByDiscord = VerifiedPlayer::whereNotNull('discord_users_id')
            ->get()
            ->keyBy('discord_users_id');

        $userAssignments = RbacUserRole::with('role')
            ->orderBy('assigned_at', 'desc')
            ->get()
            ->map(function ($ur) use ($playersByDiscord) {
                $p = $playersByDiscord->get($ur->discord_users_id);
                return [
                    'id' => $ur->auth_user_roles_id,
                    'user_id' => $ur->discord_users_id,
                    'player_name' => $p?->player_name ?? $ur->discord_users_id,
                    'player_id' => $p?->verification_players_id,
                    'player_level' => $p?->player_level,
                    'role_id' => $ur->auth_roles_id,
                    'role' => $ur->role ? [
                        'role_id' => $ur->role->auth_roles_id,
                        'role_name' => $ur->role->role_name,
                        'role_slug' => $ur->role->role_slug,
                        'color' => $ur->role->color ?: '#4F46E5',
                        'icon' => $ur->role->icon ?: '🛡️',
                        'is_system' => (bool) $ur->role->is_system,
                    ] : null,
                    'assigned_by' => $ur->assigned_by ?? 'Admin',
                    'assigned_at' => $ur->assigned_at?->toIso8601String(),
                ];
            });

        $verifiedPlayers = VerifiedPlayer::orderBy('player_name')
            ->get()
            ->map(fn ($p) => [
                'player_id' => $p->verification_players_id,
                'discord_user_id' => $p->discord_users_id,
                'player_name' => $p->player_name,
                'player_level' => $p->player_level,
                'clan_tag' => $p->clan_tag,
            ]);

        $linkedRolesCount = $roles->whereNotNull('discord_role_id')->count();
        $unlinkedRolesCount = $roles->whereNull('discord_role_id')->count();
        $fallbackGuildName = collect($servers)->firstWhere('id', $activeGuildId)['name'] ?? null;

        return Inertia::render('Roles/Index', [
            'servers' => $servers,
            'activeGuildId' => $activeGuildId,
            'roles' => $roles,
            'permissions' => $permissions,
            'userAssignments' => $userAssignments,
            'verifiedPlayers' => $verifiedPlayers,
            'discordRoles' => Inertia::defer(fn () => collect($activeGuildId ? $discord->getRoles($activeGuildId) : [])
                ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone')
                ->values()
                ->toArray(), 'discord_sync'),
            'discordMembers' => Inertia::defer(fn () => $activeGuildId ? $discord->getAllMembers($activeGuildId) : [], 'discord_sync'),
            'discordSyncStatus' => Inertia::defer(function () use ($discord, $activeGuildId, $fallbackGuildName, $linkedRolesCount, $unlinkedRolesCount) {
                $guild = $activeGuildId ? $discord->getGuild($activeGuildId) : null;
                $discordRoles = collect($activeGuildId ? $discord->getRoles($activeGuildId) : [])
                    ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone')
                    ->values()
                    ->toArray();

                return [
                    'configured' => $discord->isConfigured(),
                    'guildName' => $guild['name'] ?? $fallbackGuildName,
                    'guildId' => $activeGuildId,
                    'serverRolesCount' => count(array_filter($discordRoles, fn ($r) => empty($r['managed']))),
                    'linkedRolesCount' => $linkedRolesCount,
                    'unlinkedRolesCount' => $unlinkedRolesCount,
                    'error' => $discord->getLastError(),
                ];
            }, 'discord_sync'),
        ]);
    }

    public function syncDiscord(Request $request, DiscordRestService $discord)
    {
        if (!$discord->isConfigured()) {
            return back()->with('error', 'Discord Bot Token belum dikonfigurasi. Atur token terlebih dahulu di halaman Bot Studio & Monitor.');
        }

        $requestedGuild = (string) $request->input('guild_id', '');
        $guildId = \App\Services\Discord\BotConfigService::isValidSnowflake($requestedGuild)
            ? trim($requestedGuild)
            : $discord->getGuildId();
        if (!$guildId) {
            return back()->with('error', $discord->getLastError() ?: 'Server (Guild) ID Discord belum terdeteksi. Pastikan bot sudah di-invite ke server.');
        }

        $allServerRoles = $discord->getRoles($guildId, true);
        if (empty($allServerRoles) && $discord->getLastError()) {
            return back()->with('error', $discord->getLastError());
        }

        $validDiscordRoleIds = collect($allServerRoles)->pluck('id')->all();
        $discordRoles = collect($allServerRoles)
            ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone' && empty($r['managed']))
            ->values();

        $createdWeb = 0;
        $updatedWeb = 0;
        $createdDiscord = 0;
        $syncedMembers = 0;
        $removedStaleAssignments = 0;
        $warnings = [];

        try {
            // 1. Clean up stale discord_role_id links whose roles were deleted on Discord
            foreach (RbacRole::whereNotNull('discord_role_id')->get() as $linkedRole) {
                if (!in_array((string) $linkedRole->discord_role_id, $validDiscordRoleIds, true)) {
                    $linkedRole->update([
                        'discord_role_id' => null,
                        'discord_role_name' => null,
                    ]);
                }
            }

            // 2. Pull Discord roles into Web RBAC (grouped WHERE so BelongsToDepartemen scope is preserved!)
            foreach ($discordRoles as $dr) {
                $existing = RbacRole::where(function ($q) use ($dr) {
                    $q->where('discord_role_id', $dr['id'])
                        ->orWhereRaw('LOWER(role_name) = ?', [strtolower($dr['name'])]);
                })->first();

                if ($existing) {
                    $updates = [
                        'discord_role_id' => $dr['id'],
                        'discord_role_name' => $dr['name'],
                        'color' => ($dr['color'] ?? '#99AAB5') !== '#99AAB5'
                            ? $dr['color']
                            : ($existing->color ?: '#4F46E5'),
                    ];
                    if (!$existing->is_system && $existing->role_name !== $dr['name']) {
                        $updates['role_name'] = $dr['name'];
                    }
                    $existing->update($updates);
                    $updatedWeb++;
                } else {
                    $slug = Str::slug($dr['name'], '_');
                    if ($slug === '') {
                        $slug = 'discord_role_' . substr((string) $dr['id'], -6);
                    }
                    $baseSlug = $slug;
                    $suffix = 1;
                    while (RbacRole::where('role_slug', $slug)->exists()) {
                        $slug = $baseSlug . '_' . ($suffix === 1 ? substr((string) $dr['id'], -4) : $suffix);
                        $suffix++;
                    }

                    RbacRole::create([
                        'role_name' => $dr['name'],
                        'role_slug' => $slug,
                        'description' => "Synced from Discord role @{$dr['name']}",
                        'is_system' => false,
                        'is_active' => true,
                        'discord_role_id' => $dr['id'],
                        'discord_role_name' => $dr['name'],
                        'color' => ($dr['color'] ?? '#99AAB5') !== '#99AAB5' ? $dr['color'] : '#4F46E5',
                        'icon' => '🛡️',
                    ]);
                    $createdWeb++;
                }
            }

            // 3. Push unlinked Web RBAC roles to Discord
            foreach (RbacRole::whereNull('discord_role_id')->get() as $webRole) {
                $newDiscordRole = $discord->createRole([
                    'name' => $webRole->role_name,
                    'color' => $webRole->color ?: '#4F46E5',
                ], $guildId);

                if ($newDiscordRole) {
                    $webRole->update([
                        'discord_role_id' => $newDiscordRole['id'],
                        'discord_role_name' => $newDiscordRole['name'],
                    ]);
                    $createdDiscord++;
                } elseif ($discord->getLastError()) {
                    $warnings[] = $discord->getLastError();
                    // Stop pushing further roles if bot clearly lacks Manage Roles permission (403)
                    if (str_contains($discord->getLastError(), 'Missing Permissions') || str_contains($discord->getLastError(), '403')) {
                        break;
                    }
                }
            }

            // 4. Sync member role assignments from Discord (two-way aware)
            $rolesByDiscordId = RbacRole::whereNotNull('discord_role_id')->get()->keyBy('discord_role_id');
            $members = $discord->getAllMembers($guildId);
            if (empty($members) && $discord->getLastError()) {
                $warnings[] = $discord->getLastError();
            }

            foreach ($members as $member) {
                if (!empty($member['isBot'])) {
                    continue;
                }
                $memberId = (string) ($member['id'] ?? '');
                if ($memberId === '') {
                    continue;
                }

                DiscordUser::updateOrCreate(
                    ['discord_users_id' => $memberId],
                    [
                        'username' => $member['username'] ?? $member['displayName'] ?? $memberId,
                        'global_name' => $member['displayName'] ?? null,
                        'avatar' => $member['avatar'] ?? null,
                        'is_bot' => false,
                    ]
                );

                $memberActiveRoleIds = [];
                foreach (($member['roles'] ?? []) as $mr) {
                    $rbacRole = $rolesByDiscordId->get((string) ($mr['id'] ?? ''));
                    if ($rbacRole) {
                        $memberActiveRoleIds[] = $rbacRole->auth_roles_id;
                        $assignment = RbacUserRole::firstOrCreate(
                            ['discord_users_id' => $memberId, 'auth_roles_id' => $rbacRole->auth_roles_id],
                            ['assigned_by' => 'Discord Sync', 'assigned_at' => now()]
                        );
                        if ($assignment->wasRecentlyCreated) {
                            $syncedMembers++;
                        }
                    }
                }

                // Prune stale Discord-synced assignments that were removed in Discord
                $staleQuery = RbacUserRole::where('discord_users_id', $memberId)
                    ->where('assigned_by', 'Discord Sync');
                if (!empty($memberActiveRoleIds)) {
                    $staleQuery->whereNotIn('auth_roles_id', $memberActiveRoleIds);
                }
                $removedStaleAssignments += $staleQuery->delete();
            }

            AuditLog::create([
                'action' => 'RBAC_SYNC_DISCORD',
                'action_category' => 'RBAC',
                'user_id' => (string) ($request->user()?->auth_users_id ?? 'admin'),
                'username' => $request->user()?->name ?? 'Admin',
                'details' => compact('createdWeb', 'updatedWeb', 'createdDiscord', 'syncedMembers', 'removedStaleAssignments', 'warnings'),
                'status' => empty($warnings) ? 'success' : 'warning',
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('RoleController::syncDiscord failed', ['error' => $e->getMessage()]);
            return back()->with('error', 'Gagal sinkronisasi Discord Roles: ' . $e->getMessage());
        }

        $summary = "Sync Discord Roles selesai! +{$createdWeb} role web baru, {$updatedWeb} diperbarui, +{$createdDiscord} role dibuat di Discord, +{$syncedMembers} member role tersinkron"
            . ($removedStaleAssignments > 0 ? ", -{$removedStaleAssignments} role lama dihapus." : '.');

        if (!empty($warnings)) {
            return back()->with('error', $summary . ' Peringatan: ' . implode(' | ', array_unique($warnings)));
        }

        return back()->with('success', $summary);
    }

    public function store(Request $request, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'role_name' => ['required', 'string', 'max:100'],
            'role_slug' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:500'],
            'color' => ['nullable', 'string', 'max:20'],
            'icon' => ['nullable', 'string', 'max:16'],
            'discord_role_id' => ['nullable', 'string'],
            'discord_role_name' => ['nullable', 'string'],
            'permission_ids' => ['nullable', 'array'],
        ]);

        $slug = !empty($validated['role_slug'])
            ? Str::slug($validated['role_slug'], '_')
            : Str::slug($validated['role_name'], '_');

        if (RbacRole::where('role_slug', $slug)->exists()) {
            return back()->withErrors(['role_name' => "Role slug '{$slug}' already exists."]);
        }

        $discordRoleId = $validated['discord_role_id'] ?? null;
        $discordRoleName = $validated['discord_role_name'] ?? null;

        if (!$discordRoleId && $discord->isConfigured()) {
            $created = $discord->createRole([
                'name' => $validated['role_name'],
                'color' => $validated['color'] ?? '#4F46E5',
            ]);
            if ($created) {
                $discordRoleId = $created['id'];
                $discordRoleName = $created['name'];
            }
        }

        $role = RbacRole::create([
            'role_name' => $validated['role_name'],
            'role_slug' => $slug,
            'description' => $validated['description'] ?? null,
            'color' => $validated['color'] ?? '#4F46E5',
            'icon' => $validated['icon'] ?? '🛡️',
            'discord_role_id' => $discordRoleId,
            'discord_role_name' => $discordRoleName,
            'is_system' => false,
            'is_active' => true,
        ]);

        if (!empty($validated['permission_ids'])) {
            $syncData = [];
            foreach ($validated['permission_ids'] as $pid) {
                $syncData[$pid] = [
                    'auth_role_permissions_id' => (string) Str::uuid(),
                    'global_departemen_id' => $role->global_departemen_id,
                ];
            }
            $role->permissions()->sync($syncData);
        }

        return back()->with('success', "Role '{$role->role_name}' created and synced with Discord.");
    }

    public function update(Request $request, string $id, DiscordRestService $discord)
    {
        $role = RbacRole::findOrFail($id);
        $validated = $request->validate([
            'role_name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:500'],
            'color' => ['nullable', 'string', 'max:20'],
            'icon' => ['nullable', 'string', 'max:16'],
            'discord_role_id' => ['nullable', 'string'],
            'discord_role_name' => ['nullable', 'string'],
        ]);

        $role->update($validated);

        if ($role->discord_role_id && $discord->isConfigured()) {
            $discord->updateRole($role->discord_role_id, [
                'name' => $role->role_name,
                'color' => $role->color,
            ]);
        }

        return back()->with('success', "Role '{$role->role_name}' updated.");
    }

    public function destroy(string $id, DiscordRestService $discord)
    {
        $role = RbacRole::findOrFail($id);
        if ($role->is_system) {
            return back()->with('error', 'System roles cannot be deleted.');
        }

        if ($role->discord_role_id && $discord->isConfigured()) {
            $discord->deleteRole($role->discord_role_id);
        }

        $role->permissions()->detach();
        RbacUserRole::where('auth_roles_id', $role->auth_roles_id)->delete();
        $name = $role->role_name;
        $role->delete();

        return back()->with('success', "Role '{$name}' deleted.");
    }

    public function syncPermissions(Request $request, string $id)
    {
        $role = RbacRole::findOrFail($id);
        $validated = $request->validate([
            'permission_ids' => ['array'],
            'permission_ids.*' => ['string'],
        ]);

        $syncData = [];
        foreach (($validated['permission_ids'] ?? []) as $pid) {
            $syncData[$pid] = [
                'auth_role_permissions_id' => (string) Str::uuid(),
                'global_departemen_id' => $role->global_departemen_id,
            ];
        }
        $role->permissions()->sync($syncData);

        return back()->with('success', "Permissions updated for '{$role->role_name}'.");
    }

    public function assignUserRoles(Request $request, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'user_id' => ['required', 'string'],
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['string'],
        ]);

        $userId = $validated['user_id'];
        $assignedBy = $request->user()?->name ?? 'Admin';
        $count = 0;

        DiscordUser::firstOrCreate(
            ['discord_users_id' => $userId],
            ['username' => $userId, 'is_verified' => false]
        );

        foreach ($validated['role_ids'] as $roleId) {
            $role = RbacRole::find($roleId);
            if (!$role) {
                continue;
            }

            RbacUserRole::firstOrCreate(
                ['discord_users_id' => $userId, 'auth_roles_id' => $role->auth_roles_id],
                ['assigned_by' => $assignedBy, 'assigned_at' => now()]
            );
            $count++;

            if ($role->discord_role_id && $discord->isConfigured()) {
                $discord->assignMemberRole($userId, $role->discord_role_id);
            }
        }

        return back()->with('success', "Assigned {$count} role(s) and synced to Discord.");
    }

    public function revokeUserRole(string $id, DiscordRestService $discord)
    {
        $assignment = RbacUserRole::with('role')->findOrFail($id);
        $userId = $assignment->discord_users_id;
        $discordRoleId = $assignment->role?->discord_role_id;

        $assignment->delete();

        if ($discordRoleId && $discord->isConfigured()) {
            $discord->removeMemberRole($userId, $discordRoleId);
        }

        return back()->with('success', 'Role revoked and removed from Discord.');
    }
}
