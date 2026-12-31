<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use RuntimeException;

/**
 * Validates and processes prompt preview uploads.
 *
 * Security order matters: the real MIME type (sniffed from the file
 * contents) and header dimensions are checked before any expensive
 * decoding happens, then the image is decoded with Intervention Image
 * using the GD driver, EXIF-oriented, and re-encoded. Re-encoding
 * strips all metadata (including GPS) from every derivative, including
 * the retained private original.
 *
 * Requires the PHP GD extension (or Imagick); a clear error is raised
 * when neither is available instead of silently accepting uploads.
 */
class ImageProcessingService
{
    /**
     * @var array<string, string> Sniffed MIME type => storage extension.
     */
    private const MIME_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    /**
     * Validate and process an uploaded image into its stored variants.
     *
     * @return array{
     *     original_bytes: string,
     *     preview_bytes: string,
     *     thumbnail_bytes: string,
     *     width: int,
     *     height: int,
     *     preview_width: int,
     *     preview_height: int,
     *     thumbnail_width: int,
     *     thumbnail_height: int,
     *     mime_type: string,
     *     extension: string
     * }
     */
    public function process(UploadedFile $file, string $field = 'image'): array
    {
        $path = $file->getRealPath();

        if ($path === false || $path === null || ! is_file($path)) {
            throw ValidationException::withMessages([
                $field => 'The uploaded image could not be read.',
            ]);
        }

        $mimeType = $file->getMimeType();

        if ($mimeType === null || ! isset(self::MIME_EXTENSIONS[$mimeType])) {
            throw ValidationException::withMessages([
                $field => 'Only JPEG, PNG and WebP images are supported.',
            ]);
        }

        $size = $file->getSize() ?: (int) filesize($path);
        $maxKb = (int) config('prompt-images.max_size_kb', 5120);

        if ($size > $maxKb * 1024) {
            throw ValidationException::withMessages([
                $field => 'The image must not be larger than '.$maxKb.' KB.',
            ]);
        }

        $dimensions = @getimagesize($path);

        if ($dimensions === false) {
            throw ValidationException::withMessages([
                $field => 'The image could not be decoded. It may be corrupted.',
            ]);
        }

        [$width, $height] = $dimensions;
        $this->assertDimensionsAllowed((int) $width, (int) $height, $field);
        $this->assertNotAnimated($path, $mimeType, $field);

        if (! extension_loaded('gd') && ! extension_loaded('imagick')) {
            throw new RuntimeException(
                'Prompt image processing requires the PHP GD or Imagick extension, neither of which is installed.'
            );
        }

        $manager = new ImageManager(new Driver);

        try {
            $source = $manager->read($path)->orient();
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                $field => 'The image could not be decoded. It may be corrupted.',
            ]);
        }

        $extension = self::MIME_EXTENSIONS[$mimeType];
        $quality = (int) config('prompt-images.quality', 85);
        $previewWidth = (int) config('prompt-images.preview_width', 1600);
        $thumbnailWidth = (int) config('prompt-images.thumbnail_width', 400);

        $orientedWidth = $source->width();
        $orientedHeight = $source->height();

        $originalBytes = $this->encodeVariant($manager, $path, null, $extension, $quality, $field);
        $previewBytes = $this->encodeVariant($manager, $path, $previewWidth, 'webp', $quality, $field);
        $thumbnailBytes = $this->encodeVariant($manager, $path, $thumbnailWidth, 'webp', $quality, $field);

        $previewDimensions = $this->scaledDimensions($orientedWidth, $orientedHeight, $previewWidth);
        $thumbnailDimensions = $this->scaledDimensions($orientedWidth, $orientedHeight, $thumbnailWidth);

        return [
            'original_bytes' => $originalBytes,
            'preview_bytes' => $previewBytes,
            'thumbnail_bytes' => $thumbnailBytes,
            'width' => $orientedWidth,
            'height' => $orientedHeight,
            'preview_width' => $previewDimensions[0],
            'preview_height' => $previewDimensions[1],
            'thumbnail_width' => $thumbnailDimensions[0],
            'thumbnail_height' => $thumbnailDimensions[1],
            'mime_type' => $mimeType,
            'extension' => $extension,
        ];
    }

    /**
     * The Laravel "dimensions" validation rule has already rejected
     * out-of-range sizes, but the processing layer enforces the same
     * limits (plus the pixel cap) so it stays safe when reused.
     */
    private function assertDimensionsAllowed(int $width, int $height, string $field): void
    {
        $minWidth = (int) config('prompt-images.min_width', 100);
        $minHeight = (int) config('prompt-images.min_height', 100);
        $maxWidth = (int) config('prompt-images.max_width', 4096);
        $maxHeight = (int) config('prompt-images.max_height', 4096);
        $maxPixels = (int) config('prompt-images.max_pixels', 25000000);

        if ($width < $minWidth || $height < $minHeight) {
            throw ValidationException::withMessages([
                $field => "The image must be at least {$minWidth} × {$minHeight} pixels.",
            ]);
        }

        if ($width > $maxWidth || $height > $maxHeight) {
            throw ValidationException::withMessages([
                $field => "The image must not exceed {$maxWidth} × {$maxHeight} pixels.",
            ]);
        }

        if ($width * $height > $maxPixels) {
            throw ValidationException::withMessages([
                $field => 'The image has too many pixels to process safely.',
            ]);
        }
    }

    /**
     * Animated WebP carries an ANIM chunk and animated PNG an acTL
     * chunk; both are rejected rather than silently flattened.
     */
    private function assertNotAnimated(string $path, string $mimeType, string $field): void
    {
        $header = @file_get_contents($path, false, null, 0, 65536);

        if ($header === false) {
            return;
        }

        $marker = match ($mimeType) {
            'image/webp' => 'ANIM',
            'image/png' => 'acTL',
            default => null,
        };

        if ($marker !== null && str_contains($header, $marker)) {
            throw ValidationException::withMessages([
                $field => 'Animated images are not supported.',
            ]);
        }
    }

    /**
     * Decode, orient, optionally scale down, and encode one variant.
     * Every variant is re-encoded from the uploaded bytes, which
     * strips EXIF/GPS metadata while preserving alpha transparency.
     */
    private function encodeVariant(
        ImageManager $manager,
        string $path,
        ?int $targetWidth,
        string $extension,
        int $quality,
        string $field,
    ): string {
        try {
            $image = $manager->read($path)->orient();

            if ($targetWidth !== null) {
                $image->scaleDown(width: $targetWidth);
            }

            $encodedQuality = $extension === 'png' ? null : $quality;

            return $encodedQuality !== null
                ? $image->encodeByExtension($extension, quality: $encodedQuality)->toString()
                : $image->encodeByExtension($extension)->toString();
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                $field => 'The image could not be processed. It may be corrupted.',
            ]);
        }
    }

    /**
     * @return array{0: int, 1: int}
     */
    private function scaledDimensions(int $width, int $height, int $targetWidth): array
    {
        if ($width <= $targetWidth) {
            return [$width, $height];
        }

        $scaledHeight = max(1, (int) round($height * ($targetWidth / $width)));

        return [$targetWidth, $scaledHeight];
    }
}
