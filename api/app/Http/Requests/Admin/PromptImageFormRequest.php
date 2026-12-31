<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Shared image validation rules for prompt preview uploads. The
 * mimes rule sniffs the real file contents and dimensions are read
 * from the decoded header, so disguised or executable uploads are
 * rejected before anything is stored. Actual decoding, EXIF
 * handling, and format enforcement happen in ImageProcessingService.
 */
abstract class PromptImageFormRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return list<string>
     */
    protected function imageRules(): array
    {
        $maxKb = (int) config('prompt-images.max_size_kb', 5120);

        return [
            'file',
            'mimes:jpeg,jpg,png,webp',
            'max:'.$maxKb,
            'dimensions:min_width='.(int) config('prompt-images.min_width', 100)
                .',min_height='.(int) config('prompt-images.min_height', 100)
                .',max_width='.(int) config('prompt-images.max_width', 4096)
                .',max_height='.(int) config('prompt-images.max_height', 4096),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        $maxKb = (int) config('prompt-images.max_size_kb', 5120);

        return [
            'image.mimes' => 'Only JPEG, PNG and WebP images are supported.',
            'image.max' => 'The image must not be larger than '.$maxKb.' KB.',
            'image.dimensions' => 'The image dimensions are not supported.',
            'images.mimes' => 'Only JPEG, PNG and WebP images are supported.',
            'images.max' => 'Each image must not be larger than '.$maxKb.' KB.',
            'images.dimensions' => 'The image dimensions are not supported.',
        ];
    }
}
