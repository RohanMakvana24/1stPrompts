<?php

$config = [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => true,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        // Disposable media disks for isolated QA runs. Unused unless explicitly
        // selected with PROMPT_IMAGE_DISK / PROMPT_PRIVATE_IMAGE_DISK.
        'testing_public' => [
            'driver' => 'local',
            'root' => env('PROMPT_TEST_PUBLIC_ROOT', storage_path('app/public')),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/test-storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        'media' => [
            'driver' => 'local',
            'root' => storage_path('app/customer-media'),
            'throw' => true,
        ],

        'testing_private' => [
            'driver' => 'local',
            'root' => env('PROMPT_TEST_PRIVATE_ROOT', storage_path('app/private')),
            'serve' => false,
            'throw' => false,
            'report' => false,
        ],

        's3' => [
            'driver' => 's3',
            'key' => env('AWS_ACCESS_KEY_ID'),
            'secret' => env('AWS_SECRET_ACCESS_KEY'),
            'region' => env('AWS_DEFAULT_REGION'),
            'bucket' => env('AWS_BUCKET'),
            'url' => env('AWS_URL'),
            'endpoint' => env('AWS_ENDPOINT'),
            'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', false),
            'throw' => false,
            'report' => false,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];

// Preserve the logical disk names stored on prompt_images across cutovers.
$config['r2_enabled'] = env('R2_ENABLED', false);
$config['b2_enabled'] = env('B2_ENABLED', false);
if ($config['r2_enabled'] && $config['b2_enabled']) {
    throw new RuntimeException('Enable only one upload provider, B2 or R2.');
}
$config['upload_roots'] = ['public' => 'public', 'local' => 'private', 'media' => 'media'];
$account = env('R2_ACCOUNT_ID', '');
foreach ($config['upload_roots'] as $disk => $root) {
    $remote = [
        'driver' => 'r2',
        'root' => $root,
        'key' => env('R2_ACCESS_KEY_ID'),
        'secret' => env('R2_SECRET_ACCESS_KEY'),
        'bucket' => env('R2_BUCKET'),
        'endpoint' => "https://{$account}.r2.cloudflarestorage.com",
        'region' => 'auto',
        'use_path_style_endpoint' => true,
        'request_checksum_calculation' => 'when_required',
        'response_checksum_validation' => 'when_required',
        'visibility' => 'private',
        'throw' => true,
        'stream_reads' => true,
    ];
    if ($disk === 'public') {
        $remote['url'] = rtrim(env('APP_URL', 'http://localhost'), '/').'/api/uploads';
    }
    $config['disks']['source_'.$disk] = $config['disks'][$disk];
    unset($config['disks']['source_'.$disk]['serve']);
    $config['disks']['r2_'.$disk] = $remote;
    $config['disks']['b2_'.$disk] = array_replace($remote, [
        'driver' => 'b2',
        'key' => env('B2_ACCESS_KEY_ID'),
        'secret' => env('B2_SECRET_ACCESS_KEY'),
        'bucket' => env('B2_BUCKET'),
        'endpoint' => env('B2_ENDPOINT', ''),
        'region' => env('B2_REGION', ''),
        'retain_visibility' => false,
    ]);
    if ($config['b2_enabled']) {
        $config['disks'][$disk] = $config['disks']['b2_'.$disk];
    } elseif ($config['r2_enabled']) {
        $config['disks'][$disk] = $remote;
    }
}

return $config;
