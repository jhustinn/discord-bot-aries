<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    use HasUuids;

    protected $table = 'system.system_notifications';
    protected $primaryKey = 'system_notifications_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'system_notifications_id',
        'type',
        'title',
        'message',
        'link',
        'icon',
        'is_read',
        'meta',
    ];

    protected $casts = [
        'is_read' => 'boolean',
        'meta' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];
}
