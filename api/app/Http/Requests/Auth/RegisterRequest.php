<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => is_string($this->name) ? trim($this->name) : $this->name,
            'email' => is_string($this->email) ? Str::lower(trim($this->email)) : $this->email,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
            // Public registration can never choose a role or privilege.
            'role' => ['prohibited'],
            'roles' => ['prohibited'],
            'permissions' => ['prohibited'],
            'is_active' => ['prohibited'],
            'is_admin' => ['prohibited'],
            'plan' => ['prohibited'],
            'email_verified' => ['prohibited'],
            'email_verified_at' => ['prohibited'],
            'verified' => ['prohibited'],
            'google_id' => ['prohibited'],
            'google_email' => ['prohibited'],
            'google_avatar_url' => ['prohibited'],
            'password_configured' => ['prohibited'],
        ];
    }
}
