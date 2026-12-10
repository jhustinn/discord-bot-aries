<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class RbacUserRole extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'auth.auth_user_roles';
    protected $primaryKey = 'auth_user_roles_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'auth_user_roles_id',
        'global_departemen_id',
        'discord_users_id',
        'auth_roles_id',
        'assigned_by',
        'assigned_at',
    ];

    protected $casts = [
        'assigned_at' => 'datetime',
    ];

    public function role()
    {
        return $this->belongsTo(RbacRole::class, 'auth_roles_id', 'auth_roles_id');
    }

    public function verifiedPlayer()
    {
        return $this->belongsTo(VerifiedPlayer::class, 'discord_users_id', 'discord_users_id');
    }
}
