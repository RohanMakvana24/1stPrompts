<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListAdministratorsRequest;
use App\Http\Requests\Admin\StoreAdministratorRequest;
use App\Http\Requests\Admin\UpdateAdministratorRequest;
use App\Http\Requests\Admin\UpdateAdministratorStatusRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\AdministratorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

class AdministratorController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly AdministratorService $administrators,
    ) {}

    public function index(ListAdministratorsRequest $request): AnonymousResourceCollection
    {
        $this->ensureSuperAdmin($request);

        $filters = $request->validated();
        $query = User::query()->administrators()->with('roles.permissions');

        if (($search = trim((string) ($filters['search'] ?? ''))) !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $query->where(function ($builder) use ($like) {
                $builder->where('name', 'like', $like)->orWhere('email', 'like', $like);
            });
        }

        if (($filters['status'] ?? null) === 'active') {
            $query->where('is_active', true);
        } elseif (($filters['status'] ?? null) === 'inactive') {
            $query->where('is_active', false);
        }

        if (! empty($filters['role'])) {
            $roleName = $filters['role'];
            $query->whereHas('roles', fn ($builder) => $builder->where('name', $roleName));
        }

        if (! empty($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }

        $sort = $filters['sort'] ?? 'created_at';
        $direction = strtolower((string) ($filters['direction'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sort, $direction);
        if ($sort !== 'id') {
            $query->orderBy('id', $direction);
        }

        $administrators = $query
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();

        return UserResource::collection($administrators)->additional(['success' => true]);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->ensureSuperAdmin($request);
        $this->ensureAdministrator($user);

        return response()->json([
            'success' => true,
            'data' => new UserResource($user->load('roles.permissions')),
        ]);
    }

    public function store(StoreAdministratorRequest $request): JsonResponse
    {
        $this->ensureSuperAdmin($request);

        $data = $request->validated();
        $role = $this->resolveAdminRole($data['role']);

        $administrator = User::create([
            'name' => trim($data['name']),
            'email' => Str::lower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'password_configured' => true,
            'is_active' => (bool) ($data['is_active'] ?? true),
            'email_verified_at' => now(),
        ]);

        $administrator->assignRole($role);

        $this->activityLogger->log(
            'administrators',
            'Created administrator account',
            $administrator,
            [
                'email' => $administrator->email,
                'role' => $role->name,
                'is_active' => $administrator->is_active,
            ],
            $request->user(),
            'created',
        );

        return response()->json([
            'success' => true,
            'message' => 'Administrator created successfully.',
            'data' => new UserResource($administrator->load('roles.permissions')),
        ], 201);
    }

    public function update(UpdateAdministratorRequest $request, User $user): JsonResponse
    {
        $this->ensureSuperAdmin($request);
        $this->ensureAdministrator($user);

        $actor = $request->user();
        $data = $request->validated();

        $newRole = isset($data['role']) ? $this->resolveAdminRole($data['role']) : null;
        $roleChanging = $newRole !== null && $this->wouldChangeRole($user, $newRole->name);

        if ($roleChanging) {
            if ($actor->is($user)) {
                throw ValidationException::withMessages([
                    'role' => 'You cannot change your own role.',
                ]);
            }

            // Removing Super Admin through a role change must never leave the
            // system without an active Super Admin.
            $removingSuperAdmin = $user->isSuperAdmin()
                && $newRole->name !== config('rbac.super_admin_role', 'Super Admin');

            $this->administrators->protectLastSuperAdmin($user, $removingSuperAdmin);
        }

        $newEmail = Str::lower(trim($data['email']));
        $emailChanged = $newEmail !== Str::lower((string) $user->email);
        $previousRole = $user->primaryRoleName();

        $user->name = trim($data['name']);
        $user->email = $newEmail;

        if ($emailChanged) {
            $user->email_verified_at = null;
        }

        $user->save();

        if ($roleChanging && $newRole !== null) {
            $user->syncRoles([$newRole]);
        }

        if ($emailChanged) {
            $user->sendEmailVerificationNotification();
        }

        $user->refresh();
        $user->load('roles.permissions');

        $this->activityLogger->log(
            'administrators',
            'Updated administrator account',
            $user,
            [
                'email' => $user->email,
                'email_changed' => $emailChanged,
                'role' => ['from' => $previousRole, 'to' => $user->primaryRoleName()],
            ],
            $actor,
            'updated',
        );

        return response()->json([
            'success' => true,
            'message' => $emailChanged
                ? 'Administrator updated. A verification email was sent to the new address.'
                : 'Administrator updated successfully.',
            'data' => new UserResource($user),
        ]);
    }

    public function status(UpdateAdministratorStatusRequest $request, User $user): JsonResponse
    {
        $this->ensureSuperAdmin($request);
        $this->ensureAdministrator($user);

        $actor = $request->user();
        $isActive = (bool) $request->validated('is_active');
        $wasActive = (bool) $user->is_active;

        if ($wasActive === $isActive) {
            return response()->json([
                'success' => true,
                'message' => $isActive ? 'Administrator is already active.' : 'Administrator is already inactive.',
                'data' => new UserResource($user->load('roles.permissions')),
            ]);
        }

        if (! $isActive) {
            $this->administrators->assertNotSelf($actor, $user, 'deactivate');
            $this->administrators->protectLastSuperAdmin($user, true);
        }

        $user->forceFill(['is_active' => $isActive])->save();

        if (! $isActive) {
            $this->administrators->terminateAccess($user);
        }

        $this->activityLogger->log(
            'administrators',
            $isActive ? 'Activated administrator account' : 'Deactivated administrator account',
            $user,
            ['email' => $user->email, 'is_active' => ['from' => $wasActive, 'to' => $isActive]],
            $actor,
            'status_changed',
        );

        return response()->json([
            'success' => true,
            'message' => $isActive ? 'Administrator activated successfully.' : 'Administrator deactivated successfully.',
            'data' => new UserResource($user->load('roles.permissions')),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->ensureSuperAdmin($request);
        $this->ensureAdministrator($user);

        $actor = $request->user();
        $this->administrators->assertNotSelf($actor, $user, 'delete');
        $this->administrators->protectLastSuperAdmin($user, true);

        $administratorId = $user->getKey();
        $email = $user->email;
        $role = $user->primaryRoleName();

        $this->administrators->terminateAccess($user);
        $user->delete();

        $this->activityLogger->log(
            'administrators',
            'Deleted administrator account',
            $user,
            ['administrator_id' => $administratorId, 'email' => $email, 'role' => $role],
            $actor,
            'deleted',
        );

        return response()->json([
            'success' => true,
            'message' => 'Administrator deleted successfully.',
        ]);
    }

    public function sendPasswordReset(Request $request, User $user): JsonResponse
    {
        $this->ensureSuperAdmin($request);
        $this->ensureAdministrator($user);

        if (! $user->is_active) {
            throw ValidationException::withMessages([
                'account' => 'Cannot send a password reset to a deactivated account. Activate it first.',
            ]);
        }

        $status = Password::sendResetLink(['email' => $user->email]);

        if ($status !== Password::RESET_LINK_SENT) {
            throw ValidationException::withMessages([
                'email' => [__($status)],
            ]);
        }

        $this->activityLogger->log(
            'administrators',
            'Sent password reset link to administrator',
            $user,
            ['email' => $user->email],
            $request->user(),
            'password_reset_sent',
        );

        return response()->json([
            'success' => true,
            'message' => 'Password reset link sent to '.$user->email.'.',
        ]);
    }

    private function ensureSuperAdmin(Request $request): void
    {
        abort_unless(
            $request->user()?->isSuperAdmin() === true,
            403,
            'Only a Super Admin can manage administrators.'
        );
    }

    private function ensureAdministrator(User $user): void
    {
        abort_unless($user->isAdministrator(), 404);
    }

    private function resolveAdminRole(string $roleName): Role
    {
        $role = Role::query()
            ->where('guard_name', 'web')
            ->where('name', $roleName)
            ->firstOrFail();

        if (! $role->hasPermissionTo(config('rbac.admin_access_permission', 'admin.access'))) {
            throw ValidationException::withMessages([
                'role' => 'The selected role does not grant admin panel access.',
            ]);
        }

        return $role;
    }

    private function wouldChangeRole(User $user, string $newRoleName): bool
    {
        $currentRoles = $user->getRoleNames()->all();

        return $currentRoles !== [$newRoleName];
    }
}
