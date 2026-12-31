<?php

namespace App\Http\Resources;

use App\Models\PromptVersion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin PromptVersion
 */
class PromptVersionResource extends JsonResource
{
    public function __construct(
        mixed $resource,
        private readonly bool $includeContent = false,
        private readonly ?int $publishedVersionId = null,
        private readonly ?int $draftVersionId = null,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $version = $this->resource;

        $data = [
            'id' => (int) $version->id,
            'prompt_id' => (int) $version->prompt_id,
            'version_number' => (int) $version->version_number,
            'change_notes' => $version->change_notes,
            'is_published' => $this->publishedVersionId !== null && (int) $version->id === $this->publishedVersionId,
            'is_draft' => $this->draftVersionId !== null && (int) $version->id === $this->draftVersionId,
            'created_by' => $version->created_by !== null ? (int) $version->created_by : null,
            'creator' => $version->relationLoaded('creator') && $version->creator
                ? [
                    'id' => (int) $version->creator->id,
                    'name' => $version->creator->name,
                ]
                : null,
            'created_at' => $version->created_at?->toISOString(),
            'updated_at' => $version->updated_at?->toISOString(),
        ];

        if ($this->includeContent) {
            $data['template_content'] = $version->template_content;
            $data['negative_prompt'] = $version->negative_prompt;
            $data['customization_schema'] = $version->customization_schema;
            $data['settings'] = $version->settings;
        }

        return $data;
    }
}
