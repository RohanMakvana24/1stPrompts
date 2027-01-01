<?php

use App\Http\Controllers\Api\Admin\ActivityLogController;
use App\Http\Controllers\Api\Admin\AdministratorController;
use App\Http\Controllers\Api\Admin\CategoryController;
use App\Http\Controllers\Api\Admin\CustomerController;
use App\Http\Controllers\Api\Admin\DashboardController;
use App\Http\Controllers\Api\Admin\PromptController as AdminPromptController;
use App\Http\Controllers\Api\Admin\PromptImageController as AdminPromptImageController;
use App\Http\Controllers\Api\Admin\RoleController;
use App\Http\Controllers\Api\Admin\TagController as AdminTagController;
use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\Auth\GoogleAuthController;
use App\Http\Controllers\Api\Catalog\CatalogActivityController;
use App\Http\Controllers\Api\Catalog\CategoryController as PublicCategoryController;
use App\Http\Controllers\Api\Catalog\PersonalizationController;
use App\Http\Controllers\Api\Catalog\PromptController as PublicPromptController;
use App\Http\Controllers\Api\Catalog\PromptImageController;
use App\Http\Controllers\Api\Catalog\TagController as PublicTagController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\PublicUploadController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public API
|--------------------------------------------------------------------------
*/

Route::get('/catalog/prompts', [PublicPromptController::class, 'index']);
Route::get('/catalog/prompts/{slug}', [PublicPromptController::class, 'show']);
Route::get('/uploads/public/{path}', PublicUploadController::class)->where('path', '.*');
Route::get('/health', HealthController::class);
Route::get('/catalog/images/{image}/{variant}', PromptImageController::class)
    ->whereIn('variant', ['preview', 'thumbnail'])
    ->name('catalog.prompt-image');

// Public taxonomy. Static routes are registered before {slug} so
// /categories/tree and /categories/featured never match as slugs.
Route::get('/categories', [PublicCategoryController::class, 'index']);
Route::get('/categories/tree', [PublicCategoryController::class, 'tree']);
Route::get('/categories/featured', [PublicCategoryController::class, 'featured']);
Route::get('/categories/{slug}', [PublicCategoryController::class, 'show']);
Route::get('/tags', [PublicTagController::class, 'index']);
Route::get('/tags/{slug}', [PublicTagController::class, 'show']);

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:6,1');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:6,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:6,1');

    // Separate confirmation endpoints for the signed verification link. The GET
    // entry point lives in routes/web.php so it can stage a session value.
    // Automatic confirmation is only for the original signup browser; manual
    // confirmation is the explicit cross-browser fallback.
    Route::post('/email/verify/auto', [AuthController::class, 'confirmVerificationAuto'])
        ->middleware('throttle:10,1');
    Route::post('/email/verify/manual', [AuthController::class, 'confirmVerificationManual'])
        ->middleware('throttle:10,1');
    Route::post('/email/resend-verification', [AuthController::class, 'resendVerification'])
        ->middleware('throttle:verification-resend');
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
        ->middleware('throttle:verification-resend');

    // Verified email is enforced on the backend for protected customer data.
    Route::middleware('verified')->group(function () {
        Route::get('/catalog/activity', [CatalogActivityController::class, 'index']);
        Route::match(['put', 'delete'], '/catalog/favorites/{id}', [CatalogActivityController::class, 'favorite'])->whereNumber('id');
        Route::post('/catalog/copies/{id}', [CatalogActivityController::class, 'copy'])->whereNumber('id');
        Route::prefix('personalizations/{id}')->whereNumber('id')->group(function () {
            Route::post('/preview', [PersonalizationController::class, 'preview'])->middleware('throttle:120,1');
            Route::get('/drafts', [PersonalizationController::class, 'index']);
            Route::post('/drafts', [PersonalizationController::class, 'save']);
            Route::delete('/drafts/{draft}', [PersonalizationController::class, 'delete'])->whereNumber('draft');
        });

        Route::get('/media', [MediaController::class, 'index']);
        Route::post('/media', [MediaController::class, 'store'])->middleware('throttle:20,1');
        Route::put('/media/order', [MediaController::class, 'reorder']);
        Route::get('/media/{id}/{variant}', [MediaController::class, 'read'])->whereNumber('id')->whereIn('variant', ['thumbnail', 'download']);
        Route::delete('/media/{id}', [MediaController::class, 'destroy'])->whereNumber('id');
        Route::put('/brand', [MediaController::class, 'saveBrand']);

        Route::get('/profile', [ProfileController::class, 'show']);
        Route::match(['put', 'patch'], '/profile', [ProfileController::class, 'update']);
        Route::put('/profile/password', [ProfileController::class, 'password']);
        Route::post('/profile/password/set', [ProfileController::class, 'setPassword'])
            ->middleware('throttle:10,1');
        Route::post('/profile/avatar', [ProfileController::class, 'avatar']);

        // Recent identity confirmation for sensitive profile changes.
        Route::post('/auth/reauth', [AuthController::class, 'reauth'])
            ->middleware('throttle:10,1');

        // Secure account linking and Google disconnection.
        Route::post('/auth/google/link/confirm', [GoogleAuthController::class, 'confirmLink'])
            ->middleware('throttle:10,1');
        Route::post('/auth/google/link/cancel', [GoogleAuthController::class, 'cancelLink']);
        Route::post('/auth/google/disconnect', [GoogleAuthController::class, 'disconnect'])
            ->middleware('throttle:10,1');
    });
});

