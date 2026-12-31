<?php

namespace App\Services;

use Illuminate\Http\Request;

class RecentAuthService
{
    private const SESSION_KEY = 'auth_recent_at';

    public function minutes(): int
    {
        return max(1, (int) config('auth.recent_auth_minutes', 15));
    }

    /**
     * Mark the current server-side session as recently authenticated.
     */
    public function mark(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->put(self::SESSION_KEY, now()->timestamp);
        }
    }

    public function isRecent(Request $request): bool
    {
        if (! $request->hasSession()) {
            return false;
        }

        $at = (int) $request->session()->get(self::SESSION_KEY, 0);

        if ($at <= 0) {
            return false;
        }

        return (now()->timestamp - $at) <= ($this->minutes() * 60);
    }

    public function forget(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::SESSION_KEY);
        }
    }
}
