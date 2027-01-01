<?php

namespace App\Http\Controllers\Api;

use App\Models\Prompt;
use App\Models\PromptImage;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\UnableToRetrieveMetadata;

class SharedImageController
{
    public function __invoke(string $token)
    {
        $grant = Cache::get('shared-image:'.hash('sha256', $token));
        abort_unless($grant && $grant['expires'] > now()->timestamp, 404);

        if ($grant['kind'] === 'logo-or-photo') {
            $asset = DB::table('customer_media')->where('id', $grant['id'])
                ->where('user_id', $grant['owner'])->firstOrFail();
            $disk = 'media';
            $path = $asset->path.'/download.webp';
        } else {
            $cover = PromptImage::whereKey($grant['id'])->where('visibility', 'published')
                ->where('processing_status', 'ready')->where('is_primary', true)->firstOrFail();
            abort_unless($cover->disk === config('prompt-images.preview_disk')
                && Prompt::visibleToPublic()->whereKey($cover->prompt_id)
                    ->where('published_version_id', $cover->prompt_version_id)->exists(), 404);
            $disk = $cover->disk;
            $path = $cover->path;
        }

        try {
            return Storage::disk($disk)->response($path, 'reference.webp', [
                'Content-Type' => 'image/webp',
                'Cache-Control' => 'no-store, private',
                'X-Content-Type-Options' => 'nosniff',
                'X-Robots-Tag' => 'noindex, nofollow, noarchive',
                'Referrer-Policy' => 'no-referrer',
            ]);
        } catch (UnableToRetrieveMetadata) {
            abort(404);
        }
    }
}
