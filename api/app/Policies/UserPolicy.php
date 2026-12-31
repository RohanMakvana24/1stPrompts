<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('users.view');
    }

    public function view(User $actor, User $target): bool
    {
        return $actor->checkPermissionTo('users.view') && ! $target->isAdministrator();
    }

    public function create(User $actor): bool
    {
        return $actor->checkPermissionTo('users.create');
    }

    public function update(User $actor, User $target): bool
    {
        return $actor->checkPermissionTo('users.update') && ! $target->isAdministrator();
    }

    public function delete(User $actor, User $target): bool
    {
        return $actor->checkPermissionTo('users.delete') && ! $target->isAdministrator();
    }

    public function changeStatus(User $actor, User $target): bool
    {
        return $actor->checkPermissionTo('users.update') && ! $target->isAdministrator();
    }

    public function sendPasswordReset(User $actor, User $target): bool
    {
        return $actor->checkPermissionTo('users.update') && ! $target->isAdministrator();
    }
}
