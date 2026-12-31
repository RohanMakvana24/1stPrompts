<?php

namespace App\Models;

use App\Mail\ResetPasswordMail;
use App\Services\EmailVerificationService;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;
use Throwable;

class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes;

    /**
     * Use the session guard for role and permission checks. Sanctum stateful
     * requests authenticate through the web session, so one guard is used
     * consistently across SPA and API requests.
     */
    protected string $guard_name = 'web';

    /**
     * The attributes that are mass assignable.
     *
     * Role and permission fields are intentionally NOT mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'password_configured',
        'avatar',
        'is_active',
        'last_login_at',
        'last_login_ip',
        'google_id',
        'google_email',
        'google_avatar_url',
        'google_connected_at',
        'external_auth_provider',
        'external_auth_id',
        'plan',
        'business_name',
    ];

    /**
     * Default attribute values for new models. The database has matching
     * defaults; these keep fresh model instances consistent before a reload.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'is_active' => true,
        'plan' => 'free',
        'password_configured' => true,
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'google_id',
        'google_email',
        'google_avatar_url',
        'external_auth_id',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'welcome_email_sent_at' => 'datetime',
            'last_login_at' => 'datetime',
            'google_connected_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'password_configured' => 'boolean',
        ];
    }

    /**
     * True when a verified Google identity is linked to this account.
     */
    public function hasGoogleConnection(): bool
    {
        return filled($this->google_id);
    }

    /**
     * Trusted backend provider classification for UI and admin filters.
     *
     * @return 'email'|'google'|'email_google'
     */
    public function authProvider(): string
    {
        if (! $this->hasGoogleConnection()) {
            return 'email';
        }

        return $this->password_configured ? 'email_google' : 'google';
    }

    public function authProviderLabel(): string
    {
        return match ($this->authProvider()) {
            'google' => 'Google',
            'email_google' => 'Email + Google',
            default => 'Email',
        };
    }

    /**
     * Effective avatar URL with clear priority: manually uploaded avatar,
     * then Google profile photo, otherwise null so the UI shows initials.
     */
    public function displayAvatarUrl(): ?string
    {
        if (filled($this->avatar)) {
            return Str::startsWith((string) $this->avatar, ['http://', 'https://'])
                ? (string) $this->avatar
                : Storage::disk('public')->url((string) $this->avatar);
        }

        return filled($this->google_avatar_url) ? (string) $this->google_avatar_url : null;
    }

    /**
     * Send our branded verification email with a single-use hashed token.
     */
    public function sendEmailVerificationNotification(): void
    {
        app(EmailVerificationService::class)->send($this);
    }

    /**
     * Send our branded password reset email. Mail failures are reported but
     * never reveal whether the account exists.
     */
    public function sendPasswordResetNotification($token): void
    {
        try {
            Mail::to($this->getEmailForPasswordReset())->send(new ResetPasswordMail($this, (string) $token));
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole(config('rbac.super_admin_role', 'Super Admin'));
    }

    public function isAdministrator(): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        if ($this->relationLoaded('roles') && $this->roles->every(fn ($role) => $role->relationLoaded('permissions'))) {
            return $this->roles
                ->flatMap(fn ($role) => $role->permissions)
                ->pluck('name')
                ->contains(config('rbac.admin_access_permission', 'admin.access'));
        }

        return $this->checkPermissionTo(config('rbac.admin_access_permission', 'admin.access'));
    }

    /**
     * Primary role name used for display and routing. With multiple roles the
     * highest-privilege role wins.
     */
    public function primaryRoleName(): string
    {
        $priority = [
            config('rbac.super_admin_role', 'Super Admin'),
            'Admin',
            'Editor',
            config('rbac.customer_role', 'User'),
        ];

        $roleNames = $this->relationLoaded('roles')
            ? $this->roles->pluck('name')->all()
            : $this->getRoleNames()->all();

        foreach ($priority as $role) {
            if (in_array($role, $roleNames, true)) {
                return $role;
            }
        }

        return $roleNames[0] ?? config('rbac.customer_role', 'User');
    }

    /**
     * Customers are users that do not have access to the admin panel.
     */
    public function scopeCustomers($query)
    {
        return $query->whereDoesntHave('roles', function ($roleQuery) {
            $roleQuery->whereHas('permissions', function ($permissionQuery) {
                $permissionQuery->where('name', config('rbac.admin_access_permission', 'admin.access'));
            });
        });
    }

    /**
     * Administrators are users whose role grants admin panel access.
     */
    public function scopeAdministrators($query)
    {
        return $query->whereHas('roles', function ($roleQuery) {
            $roleQuery->whereHas('permissions', function ($permissionQuery) {
                $permissionQuery->where('name', config('rbac.admin_access_permission', 'admin.access'));
            });
        });
    }
}
