<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BulkStorePromptImagesRequest;
use App\Http\Requests\Admin\ReplacePromptImageRequest;
use App\Http\Requests\Admin\StorePromptImageRequest;
use App\Http\Requests\Admin\UpdatePromptImageRequest;
use App\Http\Resources\PromptImageResource;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Services\PromptImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PromptImageController extends Controller
{
    public function __construct(
        private readonly PromptImageService $promptImages,
    ) {}

    public function index(Prompt $prompt): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $images = $this->promptImages->effectiveImages($prompt);

        return response()->json([
            'success' => true,
            'message' => 'Preview images loaded.',
            'data' => PromptImageResource::collection($images),
        ]);
    }

    public function store(StorePromptImageRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $image = $this->promptImages->store(
            $prompt,
            $request->file('image'),
            $request->validated('alt_text'),
            (bool) $request->validated('is_primary', false),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Image uploaded successfully.',
            'data' => new PromptImageResource($image),
        ], 201);
    }

    public function bulkStore(BulkStorePromptImagesRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $created = $this->promptImages->bulkStore(
            $prompt,
            $request->file('images'),
            $request->validated('alt_texts'),
            $request->validated('primary_index', null),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => count($created).' image(s) uploaded successfully.',
            'data' => PromptImageResource::collection($created),
        ], 201);
    }

    public function update(UpdatePromptImageRequest $request, Prompt $prompt, PromptImage $image): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $updated = $this->promptImages->update(
            $prompt,
            $image,
            $request->validated(),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Image updated.',
            'data' => new PromptImageResource($updated),
        ]);
    }

    public function replace(ReplacePromptImageRequest $request, Prompt $prompt, PromptImage $image): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $updated = $this->promptImages->replace(
            $prompt,
            $image,
            $request->file('image'),
            $request->validated(),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Image replaced successfully.',
            'data' => new PromptImageResource($updated),
        ]);
    }

    public function destroy(Request $request, Prompt $prompt, PromptImage $image): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $this->promptImages->delete($prompt, $image, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Image deleted.',
        ]);
    }

    public function primary(Prompt $prompt, PromptImage $image): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $updated = $this->promptImages->setPrimary($prompt, $image, request()->user());

        return response()->json([
            'success' => true,
            'message' => 'Primary image updated.',
            'data' => new PromptImageResource($updated),
        ]);
    }

    public function reorder(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageImages', $prompt);

        $imageIds = $request->validate([
            'image_ids' => ['required', 'array', 'min:1'],
            'image_ids.*' => ['integer', 'distinct', 'exists:prompt_images,id'],
        ])['image_ids'];

        $ordered = $this->promptImages->reorder($prompt, $imageIds, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Image order saved.',
            'data' => PromptImageResource::collection($ordered),
        ]);
    }

    /**
     * Authorized private preview download. Only an actor authorized to
     * manage the prompt's images may fetch a private (non-public) asset.
     */
    public function preview(Request $request, Prompt $prompt, PromptImage $image)
    {
        $this->authorize('manageImages', $prompt);

        if (! $image->exists || (int) $image->prompt_id !== (int) $prompt->id) {
            abort(404, 'Image not found.');
        }

        $disk = $image->disk ?? 'public';
        $path = $image->path;

        if ($disk === '' || $path === '' || ! Storage::disk($disk)->exists($path)) {
            abort(404, 'Preview asset not found.');
        }

        $stream = Storage::disk($disk)->readStream($path);

        if ($stream === false || $stream === null) {
            abort(404, 'Preview asset not found.');
        }

        return response()->streamDownload(function () use ($stream) {
            fpassthru($stream);
            fclose($stream);
        }, basename($path), [
            'Content-Type' => $image->mime_type ?? 'application/octet-stream',
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Authorized private thumbnail download.
     */
    public function thumbnail(Request $request, Prompt $prompt, PromptImage $image)
    {
        $this->authorize('manageImages', $prompt);

        if (! $image->exists || (int) $image->prompt_id !== (int) $prompt->id) {
            abort(404, 'Image not found.');
        }

        $disk = $image->thumbnail_disk ?? $image->disk ?? 'public';
        $path = $image->thumbnail_path ?? $image->path;

        if ($disk === '' || $path === '' || ! Storage::disk($disk)->exists($path)) {
            abort(404, 'Thumbnail asset not found.');
        }

        $stream = Storage::disk($disk)->readStream($path);

        if ($stream === false || $stream === null) {
            abort(404, 'Thumbnail asset not found.');
        }

        $mime = $image->mime_type ?? 'application/octet-stream';

        return response()->streamDownload(function () use ($stream) {
            fpassthru($stream);
            fclose($stream);
        }, basename($path), [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
