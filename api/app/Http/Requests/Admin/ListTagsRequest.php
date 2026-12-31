<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ListTagsRequest extends FormRequest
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
            'search' => ['sometimes', 'nullable', 'string', 'max:255'],
            'status' => ['sometimes', 'nullable', 'in:active,inactive'],
            'usage' => ['sometimes', 'nullable', 'in:used,unused'],
            'trashed' => ['sometimes', 'nullable', 'in:except,with,only'],
            'sort' => ['sometimes', 'nullable', 'in:name,slug,sort_order,created_at,updated_at,is_active'],
            'direction' => ['sometimes', 'nullable', 'in:asc,desc'],
            'per_page' => ['sometimes', 'integer', 'in:10,15,25,50'],
        ];
    }
}
