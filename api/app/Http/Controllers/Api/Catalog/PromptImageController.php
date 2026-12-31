<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Models\Prompt;
use App\Models\PromptImage;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PromptImageController
{
    public function __invoke(PromptImage $image, string $variant): StreamedResponse
    {
        abort_unless($image->visibility === 'published' && $image->processing_status === 'ready'
            && Prompt::visibleToPublic()->whereKey($image->prompt_id)
                ->where('published_version_id', $image->prompt_version_id)->exists(), 404);

        [$disk, $path] = $variant === 'thumbnail'
            ? [$image->thumbnail_disk, $image->thumbnail_path]
            : [$image->disk, $image->path];

        abort_unless($path && $disk === config('prompt-images.private_disk')
            && Storage::disk($disk)->exists($path), 404);

        return Storage::disk($disk)->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
