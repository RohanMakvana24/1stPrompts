<?php

namespace App\Policies;

use App\Enums\PromptStatus;
use App\Models\Prompt;
use App\Models\PromptVersion;
use App\Models\User;

class PromptPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('prompts.view');
    }

    public function view(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.view');
    }

    public function create(User $actor): bool
    {
        return $actor->checkPermissionTo('prompts.create');
    }

    /**
     * Editors can edit drafts only. Users who cannot publish or archive
     * are prevented from modifying published or archived prompts directly.
     */
    public function update(User $actor, Prompt $prompt): bool
    {
        if (! $actor->checkPermissionTo('prompts.edit')) {
            return false;
        }

        if ($prompt->status === PromptStatus::Draft) {
            return true;
        }

        return $this->canManagePublishedLifecycle($actor);
    }

    public function delete(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.delete');
    }

    public function restore(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.restore');
    }

    public function publish(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.publish');
    }

    public function archive(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.archive');
    }

    public function duplicate(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.duplicate');
    }

    public function reorder(User $actor): bool
    {
        return $actor->checkPermissionTo('prompts.reorder');
    }

    public function manageFeatured(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.manage-featured');
    }

    public function manageTrending(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.manage-trending');
    }

    public function manageAccess(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.manage-access');
    }

    /**
     * Users without publish privileges (e.g. Editors) may only manage
     * preview images on editable draft prompts.
     */
    public function manageImages(User $actor, Prompt $prompt): bool
    {
        if (! $actor->checkPermissionTo('prompts.manage-images')) {
            return false;
        }

        if ($prompt->status === PromptStatus::Draft) {
            return true;
        }

        return $this->canManagePublishedLifecycle($actor);
    }

    /**
     * Authorized users may view versions. Users without publish privileges
     * (e.g. Editors) can only view versions of non-premium draft prompts or
     * unpublished draft versions they are allowed to edit.
     */
    public function viewVersions(User $actor, Prompt $prompt, ?PromptVersion $version = null): bool
    {
        if (! $actor->checkPermissionTo('prompts.view-versions')) {
            return false;
        }

        if ($this->canManagePublishedLifecycle($actor)) {
            return true;
        }

        if ($prompt->isPremium() && ! $actor->checkPermissionTo('prompts.manage-access')) {
            return false;
        }

        if ($version !== null && (int) $version->prompt_id !== (int) $prompt->id) {
            return false;
        }

        if ($version !== null && $prompt->published_version_id !== null && (int) $version->id === (int) $prompt->published_version_id) {
            return false;
        }

        return $prompt->status === PromptStatus::Draft;
    }

    public function restoreVersions(User $actor, Prompt $prompt): bool
    {
        return $actor->checkPermissionTo('prompts.restore-versions');
    }

    private function canManagePublishedLifecycle(User $actor): bool
    {
        return $actor->checkPermissionTo('prompts.publish')
            || $actor->checkPermissionTo('prompts.archive');
    }
}
