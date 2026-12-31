<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RolesAndPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $guard = 'web';

        $groups = config('rbac.permission_groups', []);
        $allPermissions = [];

        foreach ($groups as $permissions) {
            foreach (array_keys($permissions) as $permissionName) {
                Permission::findOrCreate($permissionName, $guard);
                $allPermissions[] = $permissionName;
            }
        }

        $existing = Role::where('guard_name', $guard)->pluck('name')->all();
        foreach (array_values(config('rbac.roles', [])) as $roleName) {
            Role::findOrCreate($roleName, $guard);
        }

        $superAdmin = Role::findByName(config('rbac.super_admin_role', 'Super Admin'), $guard);
        $superAdmin->syncPermissions($allPermissions);

        foreach (config('rbac.role_permissions', []) as $roleName => $permissions) {
            $role = Role::findByName($roleName, $guard);

            // Keep changes made through the panel when re-running the seeder.
            if (in_array($roleName, $existing, true) && $roleName !== config('rbac.customer_role')) {
                continue;
            }
            $role->syncPermissions($permissions);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
