<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    use HasUuids;

    protected $table = 'system.system_audit_logs';
    protected $primaryKey = 'system_audit_logs_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'system_audit_logs_id',
        'action',
        'action_category',
        'user_id',
        'username',
        'target_id',
        'target_type',
        'target_name',
        'details',
        'old_value',
        'new_value',
        'status',
    ];

    protected $casts = [
        'details' => 'array',
    ];
}
