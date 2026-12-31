<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\Activitylog\Models\Activity;

/**
 * @mixin Activity
 */
class ActivityLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $activity = $this->resource;
        $causer = $activity->causer;
        $subject = $activity->subject;

        return [
            'id' => (int) $activity->id,
            'log_name' => $activity->log_name,
            'event' => $activity->event,
            'description' => $activity->description,
            'causer' => $causer ? [
                'id' => (int) $causer->getKey(),
                'name' => $causer->name ?? null,
                'email' => $causer->email ?? null,
            ] : null,
            'subject_type' => $activity->subject_type ? class_basename($activity->subject_type) : null,
            'subject_id' => $activity->subject_id,
            'subject_label' => $subject ? ($subject->name ?? $subject->email ?? null) : null,
            'properties' => $activity->properties ?? [],
            'ip_address' => $activity->ip_address,
            'created_at' => $activity->created_at?->toISOString(),
        ];
    }
}
