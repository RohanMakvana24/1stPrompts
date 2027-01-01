<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BulkCategoryActionRequest;
use App\Http\Requests\Admin\ListCategoriesRequest;
use App\Http\Requests\Admin\ReorderCategoriesRequest;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryFeaturedRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryStatusRequest;
use App\Http\Requests\Admin\UploadCategoryImageRequest;
use App\Http\Resources\AdminCategoryResource;
use App\Models\Category;
use App\Services\ActivityLogger;
use App\Services\CategoryImageService;
use App\Services\TaxonomyCache;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CategoryController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly TaxonomyCache $cache,
        private readonly CategoryImageService $images,
    ) {}

    public function index(ListCategoriesRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Category::class);

        $filters = $request->validated();
        $query = Category::query()
            ->with(['parent:id,name,slug', 'creator:id,name'])
            ->withCount(['catalogPrompts as prompt_count', 'children as children_count']);

        $trashed = $filters['trashed'] ?? 'except';

        if ($trashed === 'with') {
            $query->withTrashed();
        } elseif ($trashed === 'only') {
            $query->onlyTrashed();
        }

        if (($search = trim((string) ($filters['search'] ?? ''))) !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $query->where(function ($builder) use ($like) {
                $builder->where('name', 'like', $like)
                    ->orWhere('slug', 'like', $like)
                    ->orWhere('description', 'like', $like);
            });
        }

        if (($filters['status'] ?? null) === 'active') {
            $query->where('is_active', true);
        } elseif (($filters['status'] ?? null) === 'inactive') {
            $query->where('is_active', false);
        }

        if (($filters['featured'] ?? null) === 'featured') {
            $query->where('is_featured', true);
        } elseif (($filters['featured'] ?? null) === 'not_featured') {
            $query->where('is_featured', false);
        }

        $parent = $filters['parent'] ?? null;

        if ($parent === 'root') {
            $query->whereNull('parent_id');
        } elseif ($parent !== null && $parent !== '') {
            $query->where('parent_id', (int) $parent);
        }

        $sort = $filters['sort'] ?? 'sort_order';
        $direction = strtolower((string) ($filters['direction'] ?? 'asc')) === 'desc' ? 'desc' : 'asc';
        $query->orderBy($sort, $direction);
        if ($sort !== 'id') {
            $query->orderBy('id', $direction);
        }

        $categories = $query
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();

        return AdminCategoryResource::collection($categories)->additional([
            'success' => true,
            'stats' => $this->stats(),
        ]);
    }

    public function tree(): JsonResponse
    {
        $this->authorize('viewAny', Category::class);

        $categories = Category::query()
            ->with('parent:id,name,slug')
            ->withCount(['catalogPrompts as prompt_count', 'children as children_count'])
            ->ordered()
            ->get();

        return response()->json([
            'success' => true,
            'data' => Category::toTree($categories, false),
        ]);
    }

    public function show(Category $category): JsonResponse
    {
        $this->authorize('view', $category);

        $category->load(['parent:id,name,slug', 'creator:id,name', 'children' => fn ($q) => $q->ordered()])
            ->loadCount(['catalogPrompts as prompt_count', 'children as children_count']);

        return response()->json([
            'success' => true,
            'data' => new AdminCategoryResource($category),
        ]);
    }

    public function store(StoreCategoryRequest $request): JsonResponse
    {
        $this->authorize('create', Category::class);

        $data = $request->validated();
        $user = $request->user();

        try {
            $category = DB::transaction(function () use ($data, $user) {
                $parentId = ! empty($data['parent_id']) ? (int) $data['parent_id'] : null;

                return Category::create([
                    'parent_id' => $parentId,
                    'name' => $data['name'],
                    'slug' => $data['slug'],
                    'description' => $data['description'] ?? null,
                    'icon' => $data['icon'] ?? null,
                    'sort_order' => $data['sort_order'] ?? $this->nextSortOrder($parentId),
                    'is_active' => (bool) ($data['is_active'] ?? true),
                    'is_featured' => (bool) ($data['is_featured'] ?? false),
                    'created_by' => $user?->id,
                    'updated_by' => $user?->id,
                ]);
            });
        } catch (QueryException $exception) {
            throw $this->duplicateViolation($exception);
        }

        $this->activityLogger->log(
            'categories',
            'Created category',
            $category,
            [
                'name' => $category->name,
                'slug' => $category->slug,
                'parent_id' => $category->parent_id,
                'is_active' => $category->is_active,
                'is_featured' => $category->is_featured,
            ],
            $user,
            'created',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Category created successfully.',
            'data' => new AdminCategoryResource(
                $category->load(['parent:id,name,slug'])->loadCount(['catalogPrompts as prompt_count', 'children as children_count'])
            ),
        ], 201);
    }

    public function update(UpdateCategoryRequest $request, Category $category): JsonResponse
    {
        $this->authorize('update', $category);

        $data = $request->validated();
        if (isset($data['slug']) && $data['slug'] !== $category->slug) {
            throw ValidationException::withMessages(['slug' => 'Existing public URLs cannot be changed.']);
        }

        $user = $request->user();
        $changes = [];

        $parentIdProvided = $request->has('parent_id');
        $newParentId = $parentIdProvided
            ? (! empty($data['parent_id']) ? (int) $data['parent_id'] : null)
            : $category->parent_id;

        $parentChanged = $parentIdProvided && $newParentId !== $category->parent_id;

        $attributes = ['updated_by' => $user?->id];

        foreach (['name', 'slug', 'description', 'icon'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] !== $category->{$field}) {
                $attributes[$field] = $data[$field];
                $changes[$field] = ['from' => $category->{$field}, 'to' => $data[$field]];
            }
        }

        if ($parentChanged) {
            $attributes['parent_id'] = $newParentId;
            $changes['parent_id'] = ['from' => $category->parent_id, 'to' => $newParentId];

            if (! array_key_exists('sort_order', $data)) {
                // A moved category is appended to its new group.
                $attributes['sort_order'] = $this->nextSortOrder($newParentId, $category->getKey());
            }
        }

        if (array_key_exists('sort_order', $data) && (int) $data['sort_order'] !== $category->sort_order) {
            $attributes['sort_order'] = (int) $data['sort_order'];
            $changes['sort_order'] = ['from' => $category->sort_order, 'to' => (int) $data['sort_order']];
        }

        foreach (['is_active', 'is_featured'] as $field) {
            if (array_key_exists($field, $data) && (bool) $data[$field] !== $category->{$field}) {
                $attributes[$field] = (bool) $data[$field];
                $changes[$field] = ['from' => $category->{$field}, 'to' => (bool) $data[$field]];
            }
        }

        if ($changes !== []) {
            try {
                DB::transaction(fn () => $category->update($attributes));
            } catch (QueryException $exception) {
                throw $this->duplicateViolation($exception);
            }

            $this->activityLogger->log(
                'categories',
                'Updated category',
                $category,
                ['changes' => $changes],
                $user,
                'updated',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => 'Category updated successfully.',
            'data' => new AdminCategoryResource(
                $category->fresh()->load(['parent:id,name,slug', 'creator:id,name'])
                    ->loadCount(['catalogPrompts as prompt_count', 'children as children_count'])
            ),
        ]);
    }

    public function destroy(Request $request, Category $category): JsonResponse
    {
        $this->authorize('delete', $category);

        $children = $category->children()->count();

        if ($children > 0) {
            throw ValidationException::withMessages([
                'category' => 'Delete or move the '.$children.' subcategory(ies) first. Deleting this category would leave them orphaned.',
            ]);
        }

        $promptCount = $category->prompts()->withTrashed()->count() + (config('catalog.use_managed_prompts') ? 0 : $category->promptRefs()->count());

        if ($promptCount > 0) {
            throw ValidationException::withMessages([
                'category' => 'This category is still used by '.$promptCount.' prompt(s). Reassign those prompts before deleting it.',
            ]);
        }

        $category->delete();

        $this->activityLogger->log(
            'categories',
            'Deleted category',
            $category,
            ['name' => $category->name, 'slug' => $category->slug],
            $request->user(),
            'deleted',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Category deleted. You can restore it from the deleted filter.',
        ]);
    }

    public function restore(Request $request, Category $category): JsonResponse
    {
        $this->authorize('restore', $category);

        if (! $category->trashed()) {
            return response()->json([
                'success' => true,
                'message' => 'Category is already active.',
                'data' => new AdminCategoryResource($category),
            ]);
        }

        if ($category->parent_id !== null) {
            $parent = Category::withTrashed()->find($category->parent_id);

            if (! $parent instanceof Category || $parent->trashed()) {
                throw ValidationException::withMessages([
                    'category' => 'Restore the parent category before restoring this subcategory.',
                ]);
            }
        }

        try {
            $category->restore();
        } catch (QueryException $exception) {
            throw $this->duplicateViolation($exception);
        }

        $this->activityLogger->log(
            'categories',
            'Restored category',
            $category,
            ['name' => $category->name, 'slug' => $category->slug],
            $request->user(),
            'restored',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Category restored successfully.',
            'data' => new AdminCategoryResource($category->load('parent:id,name,slug')),
        ]);
    }

    public function status(UpdateCategoryStatusRequest $request, Category $category): JsonResponse
    {
        $this->authorize('changeStatus', $category);

        $isActive = (bool) $request->validated('is_active');
        $wasActive = (bool) $category->is_active;

        if ($wasActive !== $isActive) {
            $category->is_active = $isActive;
            $category->updated_by = $request->user()?->id;
            $category->save();

            $this->activityLogger->log(
                'categories',
                $isActive ? 'Activated category' : 'Deactivated category',
                $category,
                ['is_active' => ['from' => $wasActive, 'to' => $isActive]],
                $request->user(),
                'status_changed',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => $isActive
                ? ($wasActive ? 'Category is already active.' : 'Category activated. Its subcategories are now visible too.')
                : ($wasActive ? 'Category deactivated. Its subcategories are now hidden from the public website.' : 'Category is already inactive.'),
            'data' => new AdminCategoryResource($category),
        ]);
    }

    public function featured(UpdateCategoryFeaturedRequest $request, Category $category): JsonResponse
    {
        $this->authorize('changeFeatured', $category);

        $isFeatured = (bool) $request->validated('is_featured');
        $wasFeatured = (bool) $category->is_featured;

        if ($wasFeatured !== $isFeatured) {
            $category->is_featured = $isFeatured;
            $category->updated_by = $request->user()?->id;
            $category->save();

            $this->activityLogger->log(
                'categories',
                $isFeatured ? 'Marked category as featured' : 'Removed featured status from category',
                $category,
                ['is_featured' => ['from' => $wasFeatured, 'to' => $isFeatured]],
                $request->user(),
                'featured_changed',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => $isFeatured
                ? ($wasFeatured ? 'Category is already featured.' : 'Category marked as featured.')
                : ($wasFeatured ? 'Featured status removed.' : 'Category is already not featured.'),
            'data' => new AdminCategoryResource($category),
        ]);
    }

    public function reorder(ReorderCategoriesRequest $request): JsonResponse
    {
        $this->authorize('reorder', Category::class);

        $items = $request->validated('items');
        $user = $request->user();
        $applied = 0;

        DB::transaction(function () use ($items, $user, &$applied) {
            foreach ($items as $item) {
                $updated = Category::query()
                    ->whereKey((int) $item['id'])
                    ->update([
                        'sort_order' => (int) $item['sort_order'],
                        'updated_by' => $user?->id,
                        'updated_at' => now(),
                    ]);

                $applied += $updated;
            }
        });

        $this->activityLogger->log(
            'categories',
            'Reordered categories',
            null,
            ['order' => array_map(fn ($item) => (int) $item['id'], $items)],
            $user,
            'reordered',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Category order saved.',
            'data' => ['updated' => $applied],
        ]);
    }

    public function bulkAction(BulkCategoryActionRequest $request): JsonResponse
    {
        $action = $request->validated('action');
        $ids = array_map('intval', $request->validated('ids'));
        $user = $request->user();

        $ability = in_array($action, ['feature', 'unfeature'], true) ? 'changeFeatured' : 'changeStatus';
        $field = in_array($action, ['feature', 'unfeature'], true) ? 'is_featured' : 'is_active';
        $value = in_array($action, ['activate', 'feature'], true);

        $updated = 0;

        DB::transaction(function () use ($ids, $user, $ability, $field, $value, &$updated) {
            foreach ($ids as $id) {
                $category = Category::query()->find($id);

                if (! $category instanceof Category) {
                    continue;
                }

                // The policy needs a model instance, so the exact ability is
                // checked per row (the route middleware already guarantees
                // at least one of the two permissions).
                $this->authorize($ability, $category);

                if ((bool) $category->{$field} === $value) {
                    continue;
                }

                $category->{$field} = $value;
                $category->updated_by = $user?->id;
                $category->save();
                $updated++;
            }
        });

        $this->activityLogger->log(
            'categories',
            'Bulk category action: '.$action,
            null,
            ['action' => $action, 'ids' => $ids, 'updated' => $updated],
            $user,
            'bulk_action',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Updated '.$updated.' categor'.($updated === 1 ? 'y' : 'ies').'.',
            'data' => ['action' => $action, 'updated' => $updated],
        ]);
    }

    public function uploadImage(UploadCategoryImageRequest $request, Category $category): JsonResponse
    {
        $this->authorize('update', $category);

        $file = $request->file('image');

        try {
            $this->images->store($category, $file);
        } catch (\Throwable $exception) {
            report($exception);

            throw ValidationException::withMessages([
                'image' => 'The image could not be uploaded. Please try again.',
            ]);
        }

        $this->activityLogger->log(
            'categories',
            'Changed category image',
            $category,
            ['name' => $category->name],
            $request->user(),
            'image_changed',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Cover image updated.',
            'data' => new AdminCategoryResource($category->load('parent:id,name,slug')),
        ]);
    }

    public function removeImage(Request $request, Category $category): JsonResponse
    {
        $this->authorize('update', $category);

        if (! $category->image_path) {
            return response()->json([
                'success' => true,
                'message' => 'This category has no cover image.',
                'data' => new AdminCategoryResource($category),
            ]);
        }

        $this->images->remove($category);

        $this->activityLogger->log(
            'categories',
            'Removed category image',
            $category,
            ['name' => $category->name],
            $request->user(),
            'image_changed',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Cover image removed.',
            'data' => new AdminCategoryResource($category),
        ]);
    }

    private function nextSortOrder(?int $parentId, ?int $ignoreId = null): int
    {
        $max = Category::query()
            ->when(
                $parentId === null,
                fn ($query) => $query->whereNull('parent_id'),
                fn ($query) => $query->where('parent_id', $parentId)
            )
            ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
            ->max('sort_order');

        return ((int) $max) + 1;
    }

    /**
     * @return array{total: int, active: int, featured: int, subcategories: int}
     */
    private function stats(): array
    {
        $base = Category::query();

        return [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->active()->count(),
            'featured' => (clone $base)->featured()->count(),
            'subcategories' => (clone $base)->whereNotNull('parent_id')->count(),
        ];
    }

    private function duplicateViolation(QueryException $exception): ValidationException
    {
        $sql = (string) $exception->getMessage();

        if (str_contains(strtolower($sql), 'slug')) {
            return ValidationException::withMessages([
                'slug' => 'This slug is already taken.',
            ]);
        }

        if (str_contains(strtolower($sql), 'name')) {
            return ValidationException::withMessages([
                'name' => 'A category with this name already exists in the same location.',
            ]);
        }

        return ValidationException::withMessages([
            'category' => 'The category could not be saved because of a duplicate value.',
        ]);
    }
}
