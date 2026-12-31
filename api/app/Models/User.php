<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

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
        'avatar',
        'is_active',
        'last_login_at',
        'last_login_ip',
        'google_id',
        'external_auth_provider',
        'external_auth_id',
        'plan',
        'business_name',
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
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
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
