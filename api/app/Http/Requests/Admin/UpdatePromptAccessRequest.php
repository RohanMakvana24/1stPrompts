<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromptAccessType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePromptAccessRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'access_type' => ['required', 'string', Rule::in(PromptAccessType::values())],
        ];
    }
}
