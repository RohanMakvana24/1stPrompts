<?php

namespace App\Policies;

use App\Models\User;
use Spatie\Permission\Models\Role;

class RolePolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('roles.view') || $actor->checkPermissionTo('permissions.manage');
    }

    public function view(User $actor, Role $role): bool
    {
        return $actor->checkPermissionTo('roles.view');
    }

    public function create(User $actor): bool
    {
        return $actor->checkPermissionTo('roles.create');
    }

    public function update(User $actor, Role $role): bool
    {
        return $actor->checkPermissionTo('roles.update');
    }

    public function delete(User $actor, Role $role): bool
    {
        return $actor->checkPermissionTo('roles.delete');
    }
}
