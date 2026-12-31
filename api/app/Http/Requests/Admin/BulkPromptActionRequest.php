<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromptAccessType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BulkPromptActionRequest extends FormRequest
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
        $action = $this->input('action');

        return [
            'action' => ['required', 'string', Rule::in([
                'publish',
                'unpublish',
                'archive',
                'unarchive',
                'delete',
                'restore',
                'feature',
                'unfeature',
                'trend',
                'untrend',
                'set_access',
                'set_category',
            ])],
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer', 'distinct', 'min:1'],
            'access_type' => [
                Rule::requiredIf($action === 'set_access'),
                'nullable',
                'string',
                Rule::in(PromptAccessType::values()),
            ],
            'category_id' => [
                Rule::requiredIf($action === 'set_category'),
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->whereNull('deleted_at'),
            ],
            'published_at' => ['nullable', 'date'],
        ];
    }
}
