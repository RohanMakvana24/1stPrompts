<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class BulkCreateTagsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->checkPermissionTo('tags.create') ?? false;
    }

    /**
     * Accepts either a comma-separated `input` string or an explicit `names`
     * array. Both are trimmed, empties removed and duplicates collapsed
     * before validation so the controller can report created/skipped clearly.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'names' => ['required', 'array', 'min:1', 'max:50'],
            'names.*' => ['required', 'string', 'min:1', 'max:60'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $names = $this->input('names');

        if (! is_array($names)) {
            $raw = (string) $this->input('input', '');
            $names = preg_split('/[,;\n]+/', $raw) ?: [];
        }

        $clean = [];
        $seen = [];

        foreach ($names as $name) {
            if (! is_string($name)) {
                continue;
            }

            $name = trim(preg_replace('/\s+/u', ' ', $name) ?? $name);

            if ($name === '') {
                continue;
            }

            $key = mb_strtolower($name, 'UTF-8');

            if (isset($seen[$key])) {
                continue;
            }

            $seen[$key] = true;
            $clean[] = $name;
        }

        $this->getInputSource()->remove('input');
        $this->merge(['names' => array_slice($clean, 0, 50)]);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'names.required' => 'Enter at least one tag name.',
            'names.min' => 'Enter at least one tag name.',
            'names.max' => 'You can add up to 50 tags at once.',
            'names.*.max' => 'Tag names must be 60 characters or fewer.',
        ];
    }
}
