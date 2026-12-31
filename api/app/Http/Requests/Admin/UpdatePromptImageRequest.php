<?php

namespace App\Http\Requests\Admin;

class UpdatePromptImageRequest extends PromptImageFormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'alt_text' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
