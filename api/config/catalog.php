<?php

return [
    'use_managed_prompts' => env('CATALOG_USE_MANAGED_PROMPTS', false),

    /*
    |--------------------------------------------------------------------------
    | Catalog image storage
    |--------------------------------------------------------------------------
    |
    | Category cover images are stored on the configured filesystem disk so
    | the disk can be switched to S3-compatible object storage later without
    | code changes. Local public storage is NOT shared between development
    | computers, so multi-machine setups should point CATALOG_IMAGE_DISK at
    | an object storage disk (see config/filesystems.php).
    |
    */

    'image_disk' => env('CATALOG_IMAGE_DISK', 'public'),

    'image_directory' => 'categories',

    'image_max_kb' => (int) env('CATALOG_IMAGE_MAX_KB', 5120),

    'image_min_width' => 16,

    'image_max_width' => 8000,

    'image_min_height' => 16,

    'image_max_height' => 8000,

    /*
    |--------------------------------------------------------------------------
    | Allowed category icons
    |--------------------------------------------------------------------------
    |
    | Icons are validated server-side and must match names the website can
    | actually render from lucide-react (kebab-case). Keep this list in sync
    | with the icon map in web/components/CategoryBar.tsx.
    |
    */

    'icons' => [
        'home',
        'shirt',
        'scissors',
        'utensils',
        'utensils-crossed',
        'smartphone',
        'gem',
        'building',
        'building-2',
        'flame',
        'clock',
        'star',
        'grid',
        'store',
        'briefcase',
        'party-popper',
        'plane',
        'megaphone',
        'sparkles',
        'graduation-cap',
        'stethoscope',
        'dumbbell',
        'croissant',
        'luggage',
        'share-2',
        'leaf',
        'heart',
        'music',
        'camera',
        'gift',
        'book',
        'car',
        'bike',
        'palette',
        'film',
        'coffee',
        'globe',
        'zap',
        'shield',
        'rocket',
        'tag',
        'folder',
        'layers',
        'map-pin',
        'wallet',
        'bed',
        'pill',
        'baby',
        'paw-print',
        'mountain',
        'waves',
        'anchor',
        'ticket',
        'wrench',
        'hammer',
        'key',
        'calculator',
        'ruler',
        'gamepad-2',
        'flower-2',
        'watch',
        'laptop',
    ],

    /*
    |--------------------------------------------------------------------------
    | Public read cache
    |--------------------------------------------------------------------------
    |
    | Public category and tag listings are cached briefly and invalidated
    | on every taxonomy write so the website never serves stale listings
    | after an admin change.
    |
    */

    'cache_ttl_seconds' => (int) env('CATALOG_CACHE_TTL', 300),

];
