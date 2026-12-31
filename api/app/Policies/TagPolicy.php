<?php

namespace App\Policies;

use App\Models\Tag;
use App\Models\User;

class TagPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('tags.view');
    }

    public function view(User $actor, Tag $tag): bool
    {
        return $actor->checkPermissionTo('tags.view');
    }

    public function create(User $actor): bool
    {
        return $actor->checkPermissionTo('tags.create');
    }

    public function update(User $actor, Tag $tag): bool
    {
        return $actor->checkPermissionTo('tags.edit');
    }

    public function delete(User $actor, Tag $tag): bool
    {
        return $actor->checkPermissionTo('tags.delete');
    }

    public function restore(User $actor, Tag $tag): bool
    {
        return $actor->checkPermissionTo('tags.restore');
    }

    public function reorder(User $actor): bool
    {
        return $actor->checkPermissionTo('tags.reorder');
    }

    public function changeStatus(User $actor, Tag $tag): bool
    {
        return $actor->checkPermissionTo('tags.manage-status');
    }
}
