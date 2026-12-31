<?php

namespace App\Services;

use App\Mail\VerifyEmailMail;
use App\Models\EmailVerificationToken;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Throwable;

class EmailVerificationService
{
    public function __construct(private readonly ActivityLogger $activityLogger) {}

    public function expiryMinutes(): int
    {
        return max(1, (int) config('auth.verification.expire', 30));
    }

    public function cooldownSeconds(): int
    {
        return max(0, (int) config('auth.verification.resend_cooldown', 60));
    }

    /**
     * Remove every outstanding verification authorization for a user.
     */
    public function invalidate(User $user): void
    {
        EmailVerificationToken::query()->where('user_id', $user->getKey())->delete();
    }

    /**
     * Issue a fresh single-use verification token. Only the hash is stored.
     */
    public function issue(User $user): string
    {
        $this->invalidate($user);

        $plain = Str::random(64);

        EmailVerificationToken::create([
            'user_id' => $user->getKey(),
            'email' => Str::lower(trim((string) $user->email)),
            'token_hash' => hash('sha256', $plain),
            'expires_at' => now()->addMinutes($this->expiryMinutes()),
        ]);

        return $plain;
    }

    public function verificationUrl(User $user, string $token): string
    {
        $expires = now()->addMinutes($this->expiryMinutes());

        return URL::temporarySignedRoute('verification.verify', $expires, [
            'id' => $user->getKey(),
            'hash' => sha1($user->getEmailForVerification()),
            'token' => $token,
        ]);
    }

    /**
     * Issue a token and send the verification email. Mail failures are logged
     * and never bubble up so callers keep working.
     */
    public function send(User $user): bool
    {
        $token = $this->issue($user);

        $this->activityLogger->log(
            'auth',
            'Requested email verification',
            $user,
            ['email' => $user->email],
            $user,
            'verification_requested',
        );

        try {
            Mail::to($user->getEmailForVerification())->send(
                new VerifyEmailMail($user, $this->verificationUrl($user, $token), $this->expiryMinutes())
            );

            return true;
        } catch (Throwable $exception) {
            report($exception);

            return false;
        }
    }

    /**
     * Resend with an env-configurable per-account cooldown.
     *
     * @return 'sent'|'cooldown'|'ignored'|'failed'
     */
    public function resend(User $user): string
    {
        if (! $user->is_active || $user->hasVerifiedEmail()) {
            return 'ignored';
        }

        $cooldown = $this->cooldownSeconds();
        $key = $this->cooldownCacheKey($user);

        if ($cooldown > 0 && Cache::has($key)) {
            return 'cooldown';
        }

        if ($cooldown > 0) {
            Cache::put($key, now()->timestamp + $cooldown, $cooldown);
        }

        if ($this->send($user)) {
            return 'sent';
        }

        // Allow an immediate retry after a delivery failure.
        if ($cooldown > 0) {
            Cache::forget($key);
        }

        return 'failed';
    }

    public function cooldownRemaining(User $user): int
    {
        $until = Cache::get($this->cooldownCacheKey($user));

        return $until ? max(0, (int) $until - now()->timestamp) : 0;
    }

    public function findValidToken(User $user, string $plainToken): ?EmailVerificationToken
    {
        if ($plainToken === '') {
            return null;
        }

        return EmailVerificationToken::query()
            ->where('user_id', $user->getKey())
            ->where('email', Str::lower(trim((string) $user->email)))
            ->where('token_hash', hash('sha256', $plainToken))
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now())
            ->first();
    }

    public function findTokenByHash(User $user, string $hash): ?EmailVerificationToken
    {
        return EmailVerificationToken::query()
            ->where('user_id', $user->getKey())
            ->where('email', Str::lower(trim((string) $user->email)))
            ->where('token_hash', $hash)
            ->first();
    }

    /**
     * Atomically consume a token. Returns false when it was already used or
     * expired, which prevents replay and concurrent consumption.
     */
    public function consume(EmailVerificationToken $token): bool
    {
        $updated = EmailVerificationToken::query()
            ->whereKey($token->getKey())
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now())
            ->update(['consumed_at' => now()]);

        return $updated === 1;
    }

    private function cooldownCacheKey(User $user): string
    {
        return 'email-verification-resend:'.$user->getKey();
    }
}
