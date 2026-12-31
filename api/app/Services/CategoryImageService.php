<?php

namespace App\Services;

use App\Models\Category;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Stores category cover images on the configured filesystem disk using
 * server-generated file names. The disk can later be switched to
 * S3-compatible object storage through CATALOG_IMAGE_DISK without code
 * changes. Obsolete files are only removed after a replacement is safely
 * stored, and soft-deleted categories keep their images for restore.
 */
class CategoryImageService
{
    private function disk(): string
    {
        return (string) config('catalog.image_disk', 'public');
    }

    private function directory(): string
    {
        return trim((string) config('catalog.image_directory', 'categories'), '/');
    }

    /**
     * Store a new cover image and drop the previous file (if any).
     * Returns the stored relative path.
     */
    public function store(Category $category, UploadedFile $file): string
    {
        $extension = strtolower($file->guessExtension() ?: 'jpg');
        $filename = Str::uuid()->toString().'.'.$extension;

        $path = $file->storeAs($this->directory(), $filename, $this->disk());

        if ($path === false || $path === '') {
            throw new RuntimeException('The image could not be stored. Please try again.');
        }

        $previous = $category->image_path;

        try {
            $category->image_path = $path;
            $category->saveOrFail();
        } catch (\Throwable $exception) {
            // Never leave an orphaned upload behind on a failed save.
            Storage::disk($this->disk())->delete($path);

            throw $exception;
        }

        if ($previous && $previous !== $path) {
            Storage::disk($this->disk())->delete($previous);
        }

        return $path;
    }

    /**
     * Remove the current cover image (used when the admin clears it).
     */
    public function remove(Category $category): void
    {
        $path = $category->image_path;

        if (! $path) {
            return;
        }

        $category->image_path = null;
        $category->saveOrFail();

        Storage::disk($this->disk())->delete($path);
    }
}
