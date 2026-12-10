<?php

namespace App\Providers;

use App\Services\DepartemenContext;
use App\Services\Discord\BotConfigService;
use App\Services\Discord\DiscordHookDispatcher;
use App\Services\Discord\DiscordRestService;
use App\Services\Payment\PaymentGatewayManager;
use App\Services\Subscription\SubscriptionGateService;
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
        $this->app->singleton(BotConfigService::class, fn () => new BotConfigService());
        $this->app->singleton(DiscordRestService::class, fn ($app) => new DiscordRestService($app->make(BotConfigService::class)));
        $this->app->singleton(DiscordHookDispatcher::class, fn ($app) => new DiscordHookDispatcher($app->make(DiscordRestService::class)));
        $this->app->singleton(SubscriptionGateService::class, fn () => new SubscriptionGateService());
        $this->app->singleton(PaymentGatewayManager::class, fn ($app) => new PaymentGatewayManager($app->make(SubscriptionGateService::class)));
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
