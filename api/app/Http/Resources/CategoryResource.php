<?php

namespace App\Http\Resources;

use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin Category
 */
class CategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $category = $this->resource;
        $parent = $category->relationLoaded('parent') ? $category->parent : null;

        return [
            'id' => (int) $category->id,
            'name' => $category->name,
            'slug' => $category->slug,
            'description' => $category->description,
            'icon' => $category->icon,
            'image_url' => $category->image_path
                ? Storage::disk(config('catalog.image_disk', 'public'))->url($category->image_path)
                : null,
            'is_featured' => (bool) $category->is_featured,
            'sort_order' => (int) $category->sort_order,
            'prompt_count' => isset($category->prompt_count) ? (int) $category->prompt_count : 0,
            'prompt_tags' => $this->whenLoaded('publicCatalogPrompts', fn () => $category->publicCatalogPrompts
                ->mapWithKeys(fn ($prompt) => [$prompt->slug => $prompt->tags->pluck('slug')])),
            'parent' => $parent instanceof Category
                ? [
                    'id' => (int) $parent->id,
                    'name' => $parent->name,
                    'slug' => $parent->slug,
                ]
                : null,
        ];
    }
}
