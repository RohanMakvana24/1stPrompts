<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityLogResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Role;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'range' => ['sometimes', 'nullable', 'in:7d,30d,90d,12m'],
        ]);
        $range = $validated['range'] ?? '30d';

        $canViewCustomers = Gate::allows('viewAny', User::class);
        // Administrator management is restricted to Super Admins.
        $canViewAdministrators = $user->isSuperAdmin() && $user->checkPermissionTo('admins.view');
        $canViewRoles = Gate::allows('viewAny', Role::class);
        $canViewActivity = Gate::allows('viewAny', Activity::class);

        $stats = [];
        $trend = null;
        $recentCustomers = [];
        $recentActivity = [];

        if ($canViewCustomers) {
            $customers = User::query()->customers();

            $stats['total_customers'] = (clone $customers)->count();
            $stats['active_customers'] = (clone $customers)->where('is_active', true)->count();
            $stats['inactive_customers'] = (clone $customers)->where('is_active', false)->count();
            $stats['verified_customers'] = (clone $customers)->whereNotNull('email_verified_at')->count();
            $stats['unverified_customers'] = (clone $customers)->whereNull('email_verified_at')->count();
            $stats['new_customers_this_month'] = (clone $customers)
                ->where('created_at', '>=', now()->startOfMonth())
                ->count();
            $stats['new_customers_last_30_days'] = (clone $customers)
                ->where('created_at', '>=', now()->subDays(29)->startOfDay())
                ->count();

            $trend = $this->buildRegistrationTrend($range);

            $recentCustomers = UserResource::collection(
                User::query()
                    ->customers()
                    ->with('roles.permissions')
                    ->latest()
                    ->limit(5)
                    ->get()
            )->resolve($request);
        }

        if ($canViewAdministrators) {
            $administrators = User::query()->administrators();
            $stats['total_administrators'] = (clone $administrators)->count();
            $stats['active_administrators'] = (clone $administrators)->where('is_active', true)->count();
        }

        if ($canViewRoles) {
            $stats['total_roles'] = Role::query()->where('guard_name', 'web')->count();
        }

        if ($canViewActivity) {
            $recentActivity = ActivityLogResource::collection(
                Activity::query()->with(['causer', 'subject'])->latest()->limit(6)->get()
            )->resolve($request);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'stats' => $stats,
                'registration_trend' => $trend,
                'recent_customers' => $recentCustomers,
                'recent_activity' => $recentActivity,
                'can' => [
                    'view_customers' => $canViewCustomers,
                    'view_administrators' => $canViewAdministrators,
                    'view_roles' => $canViewRoles,
                    'view_activity' => $canViewActivity,
                ],
            ],
        ]);
    }

    /**
     * Build a zero-filled registration series for real customer signups.
     *
     * @return array{range: string, total: int, points: array<int, array{key: string, label: string, date: string, count: int}>}
     */
    private function buildRegistrationTrend(string $range): array
    {
        $now = now();
        $monthly = $range === '12m';

        if ($monthly) {
            $start = $now->copy()->startOfMonth()->subMonths(11);
        } else {
            $days = ['7d' => 7, '30d' => 30, '90d' => 90][$range];
            $start = $now->copy()->startOfDay()->subDays($days - 1);
        }

        $timestamps = User::query()
            ->customers()
            ->where('created_at', '>=', $start)
            ->get(['created_at'])
            ->pluck('created_at');

        $counts = [];
        foreach ($timestamps as $timestamp) {
            if ($timestamp === null) {
                continue;
            }

            $key = $monthly ? $timestamp->format('Y-m') : $timestamp->format('Y-m-d');
            $counts[$key] = ($counts[$key] ?? 0) + 1;
        }

        $points = [];
        $cursor = $start->copy();
        $iterations = $monthly ? 12 : $days;

        for ($i = 0; $i < $iterations; $i++) {
            $key = $monthly ? $cursor->format('Y-m') : $cursor->format('Y-m-d');

            $points[] = [
                'key' => $key,
                'label' => $monthly ? $cursor->format('M Y') : $cursor->format('M j'),
                'date' => $cursor->format('Y-m-d'),
                'count' => $counts[$key] ?? 0,
            ];

            $monthly ? $cursor->addMonth() : $cursor->addDay();
        }

        return [
            'range' => $range,
            'total' => array_sum(array_column($points, 'count')),
            'points' => $points,
        ];
    }
}
