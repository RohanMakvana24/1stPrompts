<?php

namespace App\Http\Resources;

use App\Models\Prompt;
use Illuminate\Http\Request;

/**
 * Full admin detail resource. Template content is gated by explicit authorization flags.
 *
 * @mixin Prompt
 */
class AdminPromptResource extends AdminPromptListResource
{
    public function __construct(
        mixed $resource,
        private readonly bool $includePublishedContent = false,
        private readonly bool $includeDraftContent = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $prompt = $this->resource;

        return array_merge(parent::toArray($request), [
            'edit_token' => $prompt->editToken(),
            'description' => $prompt->description,
            'seo_title' => $prompt->seo_title,
            'seo_description' => $prompt->seo_description,
            'images' => $prompt->relationLoaded('images')
                ? PromptImageResource::collection($prompt->images)->toArray($request)
                : [],
            'published_version' => $prompt->relationLoaded('publishedVersion') && $prompt->publishedVersion
                ? (new PromptVersionResource(
                    $prompt->publishedVersion,
                    $this->includePublishedContent,
                    $prompt->published_version_id,
                    $prompt->draft_version_id,
                ))->toArray($request)
                : null,
            'draft_version' => $prompt->relationLoaded('draftVersion') && $prompt->draftVersion
                ? (new PromptVersionResource(
                    $prompt->draftVersion,
                    $this->includeDraftContent,
                    $prompt->published_version_id,
                    $prompt->draft_version_id,
                ))->toArray($request)
                : null,
            'pending_changes' => $this->includeDraftContent
                && $prompt->relationLoaded('draftVersion')
                && $prompt->draftVersion
                && is_array($prompt->draftVersion->settings['pending_metadata'] ?? null)
                    ? $prompt->draftVersion->settings['pending_metadata']
                    : null,
            'updated_by' => $prompt->updated_by !== null ? (int) $prompt->updated_by : null,
            'updater' => $prompt->relationLoaded('updater') && $prompt->updater
                ? [
                    'id' => (int) $prompt->updater->id,
                    'name' => $prompt->updater->name,
                ]
                : null,
        ]);
    }
}
