<?php

namespace App\Http\Requests\Admin;

class BulkStorePromptImagesRequest extends PromptImageFormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $maxCount = (int) config('prompt-images.max_count', 10);

        return [
            'images' => ['required', 'array', 'min:1', 'max:'.$maxCount],
            'images.*' => ['required', ...$this->imageRules()],
            'alt_texts' => ['nullable', 'array', 'max:'.$maxCount],
            'alt_texts.*' => ['nullable', 'string', 'max:255'],
            'primary_index' => ['nullable', 'integer', 'min:0'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge(parent::messages(), [
            'images.max' => 'You can upload at most '.(int) config('prompt-images.max_count', 10).' images at once.',
        ]);
    }
}
