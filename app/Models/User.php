<?php

namespace App\Models;

use App\Services\DepartemenContext;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const ROLE_SUPERADMIN = 'superadmin';
    public const ROLE_ADMIN = 'admin';

    /** Menus accessible ONLY to Super Admin (cross-departemen & client management) */
    public const SUPERADMIN_ONLY_MENUS = [
        'departemen',
        'subscriptions',
    ];

    /** Menus available inside a departemen for Admin Departemen (configurable per account) */
    public const DEPARTEMEN_MENUS = [
        'dashboard',
        'users',
        'roles',
        'tickets',
        'bot-monitor',
        'discord-logs',
        'discord-hooks',
        'discord-members',
        'channels',
        'members',
        'ships',
        'records',
        'teams',
        'wars',
        'seasons',
        'billing',
        'settings',
    ];

    public const MENU_CATALOG = [
        'dashboard' => ['label' => 'Dashboard Overview', 'group' => 'Dashboard'],
        'users' => ['label' => 'Users Management', 'group' => 'Dashboard'],
        'roles' => ['label' => 'RBAC & Roles', 'group' => 'Dashboard'],
        'tickets' => ['label' => 'Tickets & Logs', 'group' => 'Dashboard'],
        'bot-monitor' => ['label' => 'Bot Monitor', 'group' => 'Discord'],
        'discord-logs' => ['label' => 'Discord Server Activity & Logs', 'group' => 'Discord'],
        'discord-hooks' => ['label' => 'Event Hooks & Webhooks', 'group' => 'Discord'],
        'discord-members' => ['label' => 'Discord Members & Moderation', 'group' => 'Discord'],
        'channels' => ['label' => 'Channels & Chat', 'group' => 'Discord'],
        'members' => ['label' => 'Clan Members', 'group' => 'Clan Operations'],
        'ships' => ['label' => 'Master Ships', 'group' => 'Clan Operations'],
        'records' => ['label' => 'Clan Records', 'group' => 'Clan Operations'],
        'teams' => ['label' => 'Clan Teams', 'group' => 'Clan Operations'],
        'wars' => ['label' => 'Clan Wars', 'group' => 'Clan Operations'],
        'seasons' => ['label' => 'Seasons & Ranks', 'group' => 'Clan Operations'],
        'billing' => ['label' => 'Billing & Subscription', 'group' => 'System'],
        'settings' => ['label' => 'Settings', 'group' => 'System'],
    ];

    protected $table = 'auth.auth_users';
    protected $primaryKey = 'auth_users_id';

    protected $fillable = [
        'global_departemen_id',
        'auth_roles_id',
        'role',
        'allowed_menus',
        'is_active',
        'name',
        'email',
        'password',
        'discord_users_id',
        'avatar',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected static function booted(): void
    {
        static::creating(function (User $user) {
            if (empty($user->role)) {
                $user->role = self::ROLE_ADMIN;
            }
            if ($user->is_active === null) {
                $user->is_active = true;
            }
            if (empty($user->global_departemen_id)) {
                $depId = app(DepartemenContext::class)->currentId();
                if ($depId) {
                    $user->global_departemen_id = $depId;
                }
            }
        });
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'allowed_menus' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function isSuperAdmin(): bool
    {
        if (in_array(strtolower((string) $this->role), ['superadmin', 'super_admin'], true)) {
            return true;
        }
        $slug = strtolower((string) ($this->relationLoaded('rbacRole') ? $this->rbacRole?->role_slug : ''));
        return in_array($slug, ['superadmin', 'super_admin'], true);
    }

    public function isAdmin(): bool
    {
        return !$this->isSuperAdmin();
    }

    public function roleLabel(): string
    {
        if ($this->auth_roles_id) {
            $role = $this->relationLoaded('rbacRole') ? $this->rbacRole : $this->rbacRole()->first();
            if ($role) {
                return $role->role_name;
            }
        }
        return $this->isSuperAdmin() ? 'Super Admin' : 'Admin';
    }

    /**
     * Resolve effective menu slugs accessible by this account.
     *
     * @return string[]
     */
    public function effectiveMenus(): array
    {
        if ($this->isSuperAdmin()) {
            return array_values(array_merge(self::SUPERADMIN_ONLY_MENUS, self::DEPARTEMEN_MENUS));
        }

        if (is_array($this->allowed_menus) && count($this->allowed_menus) > 0) {
            // Backward-compatible mapping for renamed menu slugs
            $mapped = array_map(fn ($m) => match ($m) {
                'players' => 'members',
                'discord-users' => 'discord-members',
                default => $m,
            }, $this->allowed_menus);

            $resolved = array_values(array_unique(array_intersect($mapped, self::DEPARTEMEN_MENUS)));
            if (
                !in_array('discord-logs', $resolved, true)
                && array_intersect(['discord-members', 'channels', 'tickets'], $resolved)
            ) {
                $resolved[] = 'discord-logs';
            }

            return $resolved;
        }

        return self::DEPARTEMEN_MENUS;
    }

    public function canAccessMenu(string $menuKey): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        if (in_array($menuKey, self::SUPERADMIN_ONLY_MENUS, true)) {
            return false;
        }

        return in_array($menuKey, $this->effectiveMenus(), true);
    }

    public function departemen()
    {
        return $this->belongsTo(GlobalDepartemen::class, 'global_departemen_id', 'global_departemen_id');
    }

    public function rbacRole()
    {
        return $this->belongsTo(RbacRole::class, 'auth_roles_id', 'auth_roles_id')
            ->withoutGlobalScope('departemen');
    }
}
