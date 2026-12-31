<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;

/**
 * @mixin Role
 */
class RoleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $role = $this->resource;
        $permissions = $role->relationLoaded('permissions')
            ? $role->permissions->pluck('name')->sort()->values()->all()
            : $role->permissions()->pluck('name')->sort()->values()->all();

        $isSystem = in_array($role->name, config('rbac.system_roles', []), true);
        $isProtected = in_array($role->name, config('rbac.protected_roles', []), true);
        $usersCount = $role->users_count ?? $role->users()->count();

        return [
            'id' => (int) $role->id,
            'name' => $role->name,
            'slug' => Str::slug($role->name, '_'),
            'guard_name' => $role->guard_name,
            'is_system' => $isSystem,
            'is_protected' => $isProtected,
            'is_editable' => ! $isProtected,
            'is_deletable' => ! $isSystem && $usersCount === 0,
            'users_count' => (int) $usersCount,
            'permissions' => $permissions,
            'permissions_count' => count($permissions),
            'created_at' => $role->created_at?->toISOString(),
            'updated_at' => $role->updated_at?->toISOString(),
        ];
    }
}
