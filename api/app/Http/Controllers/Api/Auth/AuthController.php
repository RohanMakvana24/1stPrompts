<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\AuthUserResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\UserSessionService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Socialite\Facades\Socialite;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Throwable;

class AuthController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly UserSessionService $sessions,
    ) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = User::create([
            'name' => trim($data['name']),
            'email' => Str::lower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'is_active' => true,
        ]);

        // Public registration always creates a regular customer. Any role or
        // permission input is rejected by the Form Request.
        $user->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));

        $user->sendEmailVerificationNotification();

        Auth::guard('web')->login($user, false);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $user->forceFill([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        $this->activityLogger->log(
            'auth',
            'Registered a new account',
            $user,
            ['email' => $user->email],
            $user,
            'registered',
        );

        return response()->json([
            'success' => true,
            'message' => 'Account created. Please check your email to verify your address.',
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

        if ($user->roles()->count() === 0) {
            $user->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));
        }

        Auth::guard('web')->login($user, (bool) ($data['remember'] ?? false));

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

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

        return response()->json([
            'success' => true,
            'message' => 'Signed in successfully.',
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
            Password::sendResetLink(['email' => $email]);

            $this->activityLogger->log(
                'auth',
                'Requested a password reset',
                $user,
                [],
                $user,
                'password_reset_requested',
            );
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

        $status = Password::reset($data, function (User $user, string $password) {
            $user->forceFill([
                'password' => $password,
                'remember_token' => Str::random(60),
            ])->save();

            event(new PasswordReset($user));
            $this->sessions->terminate($user);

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

        return response()->json([
            'success' => true,
            'message' => 'Your password has been reset. You can now sign in.',
        ]);
    }

    public function sendVerificationEmail(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'success' => true,
                'message' => 'Your email address is already verified.',
            ]);
        }

        $user->sendEmailVerificationNotification();

        return response()->json([
            'success' => true,
            'message' => 'A new verification link has been sent to your email address.',
        ]);
    }

    public function verifyEmail(Request $request, string $id, string $hash): JsonResponse|RedirectResponse
    {
        $frontend = rtrim((string) config('app.frontend_url'), '/');
        $user = User::find($id);

        if (! $user || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            if ($request->expectsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Invalid verification link.',
                    'code' => 'INVALID_VERIFICATION_LINK',
                ], 403);
            }

            return redirect()->away($frontend.'/login?verification=invalid');
        }

        if (! $user->hasVerifiedEmail()) {
            if (! $user->is_active) {
                if ($request->expectsJson()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'This account has been deactivated.',
                        'code' => 'ACCOUNT_INACTIVE',
                    ], 403);
                }

                return redirect()->away($frontend.'/login?oauth_error=account_inactive');
            }

            $user->markEmailAsVerified();

            $this->activityLogger->log(
                'auth',
                'Verified email address',
                $user,
                [],
                $user,
                'email_verified',
            );
        }

        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'message' => 'Email address verified.',
            ]);
        }

        return redirect()->away($frontend.'/login?verified=1');
    }

    public function googleRedirect(): RedirectResponse
    {
        if (! $this->googleConfigured()) {
            return redirect()->away($this->frontend().'/login?oauth_error=google_not_configured');
        }

        return Socialite::driver('google')->redirect();
    }

    public function googleCallback(Request $request): RedirectResponse
    {
        $frontend = $this->frontend();

        if (! $this->googleConfigured()) {
            return redirect()->away($frontend.'/login?oauth_error=google_not_configured');
        }

        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (Throwable $exception) {
            report($exception);

            return redirect()->away($frontend.'/login?oauth_error=google_failed');
        }

        $googleId = (string) $googleUser->getId();
        $email = Str::lower(trim((string) $googleUser->getEmail()));

        if ($googleId === '' || $email === '' || data_get($googleUser->user, 'email_verified') !== true) {
            return redirect()->away($frontend.'/login?oauth_error=google_failed');
        }

        $user = User::where('google_id', $googleId)->first();

        if (! $user) {
            $existing = User::where('email', $email)->first();

            if ($existing) {
                $googleEmailVerified = data_get($googleUser->user, 'email_verified', false) === true;

                // Only link to an existing account when both sides are verified.
                if ($existing->google_id || ! $existing->hasVerifiedEmail() || ! $googleEmailVerified) {
                    return redirect()->away($frontend.'/login?oauth_error=account_conflict');
                }

                $user = $existing;
            } else {
                $user = User::create([
                    'name' => $googleUser->getName() ?: strstr($email, '@', true),
                    'email' => $email,
                    'password' => Hash::make(Str::random(64)),
                    'email_verified_at' => now(),
                    'is_active' => true,
                    'google_id' => $googleId,
                    'avatar' => $googleUser->getAvatar(),
                ]);

                $user->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));

                $this->activityLogger->log(
                    'auth',
                    'Registered a new account with Google',
                    $user,
                    ['provider' => 'google'],
                    $user,
                    'registered',
                );
            }
        }

        if (! $user->is_active) {
            return redirect()->away($frontend.'/login?oauth_error=account_inactive');
        }

        $user->forceFill([
            'google_id' => $googleId,
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
            'email_verified_at' => $user->email_verified_at ?? ($email === $user->email ? now() : null),
        ])->save();

        Auth::guard('web')->login($user, true);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->activityLogger->log(
            'auth',
            'Signed in with Google',
            $user,
            ['provider' => 'google'],
            $user,
            'login',
        );

        $user->load('roles.permissions');
        $target = $user->isAdministrator() ? '/admin' : '/';

        return redirect()->away($frontend.$target);
    }

    private function googleConfigured(): bool
    {
        return filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'))
            && filled(config('services.google.redirect'));
    }

    private function frontend(): string
    {
        return rtrim((string) config('app.frontend_url'), '/');
    }
}
