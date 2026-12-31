<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\SetPasswordRequest;
use App\Http\Requests\Auth\UpdatePasswordRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Requests\Auth\UploadAvatarRequest;
use App\Http\Resources\AuthUserResource;
use App\Mail\PasswordChangedMail;
use App\Services\ActivityLogger;
use App\Services\RecentAuthService;
use App\Services\UserSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class ProfileController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly RecentAuthService $recentAuth,
        private readonly UserSessionService $sessions,
    ) {}

    public function show(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => new AuthUserResource($request->user()->load('roles.permissions')),
        ]);
    }

    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        $newEmail = Str::lower(trim($data['email']));
        $emailChanged = $newEmail !== Str::lower($user->email);

        $user->name = trim($data['name']);
        $user->email = $newEmail;
        if (array_key_exists('business_name', $data)) {
            $user->business_name = $data['business_name'];
        }

        $changed = ['name', 'email'];
        if ($emailChanged) {
            $user->email_verified_at = null;
            $changed[] = 'email_verification_reset';
        }

        $user->save();

        if ($emailChanged) {
            $user->sendEmailVerificationNotification();
        }

        $this->activityLogger->log(
            'profile',
            'Updated profile details',
            $user,
            ['changed' => $changed],
            $user,
            'updated',
        );

        return response()->json([
            'success' => true,
            'message' => $emailChanged
                ? 'Profile updated. Please verify your new email address.'
                : 'Profile updated successfully.',
            'data' => new AuthUserResource($user->load('roles.permissions')),
        ]);
    }

    public function password(UpdatePasswordRequest $request): JsonResponse
    {
        if (! $this->recentAuth->isRecent($request)) {
            return $this->reauthRequired();
        }

        $user = $request->user();

        if (! $user->password_configured) {
            return response()->json([
                'success' => false,
                'message' => 'No password is set for this account. Use Set Password instead.',
                'code' => 'PASSWORD_NOT_CONFIGURED',
            ], 409);
        }

        $data = $request->validated();

        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        // The password cast hashes the value; never log the password itself.
        $user->forceFill([
            'password' => $data['password'],
            'password_configured' => true,
            'remember_token' => Str::random(60),
        ])->save();

        $this->sessions->terminateOtherSessions($user, $this->currentSessionId($request));

        try {
            Mail::to($user->getEmailForPasswordReset())->send(new PasswordChangedMail($user));
        } catch (Throwable $exception) {
            report($exception);
        }

        $this->activityLogger->log(
            'profile',
            'Changed account password',
            $user,
            [],
            $user,
            'password_changed',
        );

        return response()->json([
            'success' => true,
            'message' => 'Password changed successfully.',
        ]);
    }

    /**
     * Configure a first local password for a Google-only customer.
     */
    public function setPassword(SetPasswordRequest $request): JsonResponse
    {
        if (! $this->recentAuth->isRecent($request)) {
            return $this->reauthRequired();
        }

        $user = $request->user();

        if ($user->password_configured) {
            return response()->json([
                'success' => false,
                'message' => 'A password is already configured for this account. Use Change Password instead.',
                'code' => 'PASSWORD_ALREADY_CONFIGURED',
            ], 409);
        }

        $data = $request->validated();

        // The password cast hashes the value; never log the password itself.
        $user->forceFill([
            'password' => $data['password'],
            'password_configured' => true,
            'remember_token' => Str::random(60),
        ])->save();

        $this->sessions->terminateOtherSessions($user, $this->currentSessionId($request));

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->recentAuth->mark($request);

        try {
            Mail::to($user->getEmailForPasswordReset())->send(new PasswordChangedMail($user));
        } catch (Throwable $exception) {
            report($exception);
        }

        $this->activityLogger->log(
            'auth',
            'Configured a local password',
            $user,
            [],
            $user,
            'password_configured',
        );

        return response()->json([
            'success' => true,
            'message' => 'Password set successfully. You can now sign in with your email and password.',
            'data' => new AuthUserResource($user->fresh()->load('roles.permissions')),
        ]);
    }

    private function reauthRequired(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Please confirm your identity to continue.',
            'code' => 'REAUTH_REQUIRED',
        ], 403);
    }

    private function currentSessionId(Request $request): ?string
    {
        return $request->hasSession() ? $request->session()->getId() : null;
    }

    public function avatar(UploadAvatarRequest $request): JsonResponse
    {
        $user = $request->user();
        $file = $request->file('avatar');

        $oldAvatar = $user->avatar;
        $path = $file->store('avatars', 'public');

        $user->forceFill(['avatar' => $path])->save();

        if ($oldAvatar && ! Str::startsWith($oldAvatar, ['http://', 'https://'])) {
            Storage::disk('public')->delete($oldAvatar);
        }

        $this->activityLogger->log(
            'profile',
            'Updated profile picture',
            $user,
            [],
            $user,
            'avatar_updated',
        );

        return response()->json([
            'success' => true,
            'message' => 'Profile picture updated.',
            'data' => new AuthUserResource($user->load('roles.permissions')),
        ]);
    }
}
