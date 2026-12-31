<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class CreateAdminCommand extends Command
{
    protected $signature = 'admin:create
        {--name= : Administrator name (interactive prompt when omitted)}
        {--email= : Administrator email (interactive prompt when omitted)}
        {--password= : Password for non-interactive use (prefer the hidden prompt)}
        {--confirm-password= : Password confirmation for non-interactive use}
        {--force : Update/grant Super Admin without asking when the email already exists}';

    protected $description = 'Create or promote a Super Admin account securely';

    public function handle(ActivityLogger $activityLogger, PermissionRegistrar $permissionRegistrar): int
    {
        $name = $this->option('name') ?: $this->ask('Full name');
        $email = $this->option('email') ?: $this->ask('Email address');

        $existing = is_string($email)
            ? User::withTrashed()->where('email', strtolower(trim($email)))->first()
            : null;

        $password = $this->option('password');
        if (! is_string($password) || $password === '') {
            $password = $this->secret('Password (hidden, minimum 8 characters)');
            $confirmation = $this->secret('Confirm password');
        } else {
            $confirmation = $this->option('confirm-password') ?? $password;
        }

        $validator = Validator::make([
            'name' => is_string($name) ? trim($name) : '',
            'email' => is_string($email) ? strtolower(trim($email)) : '',
            'password' => is_string($password) ? $password : '',
            'password_confirmation' => is_string($confirmation) ? $confirmation : '',
        ], [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $validated = $validator->validated();
        $roleName = config('rbac.super_admin_role', 'Super Admin');

        if ($existing) {
            $this->warn("An account with {$validated['email']} already exists.");

            if (! $this->option('force')) {
                if (! $this->confirm('Update this account, reset its password and grant Super Admin?', false)) {
                    $this->info('No changes were made.');

                    return self::SUCCESS;
                }
            }

            $existing->forceFill([
                'name' => $validated['name'],
                'password' => Hash::make($validated['password']),
                'password_configured' => true,
                'is_active' => true,
                'email_verified_at' => $existing->email_verified_at ?? now(),
            ]);
            if ($existing->trashed()) {
                $existing->restore();
            }
            $existing->save();
            $existing->assignRole($roleName);

            $activityLogger->log(
                'admin',
                'Super Admin account updated via console',
                $existing,
                ['email' => $existing->email],
                $existing,
                'updated',
            );

            $permissionRegistrar->forgetCachedPermissions();
            $this->info("Super Admin access granted to {$existing->email}.");

            return self::SUCCESS;
        }

        $user = (new User)->forceFill([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'password_configured' => true,
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $user->save();

        // Ensure roles exist even on a fresh database where seeders were not run.
        Role::findOrCreate($roleName, 'web');
        $user->assignRole($roleName);

        $activityLogger->log(
            'admin',
            'Super Admin account created via console',
            $user,
            ['email' => $user->email],
            $user,
            'created',
        );

        $permissionRegistrar->forgetCachedPermissions();
        $this->info("Super Admin created: {$user->email}");

        return self::SUCCESS;
    }
}
