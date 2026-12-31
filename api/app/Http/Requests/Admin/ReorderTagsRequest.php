<?php

namespace App\Http\Requests\Admin;

use App\Models\Tag;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ReorderTagsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->checkPermissionTo('tags.reorder') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.id' => [
                'required',
                'integer',
                Rule::exists('tags', 'id')->whereNull('deleted_at'),
            ],
            'items.*.sort_order' => ['required', 'integer', 'min:0', 'max:100000'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                $items = $this->input('items', []);

                if (! is_array($items) || $items === []) {
                    return;
                }

                $ids = array_map(fn ($item) => (int) ($item['id'] ?? 0), $items);

                if (count($ids) !== count(array_unique($ids))) {
                    $validator->errors()->add('items', 'The same tag cannot be reordered twice in one request.');

                    return;
                }

                $found = Tag::query()->whereIn('id', $ids)->count();

                if ($found !== count($ids)) {
                    $validator->errors()->add('items', 'One or more tags no longer exist.');
                }
            },
        ];
    }
}
