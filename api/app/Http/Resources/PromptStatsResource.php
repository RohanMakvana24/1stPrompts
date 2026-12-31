<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PromptStatsResource extends JsonResource
{
    /**
     * @return array<string, int>
     */
    public function toArray(Request $request): array
    {
        $stats = (array) $this->resource;

        return [
            'total_prompts' => (int) ($stats['total_prompts'] ?? 0),
            'published_prompts' => (int) ($stats['published_prompts'] ?? 0),
            'draft_prompts' => (int) ($stats['draft_prompts'] ?? 0),
            'archived_prompts' => (int) ($stats['archived_prompts'] ?? 0),
            'scheduled_prompts' => (int) ($stats['scheduled_prompts'] ?? 0),
            'free_prompts' => (int) ($stats['free_prompts'] ?? 0),
            'premium_prompts' => (int) ($stats['premium_prompts'] ?? 0),
            'featured_prompts' => (int) ($stats['featured_prompts'] ?? 0),
            'trending_prompts' => (int) ($stats['trending_prompts'] ?? 0),
            'customizable_prompts' => (int) ($stats['customizable_prompts'] ?? 0),
            'standard_prompts' => (int) ($stats['standard_prompts'] ?? 0),
            'trashed_prompts' => (int) ($stats['trashed_prompts'] ?? 0),
            'total_views' => (int) ($stats['total_views'] ?? 0),
            'total_copies' => (int) ($stats['total_copies'] ?? 0),
            'total_favorites' => (int) ($stats['total_favorites'] ?? 0),
        ];
    }
}
