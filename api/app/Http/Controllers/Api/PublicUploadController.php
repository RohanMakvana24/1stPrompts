<?php

namespace App\Http\Controllers\Api;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PublicUploadController
{
    public function __invoke(string $path): StreamedResponse
    {
        // Never route arbitrary object keys or client-selected disks.
        abort_unless((config('filesystems.r2_enabled') || config('filesystems.b2_enabled')) && preg_match(
            '~^(?:avatars|categories|uploads/prompts/[0-9]+/(?:previews|thumbnails))/[a-zA-Z0-9_-]+\.(jpe?g|png|webp)$~D',
            $path, $match
        ), 404);
        $disk = Storage::disk('public');
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, [
            'Content-Type' => 'image/'.($match[1] === 'jpg' ? 'jpeg' : $match[1]),
            'Cache-Control' => 'public, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