/*
|--------------------------------------------------------------------------
| Admin API
|--------------------------------------------------------------------------
*/

Route::prefix('admin')
    ->middleware(['auth:sanctum', 'active', 'verified', 'permission:admin.access'])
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

        // Categories (tree static routes are registered before {category})
        Route::middleware('permission:categories.view')->group(function () {
            Route::get('/categories', [CategoryController::class, 'index']);
            Route::get('/categories/tree', [CategoryController::class, 'tree']);
            Route::get('/categories/{category}', [CategoryController::class, 'show']);
        });
        Route::post('/categories', [CategoryController::class, 'store'])
            ->middleware('permission:categories.create');
        Route::post('/categories/reorder', [CategoryController::class, 'reorder'])
            ->middleware('permission:categories.reorder');
        Route::post('/categories/bulk-action', [CategoryController::class, 'bulkAction'])
            ->middleware('permission:categories.manage-status|categories.manage-featured');
        Route::match(['put', 'patch'], '/categories/{category}', [CategoryController::class, 'update'])
            ->middleware('permission:categories.edit');
        Route::patch('/categories/{category}/status', [CategoryController::class, 'status'])
            ->middleware('permission:categories.manage-status');
        Route::patch('/categories/{category}/featured', [CategoryController::class, 'featured'])
            ->middleware('permission:categories.manage-featured');
        Route::post('/categories/{category}/image', [CategoryController::class, 'uploadImage'])
            ->middleware('permission:categories.edit');
        Route::delete('/categories/{category}/image', [CategoryController::class, 'removeImage'])
            ->middleware('permission:categories.edit');
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])
            ->middleware('permission:categories.delete');
        Route::post('/categories/{category}/restore', [CategoryController::class, 'restore'])
            ->middleware('permission:categories.restore')
            ->withTrashed();

        // Tags
        Route::middleware('permission:tags.view')->group(function () {
            Route::get('/tags', [AdminTagController::class, 'index']);
            Route::get('/tags/{tag}', [AdminTagController::class, 'show']);
        });
        Route::post('/tags', [AdminTagController::class, 'store'])
            ->middleware('permission:tags.create');
        Route::post('/tags/bulk-create', [AdminTagController::class, 'bulkCreate'])
            ->middleware('permission:tags.create');
        Route::post('/tags/reorder', [AdminTagController::class, 'reorder'])
            ->middleware('permission:tags.reorder');
        Route::post('/tags/bulk-action', [AdminTagController::class, 'bulkAction'])
            ->middleware('permission:tags.manage-status');
        Route::match(['put', 'patch'], '/tags/{tag}', [AdminTagController::class, 'update'])
            ->middleware('permission:tags.edit');
        Route::patch('/tags/{tag}/status', [AdminTagController::class, 'status'])
            ->middleware('permission:tags.manage-status');
        Route::delete('/tags/{tag}', [AdminTagController::class, 'destroy'])
            ->middleware('permission:tags.delete');
        Route::post('/tags/{tag}/restore', [AdminTagController::class, 'restore'])
            ->middleware('permission:tags.restore')
            ->withTrashed();

        // Prompts (static routes registered before {prompt})
        Route::middleware('permission:prompts.view')->group(function () {
            Route::get('/prompts/stats', [AdminPromptController::class, 'stats']);
            Route::get('/prompts', [AdminPromptController::class, 'index']);
        });
        Route::post('/prompts', [AdminPromptController::class, 'store'])
            ->middleware('permission:prompts.create');
        Route::post('/prompts/reorder', [AdminPromptController::class, 'reorder'])
            ->middleware('permission:prompts.reorder');
        Route::post('/prompts/bulk-action', [AdminPromptController::class, 'bulkAction']);
        Route::get('/prompts/{prompt}', [AdminPromptController::class, 'show'])
            ->middleware('permission:prompts.view');
        Route::patch('/prompts/{prompt}', [AdminPromptController::class, 'update'])
            ->middleware('permission:prompts.edit');
        Route::delete('/prompts/{prompt}', [AdminPromptController::class, 'destroy'])
            ->middleware('permission:prompts.delete');
        Route::post('/prompts/{prompt}/restore', [AdminPromptController::class, 'restore'])
            ->middleware('permission:prompts.restore')
            ->withTrashed();
        Route::post('/prompts/{prompt}/duplicate', [AdminPromptController::class, 'duplicate'])
            ->middleware('permission:prompts.duplicate');
        Route::post('/prompts/{prompt}/publish', [AdminPromptController::class, 'publish'])
            ->middleware('permission:prompts.publish');
        Route::post('/prompts/{prompt}/unpublish', [AdminPromptController::class, 'unpublish'])
            ->middleware('permission:prompts.publish');
        Route::post('/prompts/{prompt}/archive', [AdminPromptController::class, 'archive'])
            ->middleware('permission:prompts.archive');
        Route::post('/prompts/{prompt}/unarchive', [AdminPromptController::class, 'unarchive'])
            ->middleware('permission:prompts.archive');
        Route::patch('/prompts/{prompt}/featured', [AdminPromptController::class, 'featured'])
            ->middleware('permission:prompts.manage-featured');
        Route::patch('/prompts/{prompt}/trending', [AdminPromptController::class, 'trending'])
            ->middleware('permission:prompts.manage-trending');
        Route::patch('/prompts/{prompt}/access', [AdminPromptController::class, 'access'])
            ->middleware('permission:prompts.manage-access');
        Route::get('/prompts/{prompt}/versions', [AdminPromptController::class, 'versions'])
            ->middleware('permission:prompts.view-versions');
        Route::get('/prompts/{prompt}/versions/{version}', [AdminPromptController::class, 'showVersion'])
            ->middleware('permission:prompts.view-versions');
        Route::post('/prompts/{prompt}/versions/{version}/restore', [AdminPromptController::class, 'restoreVersion'])
            ->middleware('permission:prompts.restore-versions');

        // Prompt images (static routes before {image})
        Route::middleware('permission:prompts.manage-images')->group(function () {
            Route::get('/prompts/{prompt}/images', [AdminPromptImageController::class, 'index'])
                ->name('admin.prompts.images.index');
            Route::post('/prompts/{prompt}/images', [AdminPromptImageController::class, 'store'])
                ->name('admin.prompts.images.store');
            Route::post('/prompts/{prompt}/images/bulk', [AdminPromptImageController::class, 'bulkStore'])
                ->name('admin.prompts.images.bulk');
            Route::post('/prompts/{prompt}/images/reorder', [AdminPromptImageController::class, 'reorder'])
                ->name('admin.prompts.images.reorder');
            Route::get('/prompts/{prompt}/images/{image}/preview', [AdminPromptImageController::class, 'preview'])
                ->name('admin.prompts.images.preview');
            Route::get('/prompts/{prompt}/images/{image}/thumbnail', [AdminPromptImageController::class, 'thumbnail'])
                ->name('admin.prompts.images.thumbnail');
            Route::patch('/prompts/{prompt}/images/{image}', [AdminPromptImageController::class, 'update'])
                ->name('admin.prompts.images.update');
            Route::post('/prompts/{prompt}/images/{image}/replace', [AdminPromptImageController::class, 'replace'])
                ->name('admin.prompts.images.replace');
            Route::post('/prompts/{prompt}/images/{image}/primary', [AdminPromptImageController::class, 'primary'])
                ->name('admin.prompts.images.primary');
            Route::delete('/prompts/{prompt}/images/{image}', [AdminPromptImageController::class, 'destroy'])
                ->name('admin.prompts.images.destroy');
        });

        // Activity logs (read-only)
        Route::get('/activity-logs', [ActivityLogController::class, 'index'])
            ->middleware('permission:activity-logs.view');
    });
