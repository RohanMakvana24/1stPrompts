<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class UserSessionService
{
    /**
     * Invalidate remembered logins, database sessions and personal tokens for
     * a user without deleting the account itself.
     */
    public function terminate(User $user): void
    {
        $user->forceFill(['remember_token' => Str::random(60)])->save();

        if (Schema::hasTable('sessions')) {
            DB::table('sessions')->where('user_id', $user->getKey())->delete();
        }

        $user->tokens()->delete();
    }

    /**
     * Rotate credentials and invalidate other sessions while keeping the
     * current authenticated session usable.
     */
    public function terminateOtherSessions(User $user, ?string $keepSessionId = null): void
    {
        $user->forceFill(['remember_token' => Str::random(60)])->save();

        if (Schema::hasTable('sessions')) {
            $query = DB::table('sessions')->where('user_id', $user->getKey());

            if ($keepSessionId !== null && $keepSessionId !== '') {
                $query->where('id', '!=', $keepSessionId);
            }

            $query->delete();
        }

        $user->tokens()->delete();
    }
}
