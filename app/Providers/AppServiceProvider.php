<?php

namespace App\Providers;

use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Vite::prefetch(concurrency: 3);

        if ($this->app->runningInConsole()) {
            ServeCommand::$passthroughVariables[] = 'PHP_INI_SCAN_DIR';
            $_ENV['PHP_INI_SCAN_DIR'] = ':' . base_path('.php');
            putenv('PHP_INI_SCAN_DIR=:' . base_path('.php'));
        }
    }
}
