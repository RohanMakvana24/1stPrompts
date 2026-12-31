<?php

namespace App\Http\Resources;

use App\Models\PromptImage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Safe image metadata for admin responses. Never exposes absolute
 * server paths, private original paths, or internal disk
 * configuration; preview and thumbnail URLs are generated
 * dynamically through authorized routes.
 *
 * @mixin PromptImage
 */
class PromptImageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $image = $this->resource;

        return [
            'id' => (int) $image->id,
            'url' => $image->previewUrl(admin: true),
            'thumbnail_url' => $image->thumbnailUrl(admin: true),
            'original_filename' => $image->original_filename,
            'mime_type' => $image->mime_type,
            'file_size' => $image->file_size !== null ? (int) $image->file_size : null,
            'width' => $image->width !== null ? (int) $image->width : null,
            'height' => $image->height !== null ? (int) $image->height : null,
            'preview_width' => $image->preview_width !== null ? (int) $image->preview_width : null,
            'preview_height' => $image->preview_height !== null ? (int) $image->preview_height : null,
            'alt_text' => $image->alt_text,
            'is_primary' => (bool) $image->is_primary,
            'sort_order' => (int) $image->sort_order,
            'visibility' => $image->visibility,
            'created_at' => $image->created_at?->toISOString(),
            'updated_at' => $image->updated_at?->toISOString(),
        ];
    }
}
