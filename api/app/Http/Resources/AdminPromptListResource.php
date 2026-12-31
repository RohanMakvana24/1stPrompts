<?php

namespace App\Http\Resources;

use App\Models\Prompt;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Lightweight listing resource. Never returns template_content or negative_prompt.
 *
 * @mixin Prompt
 */
class AdminPromptListResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $prompt = $this->resource;

        return [
            'id' => (int) $prompt->id,
            'title' => $prompt->title,
            'slug' => $prompt->slug,
            'short_description' => $prompt->short_description,
            'category_id' => $prompt->category_id !== null ? (int) $prompt->category_id : null,
            'category' => $prompt->relationLoaded('category') && $prompt->category
                ? [
                    'id' => (int) $prompt->category->id,
                    'name' => $prompt->category->name,
                    'slug' => $prompt->category->slug,
                    'parent_id' => $prompt->category->parent_id !== null ? (int) $prompt->category->parent_id : null,
                    'is_active' => (bool) $prompt->category->is_active,
                ]
                : null,
            'tags' => $prompt->relationLoaded('tags')
                ? $prompt->tags->map(fn ($tag) => [
                    'id' => (int) $tag->id,
                    'name' => $tag->name,
                    'slug' => $tag->slug,
                ])->values()->all()
                : [],
            'primary_image' => $prompt->relationLoaded('primaryImage') && $prompt->primaryImage
                ? (new PromptImageResource($prompt->primaryImage))->toArray($request)
                : null,
            'prompt_type' => $prompt->prompt_type?->value ?? (string) $prompt->prompt_type,
            'access_type' => $prompt->access_type?->value ?? (string) $prompt->access_type,
            'status' => $prompt->status?->value ?? (string) $prompt->status,
            'is_scheduled' => $prompt->isPublished() && $prompt->published_at !== null && $prompt->published_at->isFuture(),
            'ai_model' => $prompt->ai_model,
            'aspect_ratio' => $prompt->aspect_ratio,
            'language' => $prompt->language,
            'difficulty_level' => $prompt->difficulty_level,
            'style' => $prompt->style,
            'is_featured' => (bool) $prompt->is_featured,
            'is_trending' => (bool) $prompt->is_trending,
            'allow_customization' => (bool) $prompt->allow_customization,
            'sort_order' => (int) $prompt->sort_order,
            'view_count' => (int) $prompt->view_count,
            'copy_count' => (int) $prompt->copy_count,
            'favorite_count' => (int) $prompt->favorite_count,
            'published_version_id' => $prompt->published_version_id !== null ? (int) $prompt->published_version_id : null,
            'draft_version_id' => $prompt->draft_version_id !== null ? (int) $prompt->draft_version_id : null,
            'has_unpublished_changes' => $prompt->draft_version_id !== null && $prompt->draft_version_id !== $prompt->published_version_id,
            'published_at' => $prompt->published_at?->toISOString(),
            'trashed' => $prompt->trashed(),
            'created_by' => $prompt->created_by !== null ? (int) $prompt->created_by : null,
            'creator' => $prompt->relationLoaded('creator') && $prompt->creator
                ? [
                    'id' => (int) $prompt->creator->id,
                    'name' => $prompt->creator->name,
                ]
                : null,
            'created_at' => $prompt->created_at?->toISOString(),
            'updated_at' => $prompt->updated_at?->toISOString(),
            'deleted_at' => $prompt->deleted_at?->toISOString(),
        ];
    }
}
