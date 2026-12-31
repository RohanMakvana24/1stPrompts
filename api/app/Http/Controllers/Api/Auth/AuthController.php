<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\ReauthRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResendVerificationRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\AuthUserResource;
use App\Mail\PasswordChangedMail;
use App\Models\EmailVerificationToken;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\EmailVerificationService;
use App\Services\GoogleOAuthService;
use App\Services\RecentAuthService;
use App\Services\UserSessionService;
use App\Services\WelcomeEmailService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Throwable;

class AuthController extends Controller
{
    private const VERIFICATION_SESSION_KEY = 'verification_authorization';

    private const SIGNUP_SESSION_KEY = 'verification_signup';

    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly UserSessionService $sessions,
        private readonly EmailVerificationService $verification,
        private readonly GoogleOAuthService $googleOAuth,
        private readonly RecentAuthService $recentAuth,
        private readonly WelcomeEmailService $welcomeEmail,
    ) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = User::create([
            'name' => trim($data['name']),
            'email' => Str::lower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'password_configured' => true,
            'is_active' => true,
            'plan' => 'free',
        ]);

        // Public registration always creates a regular customer. Any role or
        // permission input is rejected by the Form Request.
        $user->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));

        $this->activityLogger->log(
            'auth',
            'Registered a new account',
            $user,
            ['email' => $user->email],
            $user,
            'registered',
        );

        // Bind this pending signup to the original browser session. The
        // binding lives only in server-side session state and is never sent to
        // the client. A link opened in another browser cannot use it.
        if ($request->hasSession()) {
            $request->session()->put(self::SIGNUP_SESSION_KEY, [
                'user_id' => (int) $user->getKey(),
                'email_hash' => sha1($user->getEmailForVerification()),
            ]);
        }

        // The customer is NOT authenticated here. They must verify first.
        $sent = $this->verification->send($user);

        return response()->json([
            'success' => true,
            'message' => $sent
                ? 'Account created successfully. Please check your email to verify your account.'
                : 'Account created, but we could not send the verification email. Please request a new link.',
            'verification_email_sent' => $sent,
            'data' => new AuthUserResource($user->load('roles.permissions')),
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $email = Str::lower(trim($data['email']));

        $user = User::where('email', $email)->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => __('auth.failed'),
            ]);
        }

        if (! $user->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Your account has been deactivated. Please contact support.',
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        if (! $user->hasVerifiedEmail()) {
            return response()->json([
                'success' => false,
                'message' => 'Please verify your email before signing in.',
                'code' => 'EMAIL_NOT_VERIFIED',
            ], 403);
        }

        if ($user->roles()->count() === 0) {
            $user->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));
        }

        Auth::guard('web')->login($user, (bool) ($data['remember'] ?? false));

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->recentAuth->mark($request);

        $user->forceFill([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        $this->activityLogger->log(
            'auth',
            'Signed in',
            $user,
            ['email' => $user->email],
            $user,
            'login',
        );

        $pendingLink = $this->googleOAuth->pendingLinkFor($request, $user);

        return response()->json([
            'success' => true,
            'message' => 'Signed in successfully.',
            'google_link_pending' => $pendingLink ? [
                'email' => (string) $pendingLink['google_email'],
            ] : null,
            'data' => new AuthUserResource($user->load('roles.permissions')),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user) {
            $this->activityLogger->log(
                'auth',
                'Signed out',
                $user,
                [],
                $user,
                'logout',
            );

            if ($user->currentAccessToken() instanceof PersonalAccessToken) {
                $user->currentAccessToken()->delete();
            }
        }

        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'success' => true,
            'message' => 'Signed out successfully.',
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => new AuthUserResource($request->user()->load('roles.permissions')),
        ]);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $email = Str::lower(trim($request->validated('email')));
        $user = User::where('email', $email)->first();

        if ($user && $user->is_active) {
            try {
                $status = Password::sendResetLink(['email' => $email]);

                if ($status === Password::RESET_LINK_SENT) {
                    $this->activityLogger->log(
                        'auth',
                        'Requested a password reset',
                        $user,
                        [],
                        $user,
                        'password_reset_requested',
                    );
                }
            } catch (Throwable $exception) {
                report($exception);
            }
        }

        // Always return the same response to avoid account enumeration.
        return response()->json([
            'success' => true,
            'message' => 'If an account exists for that email, a password reset link has been sent.',
        ]);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['email'] = Str::lower(trim($data['email']));

        $existing = User::where('email', $data['email'])->first();
        if ($existing && ! $existing->is_active) {
            throw ValidationException::withMessages([
                'email' => ['This account has been deactivated.'],
            ]);
        }

        $changedUser = null;

        $status = Password::reset($data, function (User $user, string $password) use (&$changedUser) {
            $user->forceFill([
                'password' => $password,
                'password_configured' => true,
                'remember_token' => Str::random(60),
            ])->save();

            event(new PasswordReset($user));
            $this->sessions->terminate($user);
            $changedUser = $user;

            $this->activityLogger->log(
                'auth',
                'Reset account password',
                $user,
                [],
                $user,
                'password_reset',
            );
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => [__($status)],
            ]);
        }

        // Password reset never marks the email as verified and never logs in.
        if ($changedUser) {
            try {
                Mail::to($changedUser->getEmailForPasswordReset())->send(new PasswordChangedMail($changedUser));
            } catch (Throwable $exception) {
                report($exception);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Your password has been reset. You can now sign in.',
        ]);
    }

    /**
     * Authenticated resend (profile page). The public login form uses
     * resendVerification() below without requiring a session.
     */
    public function sendVerificationEmail(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'success' => true,
                'message' => 'Your email address is already verified.',
            ]);
        }

        $result = $this->verification->resend($user);

        if ($result === 'failed') {
            return response()->json([
                'success' => false,
                'message' => 'We could not send the verification email right now. Please try again shortly.',
                'code' => 'MAIL_SEND_FAILED',
            ], 503);
        }

        if ($result === 'cooldown') {
            return response()->json([
                'success' => true,
                'message' => 'Please wait before requesting another verification email.',
                'code' => 'RESEND_COOLDOWN',
                'cooldown_remaining' => $this->verification->cooldownRemaining($user),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Verification email sent. Please check your inbox.',
        ]);
    }

    /**
     * Public resend used by the login form. Never reveals whether the email
     * exists, is verified or is inactive.
     */
    public function resendVerification(ResendVerificationRequest $request): JsonResponse
    {
        $email = Str::lower(trim($request->validated('email')));
        $user = User::where('email', $email)->first();

        if ($user && $user->is_active && ! $user->hasVerifiedEmail()) {
            $result = $this->verification->resend($user);

            if ($result === 'failed') {
                return response()->json([
                    'success' => false,
                    'message' => 'We could not send the verification email right now. Please try again shortly.',
                    'code' => 'MAIL_SEND_FAILED',
                ], 503);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Verification email sent. Please check your inbox.',
        ]);
    }

    /**
     * Signed verification link entry point. This GET never logs the user in
     * and never consumes the token, so email scanners cannot use the link.
     * It only stages a short-lived confirmation in the server-side session.
     */
    public function verifyEmail(Request $request, string $id, string $hash): JsonResponse|RedirectResponse
    {
        $frontend = $this->frontend();

        if (! $request->hasValidSignature()) {
            $expires = (int) $request->query('expires', 0);
            $expired = $expires > 0 && now()->timestamp > $expires;

            return $this->verificationRedirect($request, $expired ? 'expired' : 'invalid');
        }

        $user = User::find($id);

        if (! $user || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return $this->verificationRedirect($request, 'invalid');
        }

        if (! $user->is_active) {
            return $this->verificationRedirect($request, 'inactive');
        }

        if ($user->hasVerifiedEmail()) {
            return $this->verificationRedirect($request, 'already_verified');
        }

        $token = (string) $request->query('token', '');
        $record = $this->verification->findValidToken($user, $token);

        if (! $record) {
            $existing = $token === '' ? null : $this->verification->findTokenByHash($user, hash('sha256', $token));

            if ($existing && $existing->expires_at->isPast() && ! $existing->consumed_at) {
                return $this->verificationRedirect($request, 'expired');
            }

            return $this->verificationRedirect($request, 'invalid');
        }

        $currentId = Auth::guard('web')->id();
        if ($currentId && (int) $currentId !== (int) $user->getKey()) {
            return $this->verificationRedirect($request, 'account_conflict');
        }

        $sameBrowser = $this->isOriginalSignupBrowser($request, $user);

        if ($request->hasSession()) {
            $request->session()->put(self::VERIFICATION_SESSION_KEY, [
                'user_id' => (int) $user->getKey(),
                'token_hash' => $record->token_hash,
                'auto_confirm' => $sameBrowser,
            ]);
        }

        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'message' => $sameBrowser
                    ? 'Verifying your account automatically.'
                    : 'Please confirm to verify your email.',
                'code' => 'VERIFICATION_PENDING_CONFIRMATION',
                'auto_confirm' => $sameBrowser,
            ]);
        }

        $query = $sameBrowser
            ? '/login?verification=confirm&auto=1'
            : '/login?verification=confirm';

        return redirect()->away($frontend.$query);
    }

    /**
     * Automatic confirmation for the original signup browser only. Every
     * eligibility check is repeated here on the server. Client input such as
     * auto=1 can never authorize automatic confirmation.
     */
    public function confirmVerificationAuto(Request $request): JsonResponse
    {
        $staged = $this->stagedVerification($request);

        if (! is_array($staged) || empty($staged['user_id']) || empty($staged['token_hash'])) {
            return $this->autoConfirmNotAllowed();
        }

        // The GET entry point sets this flag on the server after checking the
        // signup session binding. It must never come from the client.
        if (($staged['auto_confirm'] ?? false) !== true) {
            return $this->autoConfirmNotAllowed();
        }

        $user = User::find($staged['user_id']);

        if (! $user || ! $this->isOriginalSignupBrowser($request, $user)) {
            // Keep the staged state and token intact so manual fallback works.
            return $this->autoConfirmNotAllowed();
        }

        return $this->completeVerification($request, $user, $staged);
    }

    /**
     * Manual confirmation POST. This endpoint requires explicit user action
     * from the confirmation button, plus valid staged server-side state from
     * the signed verification link. It keeps the cross-browser flow working.
     */
    public function confirmVerificationManual(Request $request): JsonResponse
    {
        $staged = $this->stagedVerification($request);

        if (! is_array($staged) || empty($staged['user_id']) || empty($staged['token_hash'])) {
            return $this->verificationError('INVALID_VERIFICATION_LINK', 'This verification link is invalid. Please request a new one.', 422);
        }

        $user = User::find($staged['user_id']);

        if (! $user) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('INVALID_VERIFICATION_LINK', 'This verification link is invalid. Please request a new one.', 422);
        }

        return $this->completeVerification($request, $user, $staged);
    }

    /**
     * Shared confirmation work for both endpoints. Consumes the staged token
     * atomically, verifies the email, logs the customer in and returns the
     * account.
     */
    private function completeVerification(Request $request, User $user, array $staged): JsonResponse
    {
        if (! $user->is_active) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('ACCOUNT_INACTIVE', 'This account has been deactivated.', 403);
        }

        if ($user->hasVerifiedEmail()) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('EMAIL_ALREADY_VERIFIED', 'This email address is already verified. Please sign in.', 409);
        }

        $currentId = Auth::guard('web')->id();
        if ($currentId && (int) $currentId !== (int) $user->getKey()) {
            return $this->verificationError('ACCOUNT_CONFLICT', 'Another account is already signed in. Sign out first, then open the link again.', 409);
        }

        $record = $this->verification->findTokenByHash($user, (string) $staged['token_hash']);

        if (! $record) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('INVALID_VERIFICATION_LINK', 'This verification link is invalid. Please request a new one.', 422);
        }

        if ($record->consumed_at) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('EMAIL_ALREADY_VERIFIED', 'This verification link was already used. Please sign in.', 409);
        }

        if ($record->expires_at->isPast()) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('VERIFICATION_LINK_EXPIRED', 'This verification link has expired. Please request a new one.', 410);
        }

        $firstVerification = false;
        $consumed = DB::transaction(function () use ($user, $record, &$firstVerification) {
            $locked = EmailVerificationToken::query()->whereKey($record->getKey())->lockForUpdate()->first();

            if (! $locked || $locked->consumed_at || $locked->expires_at->isPast()) {
                return false;
            }

            if (! $this->verification->consume($locked)) {
                return false;
            }

            if (! $user->hasVerifiedEmail()) {
                $user->markEmailAsVerified();
                $firstVerification = true;
            }

            return true;
        });

        if (! $consumed) {
            $this->forgetStagedVerification($request);

            return $this->verificationError('EMAIL_ALREADY_VERIFIED', 'This verification link was already used. Please sign in.', 409);
        }

        // A verification link must never grant administrator or staff access.
        $autoLogin = ! $user->isAdministrator();

        $this->forgetStagedVerification($request);
        $this->forgetSignupBinding($request);
        $this->verification->invalidate($user);

        $this->activityLogger->log(
            'auth',
            'Verified email address',
            $user,
            ['email' => $user->email],
            $user,
            'email_verified',
        );

        if ($autoLogin) {
            Auth::guard('web')->login($user, false);

            if ($request->hasSession()) {
                $request->session()->regenerate();
            }

            $this->recentAuth->mark($request);

            $user->forceFill([
                'last_login_at' => now(),
                'last_login_ip' => $request->ip(),
            ])->save();

            $this->activityLogger->log(
                'auth',
                'Signed in',
                $user,
                ['email' => $user->email],
                $user,
                'login',
            );
        }

        if ($firstVerification) {
            $this->welcomeEmail->sendOnce($user);
        }

        return response()->json([
            'success' => true,
            'message' => $autoLogin
                ? 'Email verified successfully. Welcome to 1stPrompt!'
                : 'Email verified successfully. Please sign in.',
            'auto_login' => $autoLogin,
            'data' => new AuthUserResource($user->fresh()->load('roles.permissions')),
        ]);
    }

    /**
     * Password reauthentication for sensitive profile actions. Google-only
     * customers must verify with Google instead.
     */
    public function reauth(ReauthRequest $request): JsonResponse
    {
        $user = $request->user();

        if (! $user->password_configured) {
            return response()->json([
                'success' => false,
                'message' => 'This account has no password configured. Verify with Google instead.',
                'code' => 'PASSWORD_NOT_CONFIGURED',
            ], 422);
        }

        if (! Hash::check((string) $request->validated('password'), (string) $user->password)) {
            throw ValidationException::withMessages([
                'password' => ['The password is incorrect.'],
            ]);
        }

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->recentAuth->mark($request);

        return response()->json([
            'success' => true,
            'message' => 'Identity confirmed.',
        ]);
    }

    private function stagedVerification(Request $request): ?array
    {
        if (! $request->hasSession()) {
            return null;
        }

        $staged = $request->session()->get(self::VERIFICATION_SESSION_KEY);

        return is_array($staged) ? $staged : null;
    }

    private function autoConfirmNotAllowed(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Automatic verification is not available in this browser. Use the confirmation button to verify your email.',
            'code' => 'AUTO_CONFIRM_NOT_ALLOWED',
        ], 403);
    }

    private function forgetStagedVerification(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::VERIFICATION_SESSION_KEY);
        }
    }

    private function forgetSignupBinding(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::SIGNUP_SESSION_KEY);
        }
    }

    /**
     * True only when the verification link is opened in the browser session
     * that created this pending signup. The check uses server-side session
     * state, so another browser or an email scanner never matches.
     */
    private function isOriginalSignupBrowser(Request $request, User $user): bool
    {
        if (! $request->hasSession()) {
            return false;
        }

        $binding = $request->session()->get(self::SIGNUP_SESSION_KEY);

        if (! is_array($binding)) {
            return false;
        }

        return (int) ($binding['user_id'] ?? 0) === (int) $user->getKey()
            && hash_equals(
                (string) ($binding['email_hash'] ?? ''),
                sha1($user->getEmailForVerification())
            );
    }

    private function verificationError(string $code, string $message, int $status): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'code' => $code,
        ], $status);
    }

    private function verificationRedirect(Request $request, string $status): JsonResponse|RedirectResponse
    {
        $messages = [
            'expired' => 'This verification link has expired. Please request a new one.',
            'invalid' => 'This verification link is invalid. Please request a new one.',
            'already_verified' => 'This email address is already verified. Please sign in.',
            'inactive' => 'This account has been deactivated.',
            'account_conflict' => 'Another account is already signed in. Sign out first, then open the link again.',
        ];

        if ($request->expectsJson()) {
            return response()->json([
                'success' => false,
                'message' => $messages[$status] ?? $messages['invalid'],
                'code' => strtoupper('verification_'.$status),
            ], $status === 'expired' || $status === 'invalid' ? 403 : 409);
        }

        return redirect()->away($this->frontend().'/login?verification='.$status);
    }

    private function frontend(): string
    {
        return rtrim((string) config('app.frontend_url'), '/');
    }
}
