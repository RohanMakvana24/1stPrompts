<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * @mixin User
 */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $this->resource;
        $roles = $user->relationLoaded('roles') ? $user->roles : $user->roles()->get();
        $roleNames = $roles->pluck('name')->values()->all();
        $primaryRole = $user->primaryRoleName();

        return [
            'id' => (int) $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'avatar_url' => $user->avatar
                ? (Str::startsWith($user->avatar, ['http://', 'https://'])
                    ? $user->avatar
                    : Storage::disk('public')->url($user->avatar))
                : null,
            'email_verified' => $user->hasVerifiedEmail(),
            'email_verified_at' => $user->email_verified_at?->toISOString(),
            'is_active' => (bool) $user->is_active,
            'role' => $primaryRole,
            'role_slug' => Str::slug($primaryRole, '_'),
            'roles' => $roleNames,
            'is_admin' => $user->isAdministrator(),
            'plan' => $user->plan ?? 'free',
            'business_name' => $user->business_name,
            'google_linked' => ! empty($user->google_id),
            'last_login_at' => $user->last_login_at?->toISOString(),
            'last_login_ip' => $user->last_login_ip,
            'created_at' => $user->created_at?->toISOString(),
            'updated_at' => $user->updated_at?->toISOString(),
        ];
    }
}
