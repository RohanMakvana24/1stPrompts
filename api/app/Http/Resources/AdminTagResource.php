<?php

namespace App\Http\Resources;

use App\Models\Tag;
use Illuminate\Http\Request;

/**
 * @mixin Tag
 */
class AdminTagResource extends TagResource
{
    public function toArray(Request $request): array
    {
        $tag = $this->resource;

        return array_merge(parent::toArray($request), [
            'is_active' => (bool) $tag->is_active,
            'trashed' => $tag->trashed(),
            'created_by' => $tag->created_by !== null ? (int) $tag->created_by : null,
            'updated_by' => $tag->updated_by !== null ? (int) $tag->updated_by : null,
            'creator' => $tag->relationLoaded('creator') && $tag->creator
                ? $tag->creator->name
                : null,
            'created_at' => $tag->created_at?->toISOString(),
            'updated_at' => $tag->updated_at?->toISOString(),
            'deleted_at' => $tag->deleted_at?->toISOString(),
        ]);
    }
}
