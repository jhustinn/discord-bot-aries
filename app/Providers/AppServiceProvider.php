<?php

namespace App\Providers;

use App\Services\DepartemenContext;
use Composer\CaBundle\CaBundle;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(DepartemenContext::class, fn () => new DepartemenContext());
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $caBundle = null;

        foreach (['CURL_CA_BUNDLE', 'SSL_CERT_FILE'] as $envKey) {
            $path = getenv($envKey);
            if ($path && is_file($path)) {
                $caBundle = $path;
                break;
            }
        }

        if (!$caBundle) {
            $caBundle = CaBundle::getSystemCaRootBundlePath();
        }

        Http::globalOptions([
            'verify' => $caBundle,
        ]);
    }
}
