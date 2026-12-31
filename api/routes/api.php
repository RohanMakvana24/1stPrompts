<?php

use App\Http\Controllers\Api\Admin\ActivityLogController;
use App\Http\Controllers\Api\Admin\AdministratorController;
use App\Http\Controllers\Api\Admin\CustomerController;
use App\Http\Controllers\Api\Admin\DashboardController;
use App\Http\Controllers\Api\Admin\RoleController;
use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\ProfileController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public API
|--------------------------------------------------------------------------
*/

Route::get('/health', HealthController::class);

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:6,1');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:6,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:6,1');

    // Signed link sent by email. Does not require a session so it works when
    // opened from a mail client; redirects back to the frontend afterwards.
    Route::get('/email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])
        ->middleware('signed')
        ->name('verification.verify');
});

/*
|--------------------------------------------------------------------------
| Authenticated SPA session routes (Sanctum stateful cookie auth)
|--------------------------------------------------------------------------
*/

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/email/verification-notification', [AuthController::class, 'sendVerificationEmail'])
        ->middleware('throttle:6,1');

    Route::get('/profile', [ProfileController::class, 'show']);
    Route::match(['put', 'patch'], '/profile', [ProfileController::class, 'update']);
    Route::put('/profile/password', [ProfileController::class, 'password']);
    Route::post('/profile/avatar', [ProfileController::class, 'avatar']);
});

/*
|--------------------------------------------------------------------------
| Admin API
|--------------------------------------------------------------------------
*/

Route::prefix('admin')
    ->middleware(['auth:sanctum', 'active', 'permission:admin.access'])
    ->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index'])
            ->middleware('permission:dashboard.view');

        // Customers
        Route::middleware('permission:users.view')->group(function () {
            Route::get('/users', [CustomerController::class, 'index']);
            Route::get('/users/{user}', [CustomerController::class, 'show']);
        });
        Route::post('/users', [CustomerController::class, 'store'])
            ->middleware('permission:users.create');
        Route::match(['put', 'patch'], '/users/{user}', [CustomerController::class, 'update'])
            ->middleware('permission:users.update');
        Route::patch('/users/{user}/status', [CustomerController::class, 'status'])
            ->middleware('permission:users.update');
        Route::post('/users/{user}/send-password-reset', [CustomerController::class, 'sendPasswordReset'])
            ->middleware('permission:users.update');
        Route::delete('/users/{user}', [CustomerController::class, 'destroy'])
            ->middleware('permission:users.delete');

        // Administrators - Super Admin only, in addition to granular permissions.
        Route::middleware(['role:'.config('rbac.super_admin_role', 'Super Admin'), 'permission:admins.view'])->group(function () {
            Route::get('/administrators', [AdministratorController::class, 'index']);
            Route::get('/administrators/{user}', [AdministratorController::class, 'show']);
        });
        Route::middleware('role:'.config('rbac.super_admin_role', 'Super Admin'))->group(function () {
            Route::post('/administrators', [AdministratorController::class, 'store'])
                ->middleware('permission:admins.create');
            Route::match(['put', 'patch'], '/administrators/{user}', [AdministratorController::class, 'update'])
                ->middleware('permission:admins.update');
            Route::patch('/administrators/{user}/status', [AdministratorController::class, 'status'])
                ->middleware('permission:admins.update');
            Route::post('/administrators/{user}/send-password-reset', [AdministratorController::class, 'sendPasswordReset'])
                ->middleware('permission:admins.update');
            Route::delete('/administrators/{user}', [AdministratorController::class, 'destroy'])
                ->middleware('permission:admins.delete');
        });

        // Roles & permissions
        Route::get('/permissions', [RoleController::class, 'permissions'])
            ->middleware('permission:roles.view|permissions.manage');
        Route::middleware('permission:roles.view')->group(function () {
            Route::get('/roles', [RoleController::class, 'index']);
            Route::get('/roles/{role}', [RoleController::class, 'show']);
        });
        Route::post('/roles', [RoleController::class, 'store'])
            ->middleware('permission:roles.create');
        Route::match(['put', 'patch'], '/roles/{role}', [RoleController::class, 'update'])
            ->middleware('permission:roles.update');
        Route::delete('/roles/{role}', [RoleController::class, 'destroy'])
            ->middleware('permission:roles.delete');

        // Activity logs (read-only)
        Route::get('/activity-logs', [ActivityLogController::class, 'index'])
            ->middleware('permission:activity-logs.view');
    });
