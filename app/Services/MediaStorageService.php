<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;

class MediaStorageService
{
    /**
     * Resolve the primary base uploads directory (supports both mw-api subfolder and root monolith).
     */
    public static function baseUploadsDir(): string
    {
        $localUploads = base_path('uploads');
        if (is_dir($localUploads)) {
            return $localUploads;
        }

        $parentUploads = base_path('../uploads');
        if (is_dir($parentUploads)) {
            return $parentUploads;
        }

        if (!is_dir($localUploads)) {
            @mkdir($localUploads, 0775, true);
        }

        return $localUploads;
    }

    /**
     * Always-writable Laravel storage fallback directory for production Linux servers
     * where base_path('uploads') may not be owned by www-data.
     */
    public static function storageUploadsDir(): string
    {
        $dir = storage_path('app/public/uploads');
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        return $dir;
    }

    /**
     * Resolve an existing uploaded file across both primary uploads/ and storage fallback.
     */
    public static function resolveExistingFile(string $relativePath): ?string
    {
        $clean = ltrim(str_replace('\\', '/', $relativePath), '/');
        if ($clean === '' || str_contains($clean, '..')) {
            return null;
        }

        $bases = [
            self::storageUploadsDir(),
            self::baseUploadsDir(),
        ];

        foreach ($bases as $base) {
            $realBase = realpath($base);
            if (!$realBase) {
                continue;
            }
            $full = realpath($realBase . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $clean));
            if ($full && str_starts_with($full, $realBase) && is_file($full)) {
                return $full;
            }
        }

        return null;
    }

    /**
     * Save binary content to uploads/ (falling back to storage/app/public/uploads if unwritable)
     * and return its web URL path (/uploads/...).
     */
    public function store(string $binary, string $relativePath): string
    {
        $relativePath = ltrim(str_replace('\\', '/', $relativePath), '/');
        $candidates = [
            self::baseUploadsDir(),
            self::storageUploadsDir(),
        ];

        foreach ($candidates as $base) {
            $target = $base . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
            $dir = dirname($target);

            if (!is_dir($dir)) {
                @mkdir($dir, 0775, true);
            }

            if (is_dir($dir) && is_writable($dir)) {
                $written = @file_put_contents($target, $binary);
                if ($written !== false) {
                    return '/uploads/' . $relativePath;
                }
            }
        }

        Log::warning('MediaStorageService::store could not write file to uploads or storage fallback', [
            'relative_path' => $relativePath,
        ]);

        return '';
    }

    /**
     * Normalize legacy Supabase or relative URLs to local /uploads/ path when available.
     */
    public static function normalizeUrl(?string $url): ?string
    {
        if (!$url) {
            return null;
        }

        // Convert legacy http://localhost:3000/uploads/... or http://localhost:8000/uploads/... to relative
        if (preg_match('#^https?://(?:localhost|127\.0\.0\.1):\d+(/uploads/.+)$#', $url, $m)) {
            return $m[1];
        }

        if (preg_match('#/storage/v1/object/public/(.+)$#', $url, $m)) {
            return '/storage/v1/object/public/' . $m[1];
        }

        return $url;
    }
}
