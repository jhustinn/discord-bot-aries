<?php

namespace App\Models\Concerns;

use App\Models\GlobalDepartemen;
use App\Services\DepartemenContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

trait BelongsToDepartemen
{
    public static function bootBelongsToDepartemen(): void
    {
        static::addGlobalScope('departemen', function (Builder $builder) {
            $depId = app(DepartemenContext::class)->currentId();
            if ($depId) {
                $builder->where($builder->getModel()->getTable() . '.global_departemen_id', $depId);
            }
        });

        static::creating(function (Model $model) {
            if (empty($model->global_departemen_id)) {
                $depId = app(DepartemenContext::class)->currentId();
                if ($depId) {
                    $model->global_departemen_id = $depId;
                }
            }
        });
    }

    public function departemen()
    {
        return $this->belongsTo(
            GlobalDepartemen::class,
            'global_departemen_id',
            'global_departemen_id'
        );
    }

    public function scopeForDepartemen(Builder $query, string $departemenId): Builder
    {
        return $query
            ->withoutGlobalScope('departemen')
            ->where($this->getTable() . '.global_departemen_id', $departemenId);
    }
}
