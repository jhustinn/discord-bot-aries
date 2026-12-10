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

    protected $table = 'auth.auth_users';
    protected $primaryKey = 'auth_users_id';

    protected $fillable = [
        'global_departemen_id',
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
            if (empty($user->global_departemen_id)) {
                $depId = app(DepartemenContext::class)->currentId();
                if ($depId) {
                    $user->global_departemen_id = $depId;
                }
            }
        });
    }

    public function departemen()
    {
        return $this->belongsTo(GlobalDepartemen::class, 'global_departemen_id', 'global_departemen_id');
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }
}
