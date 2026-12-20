<?php

namespace App\Console\Commands;

use App\Services\Discord\ScheduledEventRunner;
use Illuminate\Console\Command;

class RunScheduledHooks extends Command
{
    protected $signature = 'hooks:run-scheduled';
    protected $description = 'Dispatch due scheduled Custom Events to matching Discord Event Hooks';

    public function handle(ScheduledEventRunner $runner): int
    {
        $runner->runDueEvents(
            fn (string $msg, bool $isError = false) => $isError ? $this->error($msg) : $this->info($msg),
            'artisan_schedule'
        );

        return self::SUCCESS;
    }
}
