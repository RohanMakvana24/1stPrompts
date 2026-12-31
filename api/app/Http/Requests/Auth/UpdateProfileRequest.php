<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($this->user()->getKey()),
            ],
            'business_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            // Profile updates can never change authorization attributes.
            'role' => ['prohibited'],
            'roles' => ['prohibited'],
            'permissions' => ['prohibited'],
            'is_active' => ['prohibited'],
            'plan' => ['prohibited'],
            'password' => ['prohibited'],
            'password_confirmation' => ['prohibited'],
            'avatar' => ['prohibited'],
            'google_id' => ['prohibited'],
            'google_email' => ['prohibited'],
            'google_avatar_url' => ['prohibited'],
            'password_configured' => ['prohibited'],
        ];
    }
}
