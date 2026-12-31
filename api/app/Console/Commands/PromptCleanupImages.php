<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PromptCleanupImages extends Command
{
    protected $signature = 'prompts:cleanup-images {--dry-run : Report candidates without deleting anything} {--apply : Actually delete unreferenced files} {--days=30 : Minimum age in days before a file is considered a candidate}';

    protected $description = 'Safely report (and optionally delete) unreferenced prompt image files. Dry run by default.';

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');
        $dryRun = (bool) $this->option('dry-run') || ! $apply;
        $minDays = (int) $this->option('days');

        if ($apply && $dryRun) {
            $this->warn('Passing both --apply and --dry-run; dry run wins.');
            $apply = false;
        }

        $candidates = DB::table('prompt_images')
            ->select('disk', 'path', 'thumbnail_disk', 'thumbnail_path', 'original_disk', 'original_path')
            ->get();

        $referencedPaths = [];

        foreach ($candidates as $row) {
            foreach ([
                [$row->disk, $row->path],
                [$row->thumbnail_disk, $row->thumbnail_path],
                [$row->original_disk, $row->original_path],
            ] as [$disk, $path]) {
                if ($disk !== null && $disk !== '' && $path !== null && $path !== '') {
                    $referencedPaths["{$disk}::{$path}"] = true;
                }
            }
        }

        $cutoff = now()->subDays($minDays);
        $deleted = 0;
        $reported = 0;

        foreach (['public', 'local'] as $disk) {
            $this->findOrphanFiles($disk, 'uploads/prompts', $referencedPaths, $cutoff, $dryRun, $apply, $reported, $deleted);
        }

        $this->line('');

        if ($dryRun) {
            $this->info("Dry run complete. {$reported} orphan candidate(s) reported. Nothing was deleted.");
            $this->comment('Run with --apply to delete after review.');
        } else {
            $this->info("Cleanup complete. {$deleted} unreferenced file(s) deleted.");
        }

        return 0;
    }

    /**
     * Recursively walk a directory tree and report/delete files not in
     * the referenced set and older than the cutoff.
     *
     * @param  array<string, bool>  $referencedPaths
     * @param  int  $reported  by reference
     * @param  int  $deleted  by reference
     */
    private function findOrphanFiles(
        string $disk,
        string $directory,
        array $referencedPaths,
        \DateTimeInterface $cutoff,
        bool $dryRun,
        bool $apply,
        int &$reported,
        int &$deleted,
    ): void {
        $contents = Storage::disk($disk)->allFiles($directory);

        foreach ($contents as $file) {
            $lastModified = Storage::disk($disk)->lastModified($file);

            if ($lastModified !== false && $lastModified >= $cutoff->getTimestamp()) {
                continue;
            }

            $key = "{$disk}::{$file}";

            if (isset($referencedPaths[$key])) {
                continue;
            }

            $reported++;
            $this->line("  {$disk}: {$file}");

            if (! $dryRun && $apply) {
                Storage::disk($disk)->delete($file);
                $deleted++;
            }
        }
    }
}
