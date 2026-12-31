<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Prompt preview image storage
    |--------------------------------------------------------------------------
    |
    | Published preview and thumbnail assets live on the preview disk
    | (default "public"). Private originals and unpublished draft uploads
    | always live on the private disk (default "local"), never on a
    | publicly linked disk. Disk names are server-side configuration only:
    | clients can never choose a disk, and only relative paths are stored
    | in the database, so the provider can later be switched to S3 or
    | Cloudflare R2 without schema changes.
    |
    */

    'preview_disk' => env('PROMPT_IMAGE_DISK', 'public'),

    'private_disk' => env('PROMPT_PRIVATE_IMAGE_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Upload constraints
    |--------------------------------------------------------------------------
    |
    | PHP must also allow the configured sizes at the server level:
    | upload_max_filesize and post_max_size must exceed
    | PROMPT_IMAGE_MAX_SIZE_KB (and, for bulk uploads, the sum), and
    | max_file_uploads must be at least PROMPT_IMAGE_MAX_COUNT.
    |
    */

    'max_size_kb' => (int) env('PROMPT_IMAGE_MAX_SIZE_KB', 5120),

    'max_count' => max(1, (int) env('PROMPT_IMAGE_MAX_COUNT', 10)),

    'max_width' => (int) env('PROMPT_IMAGE_MAX_WIDTH', 4096),

    'max_height' => (int) env('PROMPT_IMAGE_MAX_HEIGHT', 4096),

    'min_width' => (int) env('PROMPT_IMAGE_MIN_WIDTH', 100),

    'min_height' => (int) env('PROMPT_IMAGE_MIN_HEIGHT', 100),

    // Hard cap on decoded pixels, enforced before image decoding so
    // decompression bombs are rejected cheaply.
    'max_pixels' => (int) env('PROMPT_IMAGE_MAX_PIXELS', 25000000),

    /*
    |--------------------------------------------------------------------------
    | Derived assets
    |--------------------------------------------------------------------------
    |
    | Previews and thumbnails are generated in the configured format
    | (WebP preserves PNG transparency). Widths are maximums: aspect
    | ratios are preserved and images are never upscaled.
    |
    */

    'quality' => min(100, max(1, (int) env('PROMPT_IMAGE_QUALITY', 85))),

    'thumbnail_width' => (int) env('PROMPT_THUMBNAIL_WIDTH', 400),

    'preview_width' => (int) env('PROMPT_PREVIEW_WIDTH', 1600),

    'format' => strtolower((string) env('PROMPT_IMAGE_FORMAT', 'webp')),

];
