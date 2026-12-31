<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListPromptsRequest extends FormRequest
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
            'search' => ['nullable', 'string', 'max:200'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'subcategory_id' => ['nullable', 'integer', 'min:1'],
            'tag_ids' => ['nullable', 'array', 'max:50'],
            'tag_ids.*' => ['integer', 'distinct', 'min:1'],
            'status' => ['nullable', 'string', Rule::in(PromptStatus::values())],
            'access_type' => ['nullable', 'string', Rule::in(PromptAccessType::values())],
            'prompt_type' => ['nullable', 'string', Rule::in(PromptType::values())],
            'is_featured' => ['nullable', 'boolean'],
            'is_trending' => ['nullable', 'boolean'],
            'ai_model' => ['nullable', 'string', 'max:100'],
            'aspect_ratio' => ['nullable', 'string', 'max:32'],
            'language' => ['nullable', 'string', 'max:20'],
            'created_by' => ['nullable', 'integer', 'min:1'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'trashed' => ['nullable', 'string', Rule::in(['except', 'with', 'only'])],
            'sort' => ['nullable', 'string', Rule::in([
                'newest',
                'oldest',
                'title_asc',
                'title_desc',
                'most_viewed',
                'most_copied',
                'most_favorited',
                'sort_order',
                'recently_updated',
            ])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
