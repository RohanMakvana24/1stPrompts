<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromptAccessType;
use App\Enums\PromptType;
use App\Support\PromptCustomization;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePromptRequest extends FormRequest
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
        $prompt = $this->route('prompt');
        $promptId = is_object($prompt) ? $prompt->getKey() : (int) $prompt;

        return [
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'slug' => ['sometimes', 'required', 'string', 'max:255', Rule::unique('prompts', 'slug')->ignore($promptId)],
            'short_description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'category_id' => ['sometimes', 'nullable', 'integer', Rule::exists('categories', 'id')->whereNull('deleted_at')],
            'tag_ids' => ['sometimes', 'array', 'max:50'],
            'tag_ids.*' => ['integer', 'distinct', Rule::exists('tags', 'id')->whereNull('deleted_at')],
            'prompt_type' => ['sometimes', 'string', Rule::in(PromptType::values())],
            'access_type' => ['sometimes', 'string', Rule::in(PromptAccessType::values())],
            'ai_model' => ['sometimes', 'nullable', 'string', 'max:100'],
            'aspect_ratio' => ['sometimes', 'nullable', 'string', 'max:32', 'regex:/^[0-9]+:[0-9]+$|^(square|portrait|landscape|auto|custom)$/i'],
            'language' => ['sometimes', 'nullable', 'string', 'max:20'],
            'difficulty_level' => ['sometimes', 'nullable', 'string', 'max:32'],
            'style' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_featured' => ['sometimes', 'boolean'],
            'is_trending' => ['sometimes', 'boolean'],
            'allow_customization' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'seo_title' => ['sometimes', 'nullable', 'string', 'max:255'],
            'seo_description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'template_content' => ['sometimes', 'required', 'string', 'max:50000'],
            'negative_prompt' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'change_notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'edit_token' => ['sometimes', 'string', 'size:64'],
            'expected_updated_at' => ['sometimes', 'nullable', 'date'],
            // Explicitly disallow lifecycle, ownership, and engagement writes.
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
