<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreRoleRequest;
use App\Http\Requests\Admin\UpdateRoleRequest;
use App\Http\Resources\RoleResource;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly PermissionRegistrar $permissionRegistrar,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Role::class);

        $roles = Role::query()
            ->where('guard_name', 'web')
            ->with('permissions')
            ->withCount('users')
            ->orderBy('id')
            ->get();

        return RoleResource::collection($roles)->additional(['success' => true]);
    }

    public function permissions(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Role::class);

        $groups = [];
        $total = 0;

        foreach (config('rbac.permission_groups', []) as $groupName => $permissions) {
            $items = [];
            foreach ($permissions as $name => $label) {
                $items[] = ['name' => $name, 'label' => $label];
                $total++;
            }

            $groups[] = [
                'name' => $groupName,
                'permissions' => $items,
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'groups' => $groups,
                'total' => $total,
            ],
        ]);
    }

    public function show(Role $role): JsonResponse
    {
        $this->authorize('view', $role);

        return response()->json([
            'success' => true,
            'data' => new RoleResource($role->load('permissions')->loadCount('users')),
        ]);
    }

    public function store(StoreRoleRequest $request): JsonResponse
    {
        $this->authorize('create', Role::class);

        $actor = $request->user();
        $data = $request->validated();
        $name = trim($data['name']);
        $permissionNames = array_values(array_unique($data['permissions'] ?? []));

        $reserved = array_merge(
            config('rbac.system_roles', []),
            config('rbac.protected_roles', []),
        );

        if (in_array($name, $reserved, true)) {
            throw ValidationException::withMessages([
                'name' => 'That role name is reserved for a system role.',
            ]);
        }

        $this->assertCanGrantPermissions($actor, $permissionNames);

        $role = Role::create([
            'name' => $name,
            'guard_name' => 'web',
        ]);

        $role->syncPermissions($permissionNames);
        $this->permissionRegistrar->forgetCachedPermissions();

        $this->activityLogger->log(
            'roles',
            'Created role',
            $role,
            ['role' => $role->name, 'permissions' => $permissionNames],
            $actor,
            'created',
        );

        return response()->json([
            'success' => true,
            'message' => 'Role created successfully.',
            'data' => new RoleResource($role->fresh()->load('permissions')->loadCount('users')),
        ], 201);
    }

    public function update(UpdateRoleRequest $request, Role $role): JsonResponse
    {
        $this->authorize('update', $role);

        $actor = $request->user();
        $data = $request->validated();

        if ($this->isProtectedRole($role)) {
            throw ValidationException::withMessages([
                'role' => "The {$role->name} role is protected and cannot be modified.",
            ]);
        }

        if (! $actor->isSuperAdmin() && $actor->hasRole($role->name)) {
            throw new AuthorizationException('You cannot modify a role that is assigned to your own account.');
        }

        $previousName = $role->name;
        $newName = $previousName;

        if (array_key_exists('name', $data) && is_string($data['name'])) {
            $candidate = trim($data['name']);

            if ($candidate !== $previousName) {
                if ($this->isSystemRole($role)) {
                    throw ValidationException::withMessages([
                        'name' => 'System roles cannot be renamed.',
                    ]);
                }

                $newName = $candidate;
            }
        }

        $currentPermissions = $role->permissions()->pluck('name')->all();
        $newPermissions = array_key_exists('permissions', $data)
            ? array_values(array_unique($data['permissions'] ?? []))
            : $currentPermissions;

        $this->assertCanGrantPermissions($actor, $currentPermissions);
        $this->assertCanGrantPermissions($actor, $newPermissions);
        if (in_array('admin.access', $currentPermissions, true) && ! in_array('admin.access', $newPermissions, true) && ($this->isSystemRole($role) || $role->users()->exists())) {
            throw ValidationException::withMessages(['permissions' => 'Reassign administrators before removing panel access. System admin roles must retain access.']);
        }

        if ($newName !== $previousName) {
            $role->name = $newName;
            $role->save();
        }

        $role->syncPermissions($newPermissions);
        $this->permissionRegistrar->forgetCachedPermissions();

        $added = array_values(array_diff($newPermissions, $currentPermissions));
        $removed = array_values(array_diff($currentPermissions, $newPermissions));

        $this->activityLogger->log(
            'roles',
            'Updated role',
            $role,
            [
                'role' => $role->name,
                'previous_name' => $previousName,
                'permissions_added' => $added,
                'permissions_removed' => $removed,
            ],
            $actor,
            'updated',
        );

        return response()->json([
            'success' => true,
            'message' => 'Role updated successfully.',
            'data' => new RoleResource($role->fresh()->load('permissions')->loadCount('users')),
        ]);
    }

    public function destroy(Request $request, Role $role): JsonResponse
    {
        $this->authorize('delete', $role);

        $actor = $request->user();

        if ($this->isSystemRole($role)) {
            throw ValidationException::withMessages([
                'role' => 'System roles cannot be deleted.',
            ]);
        }

        if (! $actor->isSuperAdmin() && $actor->hasRole($role->name)) {
            throw new AuthorizationException('You cannot delete a role that is assigned to your own account.');
        }

        $roleName = $role->name;
        $permissions = $role->permissions()->pluck('name')->all();

        $this->assertCanGrantPermissions($actor, $permissions);

        $usersCount = $role->users()->count();

        if ($usersCount > 0) {
            throw ValidationException::withMessages([
                'role' => "Cannot delete a role that is assigned to {$usersCount} user(s). Reassign them first.",
            ]);
        }

        $role->delete();
        $this->permissionRegistrar->forgetCachedPermissions();

        $this->activityLogger->log(
            'roles',
            'Deleted role',
            null,
            ['role' => $roleName, 'permissions' => $permissions],
            $actor,
            'deleted',
        );

        return response()->json([
            'success' => true,
            'message' => 'Role deleted successfully.',
        ]);
    }

    private function isSystemRole(Role $role): bool
    {
        return in_array($role->name, config('rbac.system_roles', []), true);
    }

    private function isProtectedRole(Role $role): bool
    {
        return in_array($role->name, config('rbac.protected_roles', []), true);
    }

    /**
     * Prevent privilege escalation: actors who are not Super Admins can only
     * grant or manage permissions they already hold themselves.
     *
     * @param  array<int, string>  $permissionNames
     */
    private function assertCanGrantPermissions(User $actor, array $permissionNames): void
    {
        if ($actor->isSuperAdmin()) {
            return;
        }

        $ownPermissions = $actor->getAllPermissions()->pluck('name')->all();
        $forbidden = array_values(array_diff($permissionNames, $ownPermissions));

        if ($forbidden !== []) {
            throw new AuthorizationException('You cannot grant or manage permissions you do not hold yourself.');
        }
    }
}
