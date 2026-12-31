<?php

namespace App\Http\Resources;

use App\Models\Tag;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Tag
 */
class TagResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $tag = $this->resource;

        return [
            'id' => (int) $tag->id,
            'name' => $tag->name,
            'slug' => $tag->slug,
            'description' => $tag->description,
            'sort_order' => (int) $tag->sort_order,
            'usage_count' => isset($tag->usage_count) ? (int) $tag->usage_count : 0,
        ];
    }
}
