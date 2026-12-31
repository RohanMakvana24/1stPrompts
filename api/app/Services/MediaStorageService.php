<?php

namespace App\Services;

use App\Models\PromptImage;
use Illuminate\Support\Facades\Storage;

/**
 * Low-level storage helpers for prompt image assets.
 *
 * Paths are server-generated from the prompt ID and a UUID; clients
 * never supply disk names or paths. Files are only deleted when no
 * prompt_images row references them any more, so published, draft,
 * and historical rows that share immutable files stay safe.
 *
 * Layout (relative to each disk root):
 * - preview disk:  uploads/prompts/{prompt_id}/previews|thumbnails/{uuid}.webp
 * - private disk:  uploads/prompts/{prompt_id}/originals/{uuid}.{ext}
 * - private disk:  uploads/prompts/{prompt_id}/drafts/previews|thumbnails/{uuid}.webp
 */
class MediaStorageService
{
    public function previewDisk(): string
    {
        return (string) config('prompt-images.preview_disk', 'public');
    }

    public function privateDisk(): string
    {
        return (string) config('prompt-images.private_disk', 'local');
    }

    public function originalPath(int $promptId, string $filename): string
    {
        return "uploads/prompts/{$promptId}/originals/{$filename}";
    }

    public function draftPreviewPath(int $promptId, string $filename): string
    {
        return "uploads/prompts/{$promptId}/drafts/previews/{$filename}";
    }

    public function draftThumbnailPath(int $promptId, string $filename): string
    {
        return "uploads/prompts/{$promptId}/drafts/thumbnails/{$filename}";
    }

    public function previewPath(int $promptId, string $filename): string
    {
        return "uploads/prompts/{$promptId}/previews/{$filename}";
    }

    public function thumbnailPath(int $promptId, string $filename): string
    {
        return "uploads/prompts/{$promptId}/thumbnails/{$filename}";
    }

    /**
     * Store bytes and return whether the write succeeded.
     */
    public function put(string $disk, string $path, string $contents): bool
    {
        return Storage::disk($disk)->put($path, $contents);
    }

    public function exists(string $disk, string $path): bool
    {
        return $path !== '' && Storage::disk($disk)->exists($path);
    }

    public function copy(string $fromDisk, string $fromPath, string $toDisk, string $toPath): bool
    {
        // Flysystem copies stay inside one disk; cross-disk moves must
        // stream the bytes instead.
        if ($fromDisk === $toDisk) {
            return Storage::disk($fromDisk)->copy($fromPath, $toPath);
        }

        return $this->copyViaBytes($fromDisk, $fromPath, $toDisk, $toPath);
    }

    private function copyViaBytes(string $fromDisk, string $fromPath, string $toDisk, string $toPath): bool
    {
        $stream = Storage::disk($fromDisk)->readStream($fromPath);

        if ($stream === false || $stream === null) {
            return false;
        }

        try {
            return Storage::disk($toDisk)->put($toPath, $stream);
        } finally {
            fclose($stream);
        }
    }

    /**
     * Delete a file only when no prompt image row references it as a
     * preview, thumbnail, or original. Missing files are ignored.
     */
    public function deleteIfUnreferenced(?string $disk, ?string $path): void
    {
        if ($disk === null || $disk === '' || $path === null || $path === '') {
            return;
        }

        $referenced = PromptImage::query()
            ->where(function ($query) use ($disk, $path): void {
                $query->where(['disk' => $disk, 'path' => $path])
                    ->orWhere(['thumbnail_disk' => $disk, 'thumbnail_path' => $path])
                    ->orWhere(['original_disk' => $disk, 'original_path' => $path]);
            })
            ->exists();

        if (! $referenced) {
            Storage::disk($disk)->delete($path);
        }
    }

    /**
     * Delete several [disk, path] pairs when unreferenced.
     *
     * @param  list<array{0: ?string, 1: ?string}>  $files
     */
    public function deleteUnreferencedFiles(array $files): void
    {
        foreach ($files as [$disk, $path]) {
            $this->deleteIfUnreferenced($disk, $path);
        }
    }

    /**
     * Unconditionally delete files (used for rollback of files that
     * were created but never committed to the database).
     *
     * @param  list<array{0: string, 1: string}>  $files
     */
    public function deleteFiles(array $files): void
    {
        foreach ($files as [$disk, $path]) {
            if ($path !== '') {
                Storage::disk($disk)->delete($path);
            }
        }
    }
}
