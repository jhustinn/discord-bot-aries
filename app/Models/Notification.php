<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class Notification extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected static function booted(): void
    {
        $flush = function (Notification $n): void {
            $depId = $n->global_departemen_id ?: 'default';
            Cache::forget("inertia_notifs_{$depId}");
        };
        static::saved($flush);
        static::deleted($flush);
    }

    protected $table = 'system.system_notifications';
    protected $primaryKey = 'system_notifications_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'system_notifications_id',
        'global_departemen_id',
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
