<?php

namespace App\Services;

class MediaStorageService
{
    /**
     * Resolve the base uploads directory (supports both mw-api subfolder and root monolith).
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
            @mkdir($localUploads, 0755, true);
        }

        return $localUploads;
    }

    /**
     * Save binary content to uploads/ and return its web URL path (/uploads/...).
     */
    public function store(string $binary, string $relativePath): string
    {
        $relativePath = ltrim(str_replace('\\', '/', $relativePath), '/');
        $target = self::baseUploadsDir() . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
        $dir = dirname($target);

        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }

        file_put_contents($target, $binary);

        return '/uploads/' . $relativePath;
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
