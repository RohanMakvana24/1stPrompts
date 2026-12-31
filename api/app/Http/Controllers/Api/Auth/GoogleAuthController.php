<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuthUserResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\GoogleOAuthService;
use App\Services\RecentAuthService;
use App\Services\WelcomeEmailService;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Throwable;

class GoogleAuthController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly GoogleOAuthService $googleOAuth,
        private readonly RecentAuthService $recentAuth,
        private readonly WelcomeEmailService $welcomeEmail,
    ) {}

    /**
     * Public "Continue with Google" entry point for login and signup.
     */
    public function redirect(Request $request): RedirectResponse
    {
        if (! $this->googleOAuth->configured()) {
            return $this->errorRedirect('login', 'google_not_configured');
        }

        // A signed-in customer must never be silently switched to another
        // account. Linking has its own intent and endpoint.
        if (Auth::guard('web')->check()) {
            return $this->errorRedirect('profile', 'already_signed_in');
        }

        if (! $this->googleOAuth->storeIntent($request, 'login')) {
            return $this->errorRedirect('login', 'google_failed');
        }

        return $this->googleRedirectResponse();
    }

    /**
     * Start secure account linking for the signed-in customer.
     */
    public function connect(Request $request): RedirectResponse
    {
        if (! $this->googleOAuth->configured()) {
            return $this->errorRedirect('profile', 'google_not_configured');
        }

        $user = $this->authenticatedWebUser();

        if (! $user) {
            return $this->errorRedirect('login', 'not_signed_in');
        }

        if (! $user->is_active) {
            return $this->errorRedirect('profile', 'account_inactive');
        }

        if ($user->isAdministrator()) {
            return $this->errorRedirect('profile', 'customer_only');
        }

        if (! $user->hasVerifiedEmail()) {
            return $this->errorRedirect('profile', 'email_not_verified');
        }

        if (! $this->recentAuth->isRecent($request)) {
            return $this->errorRedirect('profile', 'reauth_required');
        }

        if ($user->hasGoogleConnection()) {
            return $this->errorRedirect('profile', 'google_already_connected');
        }

        if (! $this->googleOAuth->storeIntent($request, 'connect', $user)) {
            return $this->errorRedirect('profile', 'google_failed');
        }

        return $this->googleRedirectResponse();
    }

    /**
     * Reauthenticate a Google-linked customer with Google for sensitive
     * profile changes. This never logs in a different account or links one.
     */
    public function reauth(Request $request): RedirectResponse
    {
        if (! $this->googleOAuth->configured()) {
            return $this->errorRedirect('profile', 'google_not_configured');
        }

        $user = $this->authenticatedWebUser();

        if (! $user) {
            return $this->errorRedirect('login', 'not_signed_in');
        }

        if (! $user->is_active) {
            return $this->errorRedirect('profile', 'account_inactive');
        }

        if ($user->isAdministrator()) {
            return $this->errorRedirect('profile', 'customer_only');
        }

        if (! $user->hasVerifiedEmail()) {
            return $this->errorRedirect('profile', 'email_not_verified');
        }

        if (! $user->hasGoogleConnection()) {
            return $this->errorRedirect('profile', 'google_not_connected');
        }

        if (! $this->googleOAuth->storeIntent($request, 'reauth', $user)) {
            return $this->errorRedirect('profile', 'google_failed');
        }

        return $this->googleRedirectResponse();
    }

    /**
     * Single callback for login, connect and reauth intents. Socialite
     * validates the OAuth state against the server-side session and the
     * intent is consumed once before any provider call or account change.
     */
    public function callback(Request $request): RedirectResponse
    {
        $intent = $this->googleOAuth->pullIntent($request);
        $surface = $intent
            ? (in_array($intent['type'], ['connect', 'reauth'], true) ? 'profile' : 'login')
            : ($this->authenticatedWebUser() ? 'profile' : 'login');

        if (! $intent) {
            $this->logGoogleFailure(null, 'invalid_state');

            return $this->errorRedirect($surface, 'invalid_state');
        }

        if ($request->filled('error')) {
            $reason = (string) $request->query('error') === 'access_denied'
                ? 'google_cancelled'
                : 'google_failed';
            $this->logGoogleFailure(null, $reason);

            return $this->errorRedirect($surface, $reason);
        }

        // A normal login intent must never switch an already signed-in
        // customer, even when the intent was started before another sign-in.
        if ($intent['type'] === 'login' && $this->authenticatedWebUser()) {
            $this->logGoogleFailure($this->authenticatedWebUser(), 'already_signed_in');

            return $this->errorRedirect('profile', 'already_signed_in');
        }

        if (! $this->googleOAuth->configured()) {
            $this->logGoogleFailure(null, 'google_not_configured');

            return $this->errorRedirect($surface, 'google_not_configured');
        }

        $authUser = null;

        if (in_array($intent['type'], ['connect', 'reauth'], true)) {
            $authUser = $this->authenticatedWebUser();

            if (! $authUser || (int) $authUser->getKey() !== (int) ($intent['user_id'] ?? 0)) {
                $this->logGoogleFailure($authUser, 'account_mismatch', true);

                return $this->errorRedirect($authUser ? 'profile' : 'login', 'account_mismatch');
            }
        }

        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (InvalidStateException) {
            $this->logGoogleFailure($authUser, 'invalid_state');

            return $this->errorRedirect($surface, 'invalid_state');
        } catch (Throwable $exception) {
            report($exception);
            $this->logGoogleFailure($authUser, 'google_failed');

            return $this->errorRedirect($surface, 'google_failed');
        }

        $parsed = $this->googleOAuth->parseIdentity($googleUser);

        if (isset($parsed['error'])) {
            $this->logGoogleFailure($authUser, $parsed['error']);

            return $this->errorRedirect($surface, $parsed['error']);
        }

        $identity = $parsed['identity'];

        return match ($intent['type']) {
            'connect' => $this->handleConnect($request, $authUser, $identity),
            'reauth' => $this->handleReauth($request, $authUser, $identity),
            default => $this->handleLogin($request, $identity),
        };
    }

    /**
     * Confirm a pending Google link after the customer signed in with their
     * local password. Requires a recent session and matching server-side state.
     */
    public function confirmLink(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return $this->errorJson('UNAUTHENTICATED', 'Please sign in to continue.', 401);
        }

        if ($user->isAdministrator()) {
            return $this->errorJson('CUSTOMER_ONLY', 'Google sign-in is available for customer accounts only.', 403);
        }

        if (! $this->recentAuth->isRecent($request)) {
            return $this->reauthRequiredJson();
        }

        $pending = $this->googleOAuth->pendingLinkFor($request, $user);

        if (! $pending) {
            return $this->errorJson(
                'INVALID_LINK_REQUEST',
                'Your Google linking request is no longer valid. Please start again from your profile.',
                422,
            );
        }

        if ($user->hasGoogleConnection()) {
            $this->googleOAuth->clearPendingLink($request);
            $this->logGoogleFailure($user, 'google_identity_conflict', true);

            return $this->errorJson(
                'PROVIDER_ALREADY_LINKED',
                'This account already has a Google account connected.',
                409,
            );
        }

        $googleId = (string) $pending['google_id'];
        $owner = User::withTrashed()
            ->where('google_id', $googleId)
            ->whereKeyNot($user->getKey())
            ->first();

        if ($owner) {
            $this->googleOAuth->clearPendingLink($request);
            $this->logGoogleFailure($user, 'google_identity_owned_by_other', true);

            return $this->errorJson(
                'PROVIDER_ALREADY_LINKED',
                'This Google account is already linked to another account.',
                409,
            );
        }

        try {
            $linked = DB::transaction(function () use ($user, $pending, $googleId) {
                $locked = User::query()->whereKey($user->getKey())->lockForUpdate()->first();

                if (! $locked || $locked->hasGoogleConnection()) {
                    return false;
                }

                if (User::withTrashed()->where('google_id', $googleId)->whereKeyNot($locked->getKey())->exists()) {
                    return false;
                }

                $locked->forceFill([
                    'google_id' => $googleId,
                    'google_email' => $pending['google_email'],
                    'google_avatar_url' => $pending['google_avatar_url'] ?? null,
                    'google_connected_at' => now(),
                ])->save();

                return true;
            });
        } catch (QueryException $exception) {
            report($exception);
            $linked = false;
        }

        if (! $linked) {
            $this->googleOAuth->clearPendingLink($request);
            $this->logGoogleFailure($user, 'google_identity_conflict', true);

            return $this->errorJson(
                'PROVIDER_ALREADY_LINKED',
                'This Google account is already linked to another account.',
                409,
            );
        }

        $this->googleOAuth->clearPendingLink($request);

        $this->activityLogger->log(
            'auth',
            'Connected Google account',
            $user,
            ['provider' => 'google'],
            $user,
            'google_connected',
        );

        return response()->json([
            'success' => true,
            'message' => 'Google account connected.',
            'data' => new AuthUserResource($user->fresh()->load('roles.permissions')),
        ]);
    }

    public function cancelLink(Request $request): JsonResponse
    {
        $this->googleOAuth->clearPendingLink($request);

        return response()->json([
            'success' => true,
            'message' => 'Google linking cancelled.',
        ]);
    }

    /**
     * Disconnect Google for a customer who still has a usable local password.
     * A Google-only customer must set a password first.
     */
    public function disconnect(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return $this->errorJson('UNAUTHENTICATED', 'Please sign in to continue.', 401);
        }

        if ($user->isAdministrator()) {
            return $this->errorJson('CUSTOMER_ONLY', 'Google sign-in is available for customer accounts only.', 403);
        }

        if (! $this->recentAuth->isRecent($request)) {
            return $this->reauthRequiredJson();
        }

        if (! $user->hasGoogleConnection()) {
            return response()->json([
                'success' => true,
                'message' => 'Google account is not connected.',
                'data' => new AuthUserResource($user->load('roles.permissions')),
            ]);
        }

        if (! $user->password_configured) {
            return $this->errorJson(
                'LAST_LOGIN_METHOD',
                'Please set a password before disconnecting Google.',
                422,
            );
        }

        $disconnected = DB::transaction(function () use ($user) {
            $locked = User::query()->whereKey($user->getKey())->lockForUpdate()->first();

            if (! $locked || ! $locked->hasGoogleConnection()) {
                return false;
            }

            $locked->forceFill([
                'google_id' => null,
                'google_email' => null,
                'google_avatar_url' => null,
                'google_connected_at' => null,
            ])->save();

            return true;
        });

        if (! $disconnected) {
            return response()->json([
                'success' => true,
                'message' => 'Google account is not connected.',
                'data' => new AuthUserResource($user->fresh()->load('roles.permissions')),
            ]);
        }

        $this->activityLogger->log(
            'auth',
            'Disconnected Google account',
            $user,
            ['provider' => 'google'],
            $user,
            'google_disconnected',
        );

        return response()->json([
            'success' => true,
            'message' => 'Google account disconnected.',
            'data' => new AuthUserResource($user->fresh()->load('roles.permissions')),
        ]);
    }

    /**
     * Resolve or create the account for a normal Google login.
     */
    private function handleLogin(Request $request, array $identity): RedirectResponse
    {
        $byGoogle = User::withTrashed()->where('google_id', $identity['google_id'])->first();

        if ($byGoogle) {
            return $this->loginExistingGoogleUser($request, $byGoogle, $identity);
        }

        $byEmail = User::withTrashed()->where('email', $identity['google_email'])->first();

        if ($byEmail) {
            return $this->handleExistingEmail($request, $byEmail, $identity);
        }

        $created = false;
        $user = null;

        try {
            [$user, $created] = DB::transaction(function () use ($identity) {
                $existingGoogle = User::withTrashed()
                    ->where('google_id', $identity['google_id'])
                    ->lockForUpdate()
                    ->first();

                if ($existingGoogle) {
                    return [$existingGoogle, false];
                }

                $existingEmail = User::withTrashed()
                    ->where('email', $identity['google_email'])
                    ->lockForUpdate()
                    ->first();

                if ($existingEmail) {
                    return [$existingEmail, false];
                }

                $customer = User::create([
                    'name' => $identity['name'],
                    'email' => $identity['google_email'],
                    'password' => Hash::make(Str::random(64)),
                    'password_configured' => false,
                    'is_active' => true,
                    'google_id' => $identity['google_id'],
                    'google_email' => $identity['google_email'],
                    'google_avatar_url' => $identity['avatar'],
                    'google_connected_at' => now(),
                    'last_login_at' => now(),
                    'last_login_ip' => request()->ip(),
                    'plan' => 'free',
                ]);

                // Google has already verified this email; no second Brevo
                // verification email is needed for a verified Google identity.
                $customer->markEmailAsVerified();

                // Public Google registration can only ever create a customer.
                $customer->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));

                return [$customer, true];
            });
        } catch (QueryException $exception) {
            // Concurrent callbacks are resolved by the unique email/google_id
            // constraints. Re-resolve without creating a duplicate account.
            report($exception);

            $resolved = User::withTrashed()->where('google_id', $identity['google_id'])->first();

            if ($resolved) {
                return $this->loginExistingGoogleUser($request, $resolved, $identity);
            }

            $resolvedByEmail = User::withTrashed()->where('email', $identity['google_email'])->first();

            if ($resolvedByEmail) {
                return $this->handleExistingEmail($request, $resolvedByEmail, $identity);
            }

            $this->logGoogleFailure(null, 'google_failed');

            return $this->errorRedirect('login', 'google_failed');
        }

        if (! $user) {
            $this->logGoogleFailure(null, 'google_failed');

            return $this->errorRedirect('login', 'google_failed');
        }

        if (! $created) {
            if ($user->hasGoogleConnection()) {
                return $this->loginExistingGoogleUser($request, $user, $identity);
            }

            return $this->handleExistingEmail($request, $user, $identity);
        }

        $this->activityLogger->log(
            'auth',
            'Registered a new account with Google',
            $user,
            ['provider' => 'google'],
            $user,
            'registered',
        );

        $this->completeLogin($request, $user);

        $this->activityLogger->log(
            'auth',
            'Signed in with Google',
            $user,
            ['provider' => 'google'],
            $user,
            'login',
        );

        // The existing branded welcome email is sent once, never on failure.
        $this->welcomeEmail->sendOnce($user);

        return redirect()->away($this->frontend('/?oauth=google_registered'));
    }

    private function loginExistingGoogleUser(Request $request, User $user, array $identity): RedirectResponse
    {
        if ($user->trashed()) {
            $this->logGoogleFailure($user, 'account_deleted');

            return $this->errorRedirect('login', 'account_deleted');
        }

        if (! $user->is_active) {
            $this->logGoogleFailure($user, 'account_inactive');

            return $this->errorRedirect('login', 'account_inactive');
        }

        if ($user->isAdministrator()) {
            $this->logGoogleFailure($user, 'admin_account_blocked', true);

            return $this->errorRedirect('login', 'google_admin_not_allowed');
        }

        // Preserve name, uploaded avatar, plan, roles and subscription data.
        $user->forceFill([
            'google_email' => $identity['google_email'],
            'google_avatar_url' => $identity['avatar'] ?: $user->google_avatar_url,
            'google_connected_at' => $user->google_connected_at ?? now(),
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        $this->completeLogin($request, $user);

        $this->activityLogger->log(
            'auth',
            'Signed in with Google',
            $user,
            ['provider' => 'google'],
            $user,
            'login',
        );

        return redirect()->away($this->frontend('/?oauth=google_login'));
    }

    /**
     * Do not merge by email alone. Existing local accounts either confirm via
     * password login + pending link confirmation, or get a clear next step.
     */
    private function handleExistingEmail(Request $request, User $existing, array $identity): RedirectResponse
    {
        if ($existing->trashed()) {
            $this->logGoogleFailure($existing, 'account_deleted');

            return $this->errorRedirect('login', 'account_deleted');
        }

        if (! $existing->is_active) {
            $this->logGoogleFailure($existing, 'account_inactive');

            return $this->errorRedirect('login', 'account_inactive');
        }

        if ($existing->isAdministrator()) {
            $this->logGoogleFailure($existing, 'admin_account_blocked', true);

            return $this->errorRedirect('login', 'google_admin_not_allowed');
        }

        if ($existing->hasGoogleConnection()) {
            $this->logGoogleFailure($existing, 'google_identity_conflict', true);

            return $this->errorRedirect('login', 'provider_already_linked');
        }

        if (! $existing->hasVerifiedEmail()) {
            $this->logGoogleFailure($existing, 'local_account_unverified');

            return $this->errorRedirect('login', 'account_unverified');
        }

        $this->googleOAuth->storePendingLink($request, $existing, $identity);

        return redirect()->away($this->frontend('/login?oauth=link_required'));
    }

    private function handleConnect(Request $request, User $user, array $identity): RedirectResponse
    {
        if (! $user->is_active) {
            return $this->errorRedirect('profile', 'account_inactive');
        }

        if ($user->isAdministrator()) {
            return $this->errorRedirect('profile', 'customer_only');
        }

        if (! $user->hasVerifiedEmail()) {
            return $this->errorRedirect('profile', 'email_not_verified');
        }

        if (! $this->recentAuth->isRecent($request)) {
            return $this->errorRedirect('profile', 'reauth_required');
        }

        if ($user->hasGoogleConnection()) {
            if (hash_equals((string) $user->google_id, $identity['google_id'])) {
                return redirect()->away($this->frontend('/profile?oauth=google_connected'));
            }

            $this->logGoogleFailure($user, 'google_identity_conflict', true);

            return $this->errorRedirect('profile', 'provider_already_linked');
        }

        if (User::withTrashed()->where('google_id', $identity['google_id'])->whereKeyNot($user->getKey())->exists()) {
            $this->logGoogleFailure($user, 'google_identity_owned_by_other', true);

            return $this->errorRedirect('profile', 'provider_already_linked');
        }

        try {
            $linked = DB::transaction(function () use ($user, $identity) {
                $locked = User::query()->whereKey($user->getKey())->lockForUpdate()->first();

                if (! $locked) {
                    return false;
                }

                if ($locked->hasGoogleConnection()) {
                    return hash_equals((string) $locked->google_id, $identity['google_id']);
                }

                if (User::withTrashed()
                    ->where('google_id', $identity['google_id'])
                    ->whereKeyNot($locked->getKey())
                    ->exists()) {
                    return false;
                }

                $locked->forceFill([
                    'google_id' => $identity['google_id'],
                    'google_email' => $identity['google_email'],
                    'google_avatar_url' => $identity['avatar'],
                    'google_connected_at' => now(),
                ])->save();

                return true;
            });
        } catch (QueryException $exception) {
            report($exception);
            $linked = false;
        }

        if (! $linked) {
            $this->logGoogleFailure($user, 'google_identity_conflict', true);

            return $this->errorRedirect('profile', 'provider_already_linked');
        }

        $this->activityLogger->log(
            'auth',
            'Connected Google account',
            $user,
            ['provider' => 'google'],
            $user,
            'google_connected',
        );

        return redirect()->away($this->frontend('/profile?oauth=google_connected'));
    }

    private function handleReauth(Request $request, User $user, array $identity): RedirectResponse
    {
        if (! $user->is_active) {
            return $this->errorRedirect('profile', 'account_inactive');
        }

        if ($user->isAdministrator()) {
            return $this->errorRedirect('profile', 'customer_only');
        }

        if (! $user->hasVerifiedEmail()) {
            return $this->errorRedirect('profile', 'email_not_verified');
        }

        if (! $user->hasGoogleConnection()) {
            return $this->errorRedirect('profile', 'google_not_connected');
        }

        if (! hash_equals((string) $user->google_id, $identity['google_id'])) {
            $this->logGoogleFailure($user, 'google_identity_mismatch', true);

            return $this->errorRedirect('profile', 'google_identity_mismatch');
        }

        $user->forceFill([
            'google_email' => $identity['google_email'],
            'google_avatar_url' => $identity['avatar'] ?: $user->google_avatar_url,
        ])->save();

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->recentAuth->mark($request);

        $this->activityLogger->log(
            'auth',
            'Reauthenticated with Google',
            $user,
            ['provider' => 'google'],
            $user,
            'google_reauth',
        );

        return redirect()->away($this->frontend('/profile?oauth=google_verified'));
    }

    private function completeLogin(Request $request, User $user): void
    {
        Auth::guard('web')->login($user, true);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->recentAuth->mark($request);
    }

    private function googleRedirectResponse(): RedirectResponse
    {
        // Stateful Socialite redirect: stores and later validates the OAuth
        // "state" value in the server-side session. Only identity scopes are
        // requested, and Google account selection is shown.
        return Socialite::driver('google')
            ->with(['prompt' => 'select_account', 'access_type' => 'online'])
            ->redirect();
    }

    private function authenticatedWebUser(): ?User
    {
        $user = Auth::guard('web')->user();

        return $user instanceof User ? $user : null;
    }

    private function logGoogleFailure(?User $user, string $reason, bool $conflict = false): void
    {
        $this->activityLogger->log(
            'auth',
            $conflict ? 'Google account linking conflict' : 'Google authentication failed',
            $user,
            ['provider' => 'google', 'reason' => $reason],
            $user,
            $conflict ? 'provider_conflict' : 'google_auth_failed',
        );
    }

    private function reauthRequiredJson(): JsonResponse
    {
        return $this->errorJson(
            'REAUTH_REQUIRED',
            'Please confirm your identity to continue.',
            403,
        );
    }

    private function errorJson(string $code, string $message, int $status): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'code' => $code,
        ], $status);
    }

    private function errorRedirect(string $surface, string $code): RedirectResponse
    {
        $path = $surface === 'profile' ? '/profile' : '/login';

        return redirect()->away($this->frontend($path.'?oauth_error='.rawurlencode($code)));
    }

    private function frontend(string $path): string
    {
        return rtrim((string) config('app.frontend_url'), '/').$path;
    }
}
