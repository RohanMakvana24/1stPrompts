<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UploadCategoryImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->checkPermissionTo('categories.edit') ?? false;
    }

    /**
     * The mimes rule inspects the real file contents (not the client file
     * name) and dimensions are read from the decoded image, so disguised or
     * malicious uploads are rejected before anything is stored.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $maxKb = (int) config('catalog.image_max_kb', 5120);

        return [
            'image' => [
                'required',
                'file',
                'mimes:jpeg,jpg,png,webp',
                'max:'.$maxKb,
                'dimensions:min_width='.(int) config('catalog.image_min_width', 16)
                    .',min_height='.(int) config('catalog.image_min_height', 16)
                    .',max_width='.(int) config('catalog.image_max_width', 8000)
                    .',max_height='.(int) config('catalog.image_max_height', 8000),
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'image.mimes' => 'Only JPEG, PNG and WebP images are supported.',
            'image.max' => 'The image must not be larger than '.(int) config('catalog.image_max_kb', 5120).' KB.',
            'image.dimensions' => 'The image dimensions are not supported.',
        ];
    }
}
