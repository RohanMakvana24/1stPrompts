<?php

namespace App\Http\Requests\Admin;

use App\Models\Category;
use App\Support\TaxonomySlug;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Shared validation for creating and updating categories, including
 * hierarchy safety (existing parent, no self-parenting, no cycles) and
 * case-insensitive duplicate name prevention inside one parent group.
 */
abstract class CategoryFormRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $categoryId = $this->route('category')?->id;

        return [
            // Name is mandatory on create; updates are partial, so an omitted
            // name keeps the current value.
            'name' => [$this->isMethod('POST') ? 'required' : 'sometimes', 'string', 'min:2', 'max:100'],
            'slug' => ['sometimes', 'nullable', 'string', 'min:1', 'max:140', 'alpha_dash'],
            'parent_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->whereNull('deleted_at'),
            ],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'icon' => ['sometimes', 'nullable', 'string', 'max:64', Rule::in(config('catalog.icons', []))],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'is_featured' => ['sometimes', 'nullable', 'boolean'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $user = Auth::user();

        $name = trim((string) $this->input('name', ''));

        // Only normalise a name that was actually supplied so partial
        // updates are not forced to resend it.
        if ($this->has('name')) {
            $this->merge(['name' => $name]);
        }

        if ($this->filled('slug')) {
            $this->merge(['slug' => TaxonomySlug::normalize((string) $this->input('slug'))]);
        } elseif ($this->isMethod('POST') && ! $this->has('slug')) {
            $slug = TaxonomySlug::make($name);

            if ($slug !== null) {
                $this->merge(['slug' => $slug]);
            }
        }

        if ($this->filled('description')) {
            $this->merge(['description' => trim((string) $this->input('description'))]);
        }

        if ($this->filled('icon')) {
            $this->merge(['icon' => strtolower(trim((string) $this->input('icon')))]);
        }

        // Privileged fields are never writable through an ordinary
        // create/update request without the matching permission. JSON
        // payloads live in the JSON input source, not the form request bag,
        // so the strip must target getInputSource().
        if (! $user?->checkPermissionTo('categories.manage-status')) {
            $this->getInputSource()->remove('is_active');
        }

        if (! $user?->checkPermissionTo('categories.manage-featured')) {
            $this->getInputSource()->remove('is_featured');
        }

        if (! $user?->checkPermissionTo('categories.reorder')) {
            $this->getInputSource()->remove('sort_order');
        }
    }

    /**
     * @param  Closure(string): ?string  $fails
     * @return array<string, mixed>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                $this->validateHierarchy($validator);
                $this->validateUniqueName($validator);
                $this->validateUniqueSlug($validator);
            },
        ];
    }

    private function validateHierarchy(Validator $validator): void
    {
        if ($validator->errors()->has('parent_id')) {
            return;
        }

        $parentId = $this->input('parent_id');

        if ($parentId === null || $parentId === '') {
            return;
        }

        $category = $this->route('category');

        if (! $category instanceof Category) {
            return;
        }

        if ((int) $parentId === (int) $category->id) {
            $validator->errors()->add('parent_id', 'A category cannot be its own parent.');

            return;
        }

        $parent = Category::query()->find($parentId);

        if (! $parent instanceof Category) {
            $validator->errors()->add('parent_id', 'The selected parent category does not exist.');

            return;
        }

        if ($parent->trashed()) {
            $validator->errors()->add('parent_id', 'The selected parent category has been deleted.');

            return;
        }

        if ($category->isAncestorOf($parent)) {
            $validator->errors()->add('parent_id', 'A category cannot be moved under one of its own subcategories.');
        }
    }

    private function validateUniqueName(Validator $validator): void
    {
        $name = (string) $this->input('name', '');

        if ($name === '') {
            return;
        }

        $category = $this->route('category');

        if ($category instanceof Category && ! $this->has('parent_id')) {
            // Partial updates keep the current parent when none is sent.
            $parentId = $category->parent_id;
        } else {
            $parentId = $this->input('parent_id');
            $parentId = ($parentId === null || $parentId === '') ? null : (int) $parentId;
        }

        $conflict = Category::withTrashed()
            ->whereRaw('lower(name) = ?', [mb_strtolower($name, 'UTF-8')])
            ->when(
                $parentId === null,
                fn ($query) => $query->whereNull('parent_id'),
                fn ($query) => $query->where('parent_id', $parentId)
            )
            ->when(
                $category instanceof Category,
                fn ($query) => $query->whereKeyNot($category->getKey())
            )
            ->first();

        if ($conflict instanceof Category) {
            $validator->errors()->add(
                'name',
                $conflict->trashed()
                    ? 'A deleted category with this name exists in the same location. Restore it instead.'
                    : 'A category with this name already exists in the same location.'
            );
        }
    }

    private function validateUniqueSlug(Validator $validator): void
    {
        $slug = (string) $this->input('slug', '');
        $category = $this->route('category');

        if ($slug === '') {
            // A partial update without a slug keeps the existing value.
            if ($category instanceof Category && ! $this->has('slug')) {
                return;
            }

            $validator->errors()->add('slug', 'Please provide a slug; it could not be generated from the name.');

            return;
        }

        if (TaxonomySlug::isReserved($slug)) {
            $validator->errors()->add('slug', 'This slug is reserved. Please choose another.');

            return;
        }

        $conflict = Category::withTrashed()
            ->where('slug', $slug)
            ->when(
                $category instanceof Category,
                fn ($query) => $query->whereKeyNot($category->getKey())
            )
            ->first();

        if ($conflict instanceof Category) {
            $validator->errors()->add(
                'slug',
                $conflict->trashed()
                    ? 'A deleted category already uses this slug. Restore it instead.'
                    : 'This slug is already taken.'
            );
        }
    }
}
