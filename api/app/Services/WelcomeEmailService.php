<?php

namespace App\Services;

use App\Mail\WelcomeMail;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Throwable;

class WelcomeEmailService
{
    /**
     * Claim and send the welcome email once per customer. Delivery failures
     * are reported but never break a successful signup or login.
     */
    public function sendOnce(User $user): bool
    {
        $claimed = User::query()
            ->whereKey($user->getKey())
            ->whereNull('welcome_email_sent_at')
            ->update(['welcome_email_sent_at' => now()]);

        if ($claimed !== 1) {
            return false;
        }

        $user->forceFill(['welcome_email_sent_at' => now()])
            ->syncOriginalAttribute('welcome_email_sent_at');

        try {
            Mail::to($user->getEmailForVerification())->send(new WelcomeMail($user));

            return true;
        } catch (Throwable $exception) {
            report($exception);

            return false;
        }
    }
}
