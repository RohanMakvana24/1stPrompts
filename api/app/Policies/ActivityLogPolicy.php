<?php

namespace App\Policies;

use App\Models\User;
use Spatie\Activitylog\Models\Activity;

class ActivityLogPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->checkPermissionTo('activity-logs.view');
    }

    public function view(User $actor, Activity $activity): bool
    {
        return $actor->checkPermissionTo('activity-logs.view');
    }
}
