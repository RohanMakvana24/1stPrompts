<?php

namespace App\Http\Requests\Admin;

class StorePromptImageRequest extends PromptImageFormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'image' => ['required', ...$this->imageRules()],
            'alt_text' => ['nullable', 'string', 'max:255'],
            'is_primary' => ['nullable', 'boolean'],
        ];
    }
}
