<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class RbacRolePermission extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'auth.auth_role_permissions';
    protected $primaryKey = 'auth_role_permissions_id';
    public $incrementing = false;
    protected $keyType = 'string';

    const UPDATED_AT = null;

    protected $fillable = [
        'auth_role_permissions_id',
        'global_departemen_id',
        'auth_roles_id',
        'auth_permissions_id',
    ];

    public function role()
    {
        return $this->belongsTo(RbacRole::class, 'auth_roles_id', 'auth_roles_id');
    }

    public function permission()
    {
        return $this->belongsTo(RbacPermission::class, 'auth_permissions_id', 'auth_permissions_id');
    }
}
