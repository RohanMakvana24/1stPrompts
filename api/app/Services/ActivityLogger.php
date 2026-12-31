<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Activity;

class ActivityLogger
{
    private const SENSITIVE_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'new_password',
        'token',
        'access_token',
        'refresh_token',
        'id_token',
        'authorization_code',
        'code_verifier',
        'remember_token',
        'session_id',
        'secret',
        'client_secret',
        'google_id',
        'provider_user_id',
        'external_auth_id',
        'template_content',
        'negative_prompt',
        'customization_schema',
        'private_media_url',
    ];

    /**
     * Write an activity log entry. Sensitive keys are always stripped.
     */
    public function log(
        string $logName,
        string $description,
        ?Model $subject = null,
        array $properties = [],
        ?User $causer = null,
        ?string $event = null,
    ): Activity {
        $logger = activity($logName)->withProperties($this->sanitize($properties));

        if ($subject) {
            $logger->performedOn($subject);
        }

        if ($event) {
            $logger->event($event);
        }

        $causer ??= auth()->user();
        if ($causer instanceof User) {
            $logger->causedBy($causer);
        } else {
            $logger->causedByAnonymous();
        }

        $ip = request()->ip();

        /** @var Activity $activity */
        $activity = $logger->tap(function ($activity) use ($ip) {
            if (property_exists($activity, 'ip_address') || $activity instanceof Activity) {
                $activity->ip_address = $ip;
            }
        })->log($description);

        return $activity;
    }

    private function sanitize(array $properties): array
    {
        $clean = [];

        foreach ($properties as $key => $value) {
            if (is_string($key) && in_array(strtolower($key), self::SENSITIVE_KEYS, true)) {
                continue;
            }

            if (is_array($value)) {
                $clean[$key] = $this->sanitize($value);

                continue;
            }

            if (is_object($value) && ! $value instanceof \Stringable) {
                continue;
            }

            $clean[$key] = $value;
        }

        return $clean;
    }
}
