<?php

namespace App\Http\Resources;

use App\Models\Category;
use Illuminate\Http\Request;

/**
 * @mixin Category
 */
class AdminCategoryResource extends CategoryResource
{
    public function toArray(Request $request): array
    {
        $category = $this->resource;

        return array_merge(parent::toArray($request), [
            'parent_id' => $category->parent_id !== null ? (int) $category->parent_id : null,
            'is_active' => (bool) $category->is_active,
            'image_path' => $category->image_path,
            'children_count' => isset($category->children_count) ? (int) $category->children_count : 0,
            'trashed' => $category->trashed(),
            'created_by' => $category->created_by !== null ? (int) $category->created_by : null,
            'updated_by' => $category->updated_by !== null ? (int) $category->updated_by : null,
            'creator' => $category->relationLoaded('creator') && $category->creator
                ? $category->creator->name
                : null,
            'created_at' => $category->created_at?->toISOString(),
            'updated_at' => $category->updated_at?->toISOString(),
            'deleted_at' => $category->deleted_at?->toISOString(),
        ]);
    }
}
