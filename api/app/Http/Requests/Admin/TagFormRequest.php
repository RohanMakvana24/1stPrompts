<?php

namespace App\Http\Requests\Admin;

use App\Models\Tag;
use App\Support\TaxonomySlug;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Validator;

/**
 * Shared validation for creating and updating tags, including trimmed
 * input, unicode-safe slugs and case-insensitive duplicate prevention.
 */
abstract class TagFormRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => [$this->isMethod('POST') ? 'required' : 'sometimes', 'string', 'min:1', 'max:60'],
            'slug' => ['sometimes', 'nullable', 'string', 'min:1', 'max:140', 'alpha_dash'],
            'description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $user = Auth::user();

        $name = trim((string) $this->input('name', ''));

        // Collapse accidental repeated whitespace ("food  photography") but
        // only for names that were actually supplied, so partial updates
        // keep the current value.
        if ($this->has('name')) {
            $name = preg_replace('/\s+/u', ' ', $name) ?? $name;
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

        if (! $user?->checkPermissionTo('tags.manage-status')) {
            $this->getInputSource()->remove('is_active');
        }

        if (! $user?->checkPermissionTo('tags.reorder')) {
            $this->getInputSource()->remove('sort_order');
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                $this->validateUnique($validator);
            },
        ];
    }

    private function validateUnique(Validator $validator): void
    {
        $tag = $this->route('tag');
        $name = (string) $this->input('name', '');
        $slug = (string) $this->input('slug', '');

        if ($name !== '') {
            $conflict = Tag::withTrashed()
                ->whereRaw('lower(name) = ?', [mb_strtolower($name, 'UTF-8')])
                ->when($tag instanceof Tag, fn ($query) => $query->whereKeyNot($tag->getKey()))
                ->first();

            if ($conflict instanceof Tag) {
                $validator->errors()->add(
                    'name',
                    $conflict->trashed()
                        ? 'A deleted tag with this name already exists. Restore it instead.'
                        : 'This tag already exists.'
                );
            }
        }

        if ($slug !== '') {
            $conflict = Tag::withTrashed()
                ->where('slug', $slug)
                ->when($tag instanceof Tag, fn ($query) => $query->whereKeyNot($tag->getKey()))
                ->first();

            if ($conflict instanceof Tag) {
                $validator->errors()->add(
                    'slug',
                    $conflict->trashed()
                        ? 'A deleted tag already uses this slug. Restore it instead.'
                        : 'This slug is already taken.'
                );
            }
        } elseif (! $tag instanceof Tag || $this->has('slug')) {
            // Partial updates without a slug keep the existing value.
            $validator->errors()->add('slug', 'Please provide a slug; it could not be generated from the name.');
        }
    }
}
