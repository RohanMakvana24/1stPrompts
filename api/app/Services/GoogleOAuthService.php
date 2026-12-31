<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Laravel\Socialite\Contracts\User as SocialiteUser;

class GoogleOAuthService
{
    public const SESSION_INTENT = 'google_oauth_intent';

    public const SESSION_PENDING_LINK = 'google_link_pending';

    private const INTENT_TYPES = ['login', 'connect', 'reauth'];

    /**
     * True only when every required Google credential is present.
     */
    public function configured(): bool
    {
        return filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'))
            && filled(config('services.google.redirect'));
    }

    public function intentExpireMinutes(): int
    {
        return max(1, (int) config('auth.google.intent_expire_minutes', 10));
    }

    public function pendingLinkExpireMinutes(): int
    {
        return max(1, (int) config('auth.google.pending_link_expire_minutes', 10));
    }

    /**
     * Store a one-time OAuth intent in the server-side session. Linking and
     * reauthentication intents are bound to the initiating authenticated user.
     */
    public function storeIntent(Request $request, string $type, ?User $user = null): bool
    {
        if (! $request->hasSession() || ! in_array($type, self::INTENT_TYPES, true)) {
            return false;
        }

        $request->session()->put(self::SESSION_INTENT, [
            'type' => $type,
            'user_id' => $user?->getKey(),
            'started_at' => now()->timestamp,
            'nonce' => Str::random(32),
        ]);

        return true;
    }

    /**
     * Read and remove the intent. Missing, malformed or expired intents fail
     * closed so stale OAuth state can never be reused.
     */
    public function pullIntent(Request $request): ?array
    {
        if (! $request->hasSession()) {
            return null;
        }

        $intent = $request->session()->pull(self::SESSION_INTENT);

        if (! is_array($intent) || ! in_array($intent['type'] ?? null, self::INTENT_TYPES, true)) {
            return null;
        }

        $startedAt = (int) ($intent['started_at'] ?? 0);

        if ($startedAt <= 0 || (now()->timestamp - $startedAt) > ($this->intentExpireMinutes() * 60)) {
            return null;
        }

        if (in_array($intent['type'], ['connect', 'reauth'], true) && empty($intent['user_id'])) {
            return null;
        }

        return $intent;
    }

    public function clearIntent(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::SESSION_INTENT);
        }
    }

    /**
     * Validate the provider response. Google identity requires a stable
     * provider ID, a valid email address and a Google-verified email.
     *
     * @return array{identity?: array{google_id: string, google_email: string, name: string, avatar: ?string}, error?: string}
     */
    public function parseIdentity(SocialiteUser $googleUser): array
    {
        $raw = is_array($googleUser->user ?? null) ? $googleUser->user : [];
        $googleId = trim((string) $googleUser->getId());
        $email = Str::lower(trim((string) $googleUser->getEmail()));
        $verified = data_get($raw, 'email_verified') === true;

        if ($googleId === '' || $email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return ['error' => 'missing_identity'];
        }

        if (! $verified) {
            return ['error' => 'google_email_unverified'];
        }

        $name = trim((string) $googleUser->getName());

        if ($name === '') {
            $name = Str::before($email, '@');
        }

        return [
            'identity' => [
                'google_id' => $googleId,
                'google_email' => $email,
                'name' => mb_substr($name, 0, 255),
                'avatar' => $this->sanitizeAvatarUrl((string) $googleUser->getAvatar()),
            ],
        ];
    }

    /**
     * Only accept HTTPS Google profile image URLs from Google-owned hosts.
     */
    public function sanitizeAvatarUrl(?string $url): ?string
    {
        $url = trim((string) $url);

        if ($url === '' || strlen($url) > 2048) {
            return null;
        }

        $parts = parse_url($url);

        if (! is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host'])) {
            return null;
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            return null;
        }

        $host = strtolower((string) $parts['host']);

        if ($host !== 'googleusercontent.com' && ! str_ends_with($host, '.googleusercontent.com')) {
            return null;
        }

        return $url;
    }

    /**
     * Remember a pending link request in the server-side session. It is only
     * usable after password login to the same existing customer account.
     */
    public function storePendingLink(Request $request, User $user, array $identity): void
    {
        if (! $request->hasSession()) {
            return;
        }

        $request->session()->put(self::SESSION_PENDING_LINK, [
            'user_id' => (int) $user->getKey(),
            'google_id' => $identity['google_id'],
            'google_email' => $identity['google_email'],
            'google_avatar_url' => $identity['avatar'],
            'expires_at' => now()->addMinutes($this->pendingLinkExpireMinutes())->timestamp,
        ]);
    }

    /**
     * Return the pending link only when it belongs to the authenticated user
     * and has not expired. Expired state is removed.
     */
    public function pendingLinkFor(Request $request, User $user): ?array
    {
        if (! $request->hasSession()) {
            return null;
        }

        $pending = $request->session()->get(self::SESSION_PENDING_LINK);

        if (! is_array($pending)) {
            return null;
        }

        if ((int) ($pending['user_id'] ?? 0) !== (int) $user->getKey()) {
            return null;
        }

        if ((int) ($pending['expires_at'] ?? 0) < now()->timestamp
            || empty($pending['google_id'])
            || empty($pending['google_email'])) {
            $this->clearPendingLink($request);

            return null;
        }

        return $pending;
    }

    public function clearPendingLink(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::SESSION_PENDING_LINK);
        }
    }
}
