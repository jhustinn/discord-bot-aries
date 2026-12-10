<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class RbacPermission extends Model
{
    use HasUuids;

    protected $table = 'auth.auth_permissions';
    protected $primaryKey = 'auth_permissions_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'auth_permissions_id',
        'permission_name',
        'permission_slug',
        'category',
        'description',
    ];

    public function roles()
    {
        return $this->belongsToMany(
            RbacRole::class,
            'auth.auth_role_permissions',
            'auth_permissions_id',
            'auth_roles_id',
            'auth_permissions_id',
            'auth_roles_id'
        )->withTimestamps();
    }
}
