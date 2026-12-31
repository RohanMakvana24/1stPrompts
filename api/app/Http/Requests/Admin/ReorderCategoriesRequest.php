<?php

namespace App\Http\Requests\Admin;

use App\Models\Category;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ReorderCategoriesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->checkPermissionTo('categories.reorder') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'parent_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->whereNull('deleted_at'),
            ],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.id' => [
                'required',
                'integer',
                Rule::exists('categories', 'id')->whereNull('deleted_at'),
            ],
            'items.*.sort_order' => ['required', 'integer', 'min:0', 'max:100000'],
        ];
    }

    /**
     * Reordering only renumbers siblings that already share one parent.
     * Moving a category to a different parent is a separate validated edit.
     *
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
                    $validator->errors()->add('items', 'The same category cannot be reordered twice in one request.');

                    return;
                }

                $categories = Category::query()
                    ->withTrashed()
                    ->whereIn('id', $ids)
                    ->get()
                    ->keyBy('id');

                $parentId = $this->has('parent_id') ? $this->input('parent_id') : null;
                $parentId = ($parentId === null || $parentId === '') ? null : (int) $parentId;

                if ($parentId === null && $this->has('parent_id')) {
                    $expected = null;
                } elseif ($parentId !== null) {
                    $expected = $parentId;
                } else {
                    $expected = $categories->first()?->parent_id;
                    $expected = $expected === null ? null : (int) $expected;
                }

                foreach ($ids as $id) {
                    $category = $categories->get($id);

                    if (! $category instanceof Category || $category->trashed()) {
                        $validator->errors()->add('items', 'One or more categories no longer exist.');

                        return;
                    }

                    $actual = $category->parent_id === null ? null : (int) $category->parent_id;

                    if ($actual !== $expected) {
                        $validator->errors()->add(
                            'items',
                            'Only categories that share the same parent can be reordered together. Move the category first, then reorder.'
                        );

                        return;
                    }
                }
            },
        ];
    }
}
