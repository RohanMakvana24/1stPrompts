<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Validation\ValidationException;

class AdministratorService
{
    public function __construct(private readonly UserSessionService $sessions) {}

    public function countOtherActiveSuperAdmins(User $target): int
    {
        return User::query()
            ->role(config('rbac.super_admin_role', 'Super Admin'))
            ->where('is_active', true)
            ->whereKeyNot($target->getKey())
            ->count();
    }

    /**
     * Ensure at least one active Super Admin remains after an operation.
     */
    public function protectLastSuperAdmin(
        User $target,
        bool $removingSuperAdmin,
        string $message = 'At least one active Super Admin must remain.',
    ): void {
        if (! $removingSuperAdmin || ! $target->isSuperAdmin() || ! $target->is_active) {
            return;
        }

        if ($this->countOtherActiveSuperAdmins($target) === 0) {
            throw ValidationException::withMessages(['account' => $message]);
        }
    }

    public function assertNotSelf(User $actor, User $target, string $action): void
    {
        if ($actor->is($target)) {
            throw ValidationException::withMessages([
                'account' => "You cannot {$action} your own account.",
            ]);
        }
    }

    public function terminateAccess(User $user): void
    {
        $this->sessions->terminate($user);
    }
}
