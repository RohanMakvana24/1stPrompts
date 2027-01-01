<?php

namespace App\Console\Commands;

use Generator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class CopyUploadsToCloud extends Command
{
    protected $signature = 'uploads:r2 {--apply : Copy missing objects to B2 or R2 and verify them}';

    protected $aliases = ['uploads:b2'];

    protected $description = 'Inventory referenced local uploads or copy them to B2 or R2 without deleting or replacing files';

    public function handle(): int
    {
        $provider = $this->argument('command') === 'uploads:b2' ? 'b2' : 'r2';
        $apply = $this->option('apply');
        $seen = [];
        $missing = $copied = $conflicts = 0;
        foreach ($this->references() as [$disk, $path]) {
            if (! $path || isset($seen[$disk.'/'.$path])) {
                continue;
            }
            $seen[$disk.'/'.$path] = true;
            if (! isset(config('filesystems.upload_roots')[$disk]) || str_contains($path, '..') ||
                ! preg_match('~^(?:avatars/|categories/|uploads/prompts/|[0-9a-f-]{36}/)[a-zA-Z0-9_./-]+$~D', $path)) {
                $this->error('Unsupported upload path or source disk. Review the database before switching.');
                $conflicts++;

                continue;
            }
            $source = Storage::disk('source_'.$disk);
            $local = $source->exists($path);
            $target = $apply ? Storage::disk($provider.'_'.$disk) : null;
            $remote = $target?->exists($path);
            if (! $local && ! $remote) {
                $this->warn("Missing: $disk/$path");
                $missing++;

                continue;
            }
            if (! $apply || ! $local) {
                continue;
            }
            if (! $remote) {
                $stream = $source->readStream($path);
                try {
                    if (! is_resource($stream) || ! $target->put($path, $stream)) {
                        throw new \RuntimeException("Cannot copy $disk/$path");
                    }
                    $copied++;
                } finally {
                    if (is_resource($stream)) {
                        fclose($stream);
                    }
                }
            }
            if ($this->digest($source->readStream($path)) !== $this->digest($target->readStream($path))) {
                $this->error("Content mismatch: $disk/$path");
                $conflicts++;
            }
        }
        $this->info(sprintf('Referenced: %d, copied: %d, missing: %d, conflicts: %d', count($seen), $copied, $missing, $conflicts));

        return $missing || $conflicts ? self::FAILURE : self::SUCCESS;
    }

    private function digest($stream): string
    {
        if (! is_resource($stream)) {
            throw new \RuntimeException('Cannot read upload for verification.');
        }
        try {
            $hash = hash_init('sha256');
            hash_update_stream($hash, $stream);

            return hash_final($hash);
        } finally {
            fclose($stream);
        }
    }

    private function references(): Generator
    {
        foreach (DB::table('users')->whereNotNull('avatar')->select('avatar')->cursor() as $row) {
            if (! preg_match('~^https?://~i', $row->avatar)) {
                yield ['public', $row->avatar];
            }
        }
        foreach (DB::table('categories')->whereNotNull('image_path')->select('image_path')->cursor() as $row) {
            yield ['public', $row->image_path];
        }
        foreach (DB::table('prompt_images')->select('disk', 'path', 'thumbnail_disk', 'thumbnail_path', 'original_disk', 'original_path')->cursor() as $row) {
            yield [$row->disk, $row->path];
            yield [$row->thumbnail_disk, $row->thumbnail_path];
            yield [$row->original_disk, $row->original_path];
        }
        foreach (DB::table('customer_media')->select('path')->cursor() as $row) {
            yield ['media', $row->path.'/download.webp'];
            yield ['media', $row->path.'/thumbnail.webp'];
        }
    }
}
