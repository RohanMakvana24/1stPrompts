<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Safe, idempotent permission upgrade for existing installations.
 *
 * - Creates any missing permissions from config/rbac.php.
 * - Grants only newly introduced permissions to roles whose default set
 *   includes them, so administrator-customised permissions are preserved.
 * - Maps legacy permission names (categories.update / tags.update) to the
 *   Phase 3 replacements without removing anything else.
 */
class SyncRbacPermissions extends Command
{
    protected $signature = 'rbac:sync {--restrict-legacy-editor : Remove only legacy taxonomy delete grants from Editor} {--restrict-legacy-editor-prompts : Remove legacy prompt delete/publish grants from Editor} {--dry-run : Report planned changes without writing them}';

    protected $description = 'Idempotently create missing permissions and grant newly introduced permissions to existing roles';

    /**
     * Legacy permission names replaced during Phase 3 and Phase 4.
     *
     * @var array<string, string>
     */
    private const LEGACY_MAP = [
        'categories.update' => 'categories.edit',
        'tags.update' => 'tags.edit',
        'prompts.update' => 'prompts.edit',
    ];

    public function handle(): int
    {
        $guard = 'web';
        $dryRun = (bool) $this->option('dry-run');

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $knownBefore = Permission::where('guard_name', $guard)->pluck('name')->all();
        $existingRoles = Role::where('guard_name', $guard)->pluck('name')->all();

        $groups = config('rbac.permission_groups', []);
        $allPermissions = [];

        foreach ($groups as $permissions) {
            foreach (array_keys($permissions) as $permissionName) {
                $allPermissions[] = $permissionName;

                if (! in_array($permissionName, $knownBefore, true)) {
                    $this->line('New permission: '.$permissionName);

                    if (! $dryRun) {
                        Permission::findOrCreate($permissionName, $guard);
                    }
                }
            }
        }

        $createdPermissions = array_values(array_diff($allPermissions, $knownBefore));

        foreach (array_values(config('rbac.roles', [])) as $roleName) {
            if (! in_array($roleName, $existingRoles, true) && ! $dryRun) {
                Role::findOrCreate($roleName, $guard);
                $this->line('Created role: '.$roleName);
            }
        }

        // Super Admin always receives every permission, additively.
        if (! $dryRun) {
            $superAdmin = Role::findByName(config('rbac.super_admin_role', 'Super Admin'), $guard);
            $superAdmin->givePermissionTo($allPermissions);
        }

        foreach (config('rbac.role_permissions', []) as $roleName => $permissions) {
            if ($roleName === config('rbac.customer_role', 'User')) {
                continue;
            }

            if (! in_array($roleName, $existingRoles, true)) {
                // Brand-new roles receive their full default set.
                if (! $dryRun) {
                    Role::findByName($roleName, $guard)->syncPermissions($permissions);
                }

                $this->line('Seeded defaults for new role: '.$roleName);

                continue;
            }

            $grant = array_values(array_intersect($createdPermissions, $permissions));

            if ($grant === []) {
                continue;
            }

            $this->line('Granting to '.$roleName.': '.implode(', ', $grant));

            if (! $dryRun) {
                Role::findByName($roleName, $guard)->givePermissionTo($grant);
            }
        }

        if ($this->option('restrict-legacy-editor') && in_array('Editor', $existingRoles, true)) {
            $editor = Role::findByName('Editor', $guard);
            foreach (['categories.delete', 'tags.delete'] as $permission) {
                if ($editor->permissions->contains('name', $permission)) {
                    $this->line('Remove legacy Editor grant: '.$permission);
                    if (! $dryRun) {
                        $editor->revokePermissionTo($permission);
                    }
                }
            }
        }

        if ($this->option('restrict-legacy-editor-prompts') && in_array('Editor', $existingRoles, true)) {
            $editor = Role::findByName('Editor', $guard);
            foreach (['prompts.delete', 'prompts.publish'] as $permission) {
                if ($editor->permissions->contains('name', $permission)) {
                    $this->line('Remove legacy Editor prompt grant: '.$permission);
                    if (! $dryRun) {
                        $editor->revokePermissionTo($permission);
                    }
                }
            }
        }

        // Legacy renames keep existing custom grants working.
        $existingAfter = $dryRun
            ? $knownBefore
            : Permission::where('guard_name', $guard)->pluck('name')->all();

        foreach (Role::where('guard_name', $guard)->get() as $role) {
            foreach (self::LEGACY_MAP as $legacy => $replacement) {
                if (! in_array($legacy, $existingAfter, true) || ! in_array($replacement, $existingAfter, true)) {
                    continue;
                }

                if ($role->checkPermissionTo($legacy, $guard) && ! $role->checkPermissionTo($replacement, $guard)) {
                    $this->line('Mapping '.$legacy.' -> '.$replacement.' on role '.$role->name);

                    if (! $dryRun) {
                        $role->givePermissionTo($replacement);
                    }
                }
            }
        }

        if (! $dryRun) {
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }

        $this->info($dryRun ? 'Dry run complete. No changes written.' : 'Permissions synchronised.');

        return self::SUCCESS;
    }
}
