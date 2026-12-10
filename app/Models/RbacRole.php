<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class RbacRole extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'auth.auth_roles';
    protected $primaryKey = 'auth_roles_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'auth_roles_id',
        'global_departemen_id',
        'role_name',
        'role_slug',
        'description',
        'is_system',
        'is_active',
        'discord_role_id',
        'discord_role_name',
        'color',
        'icon',
    ];

    protected $casts = [
        'is_system' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function permissions()
    {
        return $this->belongsToMany(
            RbacPermission::class,
            'auth.auth_role_permissions',
            'auth_roles_id',
            'auth_permissions_id',
            'auth_roles_id',
            'auth_permissions_id'
        )->withTimestamps();
    }

    public function userRoles()
    {
        return $this->hasMany(RbacUserRole::class, 'auth_roles_id', 'auth_roles_id');
    }
}
