<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BulkTagActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->checkPermissionTo('tags.manage-status') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'action' => ['required', 'in:activate,deactivate'],
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('tags', 'id')->whereNull('deleted_at'),
            ],
        ];
    }
}
