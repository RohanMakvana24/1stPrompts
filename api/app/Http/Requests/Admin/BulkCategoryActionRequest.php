<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BulkCategoryActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        if (! $user) {
            return false;
        }

        return match ($this->input('action')) {
            'activate', 'deactivate' => $user->checkPermissionTo('categories.manage-status'),
            'feature', 'unfeature' => $user->checkPermissionTo('categories.manage-featured'),
            // Unknown actions fall through to the rules so a bad value gets a
            // validation error rather than a misleading 403.
            default => $user->checkPermissionTo('categories.manage-status')
                || $user->checkPermissionTo('categories.manage-featured'),
        };
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'action' => ['required', 'in:activate,deactivate,feature,unfeature'],
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('categories', 'id')->whereNull('deleted_at'),
            ],
        ];
    }
}
