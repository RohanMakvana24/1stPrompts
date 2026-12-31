<?php

namespace App\Policies;

use App\Models\Category;
use App\Models\User;

class CategoryPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('categories.view');
    }

    public function view(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.view');
    }

    public function create(User $actor): bool
    {
        return $actor->checkPermissionTo('categories.create');
    }

    public function update(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.edit');
    }

    public function delete(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.delete');
    }

    public function restore(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.restore');
    }

    public function reorder(User $actor): bool
    {
        return $actor->checkPermissionTo('categories.reorder');
    }

    public function changeStatus(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.manage-status');
    }

    public function changeFeatured(User $actor, Category $category): bool
    {
        return $actor->checkPermissionTo('categories.manage-featured');
    }
}
