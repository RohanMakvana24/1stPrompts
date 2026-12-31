<?php

namespace App\Http\Requests\Admin;

class ReplacePromptImageRequest extends PromptImageFormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'image' => ['required', ...$this->imageRules()],
            'alt_text' => ['nullable', 'string', 'max:255'],
        ];
    }
}
