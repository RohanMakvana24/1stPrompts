<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromptAccessType;
use App\Enums\PromptType;
use App\Support\PromptCustomization;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePromptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255', Rule::unique('prompts', 'slug')],
            'short_description' => ['nullable', 'string', 'max:500'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->whereNull('deleted_at')],
            'tag_ids' => ['nullable', 'array', 'max:50'],
            'tag_ids.*' => ['integer', 'distinct', Rule::exists('tags', 'id')->whereNull('deleted_at')],
            'prompt_type' => ['nullable', 'string', Rule::in(PromptType::values())],
            'access_type' => ['nullable', 'string', Rule::in(PromptAccessType::values())],
            'ai_model' => ['nullable', 'string', 'max:100'],
            'aspect_ratio' => ['nullable', 'string', 'max:32', 'regex:/^[0-9]+:[0-9]+$|^(square|portrait|landscape|auto|custom)$/i'],
            'language' => ['nullable', 'string', 'max:20'],
            'difficulty_level' => ['nullable', 'string', 'max:32'],
            'style' => ['nullable', 'string', 'max:100'],
            'is_featured' => ['nullable', 'boolean'],
            'is_trending' => ['nullable', 'boolean'],
            'allow_customization' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'seo_title' => ['nullable', 'string', 'max:255'],
            'seo_description' => ['nullable', 'string', 'max:500'],
            'template_content' => ['required', 'string', 'max:50000'],
            'negative_prompt' => ['nullable', 'string', 'max:10000'],
            'change_notes' => ['nullable', 'string', 'max:1000'],
            // Explicitly disallow ownership, engagement, status, writes on create.
            'status' => ['prohibited'],
            'published_at' => ['prohibited'],
            'published_version_id' => ['prohibited'],
            'draft_version_id' => ['prohibited'],
            'created_by' => ['prohibited'],
            'updated_by' => ['prohibited'],
            'view_count' => ['prohibited'],
            'copy_count' => ['prohibited'],
            'favorite_count' => ['prohibited'],
            ...PromptCustomization::rules(),
        ];
    }
}
