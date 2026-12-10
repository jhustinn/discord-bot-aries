import React from 'react';

export const SkeletonLine: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
    <div className={`animate-pulse rounded bg-gray-200 dark:bg-gray-800 ${className}`} />
);

export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({ rows = 5, cols = 4 }) => (
    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800 flex gap-4">
            {Array.from({ length: cols }).map((_, i) => (
                <SkeletonLine key={i} className="h-3 flex-1 max-w-[140px]" />
            ))}
        </div>
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
            {Array.from({ length: rows }).map((_, r) => (
                <div key={r} className="px-4 py-3.5 flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 animate-pulse shrink-0" />
                    {Array.from({ length: cols }).map((__, c) => (
                        <SkeletonLine key={c} className={`h-3.5 flex-1 ${c === 0 ? 'max-w-[180px]' : 'max-w-[120px]'}`} />
                    ))}
                </div>
            ))}
        </div>
    </div>
);

export const CardGridSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="p-5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3">
                <SkeletonLine className="h-3 w-24" />
                <SkeletonLine className="h-7 w-20" />
                <SkeletonLine className="h-3 w-32" />
            </div>
        ))}
    </div>
);
