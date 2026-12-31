<?php

namespace App\Console;

use App\Console\Commands\PromptCleanupImages;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * The Artisan commands provided by the application.
     *
     * @var array<int, string>
     */
    protected $commands = [
        PromptCleanupImages::class,
    ];

    /**
     * Define the application's command schedule.
     */
    protected function schedule(Schedule $schedule): void
    {
        // No scheduled commands by default.
    }

    /**
     * Register the Closure based commands for the application.
     */
    protected function commands(): void
    {
        // Closure commands are registered in routes/console.php.
    }
}
