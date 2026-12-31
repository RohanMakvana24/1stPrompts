<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListCustomersRequest;
use App\Http\Requests\Admin\StoreCustomerRequest;
use App\Http\Requests\Admin\UpdateCustomerRequest;
use App\Http\Requests\Admin\UpdateCustomerStatusRequest;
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

class CustomerController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly AdministratorService $administrators,
    ) {}

    public function index(ListCustomersRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', User::class);

        $filters = $request->validated();
        $query = User::query()->customers()->with('roles.permissions');

        if (($search = trim((string) ($filters['search'] ?? ''))) !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $query->where(function ($builder) use ($like) {
                $builder->where('name', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('business_name', 'like', $like);
            });
        }

        if (($filters['status'] ?? null) === 'active') {
            $query->where('is_active', true);
        } elseif (($filters['status'] ?? null) === 'inactive') {
            $query->where('is_active', false);
        }

        if (($filters['verified'] ?? null) === 'verified') {
            $query->whereNotNull('email_verified_at');
        } elseif (($filters['verified'] ?? null) === 'unverified') {
            $query->whereNull('email_verified_at');
        }

        $provider = $filters['provider'] ?? null;

        if ($provider === 'email') {
            $query->where(function ($builder) {
                $builder->whereNull('google_id')->orWhere('google_id', '');
            });
        } elseif ($provider === 'google') {
            $query->whereNotNull('google_id')
                ->where('google_id', '!=', '')
                ->where('password_configured', false);
        } elseif ($provider === 'email_google') {
            $query->whereNotNull('google_id')
                ->where('google_id', '!=', '')
                ->where('password_configured', true);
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

        $customers = $query
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();

        return UserResource::collection($customers)->additional(['success' => true]);
    }

    public function show(User $user): JsonResponse
    {
        $this->ensureCustomer($user);
        $this->authorize('view', $user);

        return response()->json([
            'success' => true,
            'data' => new UserResource($user->load('roles.permissions')),
        ]);
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        $this->authorize('create', User::class);

        $data = $request->validated();
        $verified = (bool) ($data['email_verified'] ?? false);

        $customer = User::create([
            'name' => trim($data['name']),
            'email' => Str::lower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'password_configured' => true,
            'business_name' => $data['business_name'] ?? null,
            'is_active' => (bool) ($data['is_active'] ?? true),
            'email_verified_at' => $verified ? now() : null,
        ]);

        // Customer management can only ever assign the customer role.
        $customer->assignRole(Role::findOrCreate(config('rbac.customer_role', 'User'), 'web'));

        $this->activityLogger->log(
            'customers',
            'Created customer account',
            $customer,
            [
                'email' => $customer->email,
                'is_active' => $customer->is_active,
                'email_verified' => $verified,
            ],
            $request->user(),
            'created',
        );

        return response()->json([
            'success' => true,
            'message' => 'Customer created successfully.',
            'data' => new UserResource($customer->load('roles.permissions')),
        ], 201);
    }

    public function update(UpdateCustomerRequest $request, User $user): JsonResponse
    {
        $this->ensureCustomer($user);
        $this->authorize('update', $user);

        $data = $request->validated();
        $newEmail = Str::lower(trim($data['email']));
        $emailChanged = $newEmail !== Str::lower((string) $user->email);

        $user->name = trim($data['name']);
        $user->email = $newEmail;

        if (array_key_exists('business_name', $data)) {
            $user->business_name = $data['business_name'];
        }

        if ($emailChanged) {
            $user->email_verified_at = null;
        }

        $user->save();

        if ($emailChanged) {
            $user->sendEmailVerificationNotification();
        }

        $this->activityLogger->log(
            'customers',
            'Updated customer account',
            $user,
            ['email' => $user->email, 'email_changed' => $emailChanged],
            $request->user(),
            'updated',
        );

        return response()->json([
            'success' => true,
            'message' => $emailChanged
                ? 'Customer updated. A verification email was sent to the new address.'
                : 'Customer updated successfully.',
            'data' => new UserResource($user->load('roles.permissions')),
        ]);
    }

    public function status(UpdateCustomerStatusRequest $request, User $user): JsonResponse
    {
        $this->ensureCustomer($user);
        $this->authorize('changeStatus', $user);

        $isActive = (bool) $request->validated('is_active');
        $wasActive = (bool) $user->is_active;

        if ($wasActive === $isActive) {
            return response()->json([
                'success' => true,
                'message' => $isActive ? 'Customer is already active.' : 'Customer is already inactive.',
                'data' => new UserResource($user->load('roles.permissions')),
            ]);
        }

        $user->forceFill(['is_active' => $isActive])->save();

        if (! $isActive) {
            // Revoke existing sessions, remember tokens and personal tokens.
            $this->administrators->terminateAccess($user);
        }

        $this->activityLogger->log(
            'customers',
            $isActive ? 'Activated customer account' : 'Deactivated customer account',
            $user,
            ['email' => $user->email, 'is_active' => ['from' => $wasActive, 'to' => $isActive]],
            $request->user(),
            'status_changed',
        );

        return response()->json([
            'success' => true,
            'message' => $isActive ? 'Customer activated successfully.' : 'Customer deactivated successfully.',
            'data' => new UserResource($user->load('roles.permissions')),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->ensureCustomer($user);
        $this->authorize('delete', $user);

        $customerId = $user->getKey();
        $email = $user->email;

        $this->administrators->terminateAccess($user);
        $user->delete();

        $this->activityLogger->log(
            'customers',
            'Deleted customer account',
            $user,
            ['customer_id' => $customerId, 'email' => $email],
            $request->user(),
            'deleted',
        );

        return response()->json([
            'success' => true,
            'message' => 'Customer deleted successfully.',
        ]);
    }

    public function sendPasswordReset(Request $request, User $user): JsonResponse
    {
        $this->ensureCustomer($user);
        $this->authorize('sendPasswordReset', $user);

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
            'customers',
            'Sent password reset link to customer',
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

    /**
     * Administrators are managed through the dedicated administrators endpoints.
     */
    private function ensureCustomer(User $user): void
    {
        abort_if($user->isAdministrator(), 404);
    }
}
