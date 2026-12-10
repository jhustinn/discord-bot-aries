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
    ];

    /** Menus available inside a departemen for Admin Departemen (configurable per account) */
    public const DEPARTEMEN_MENUS = [
        'dashboard',
        'bot-monitor',
        'channels',
        'roles',
        'tickets',
        'members',
        'users',
        'discord-users',
        'ships',
        'records',
        'players',
        'teams',
        'wars',
        'seasons',
        'settings',
    ];

    public const MENU_CATALOG = [
        'dashboard' => ['label' => 'Dashboard Overview', 'group' => 'Dashboard'],
        'bot-monitor' => ['label' => 'Bot Monitor', 'group' => 'Dashboard'],
        'channels' => ['label' => 'Channels & Chat', 'group' => 'Dashboard'],
        'roles' => ['label' => 'RBAC & Discord Roles', 'group' => 'Dashboard'],
        'tickets' => ['label' => 'Tickets & Logs', 'group' => 'Dashboard'],
        'members' => ['label' => 'Members Moderation', 'group' => 'Dashboard'],
        'users' => ['label' => 'Users Management', 'group' => 'Dashboard'],
        'discord-users' => ['label' => 'Discord Users', 'group' => 'Dashboard'],
        'discord-users' => ['label' => 'Discord Users', 'group' => 'Dashboard'],
        'ships' => ['label' => 'Master Ships', 'group' => 'Clan Operations'],
        'records' => ['label' => 'Clan Records', 'group' => 'Clan Operations'],
        'players' => ['label' => 'Verified Players', 'group' => 'Clan Operations'],
        'teams' => ['label' => 'Clan Teams', 'group' => 'Clan Operations'],
        'wars' => ['label' => 'Clan Wars', 'group' => 'Clan Operations'],
        'seasons' => ['label' => 'Seasons & Ranks', 'group' => 'Clan Operations'],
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
            return array_values(array_intersect($this->allowed_menus, self::DEPARTEMEN_MENUS));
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
