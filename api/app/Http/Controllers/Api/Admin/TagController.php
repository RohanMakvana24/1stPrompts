<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BulkCreateTagsRequest;
use App\Http\Requests\Admin\BulkTagActionRequest;
use App\Http\Requests\Admin\ListTagsRequest;
use App\Http\Requests\Admin\ReorderTagsRequest;
use App\Http\Requests\Admin\StoreTagRequest;
use App\Http\Requests\Admin\UpdateTagRequest;
use App\Http\Requests\Admin\UpdateTagStatusRequest;
use App\Http\Resources\AdminTagResource;
use App\Models\Tag;
use App\Services\ActivityLogger;
use App\Services\TaxonomyCache;
use App\Support\TaxonomySlug;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TagController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly TaxonomyCache $cache,
    ) {}

    public function index(ListTagsRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Tag::class);

        $filters = $request->validated();
        $query = Tag::query()
            ->with('creator:id,name')
            ->withCount('catalogPrompts as usage_count');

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

        if (($filters['usage'] ?? null) === 'used') {
            $query->whereHas('catalogPrompts');
        } elseif (($filters['usage'] ?? null) === 'unused') {
            $query->whereDoesntHave('catalogPrompts');
        }

        $sort = $filters['sort'] ?? 'sort_order';
        $direction = strtolower((string) ($filters['direction'] ?? 'asc')) === 'desc' ? 'desc' : 'asc';
        $query->orderBy($sort, $direction);
        if ($sort !== 'id') {
            $query->orderBy('id', $direction);
        }

        $tags = $query
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();

        return AdminTagResource::collection($tags)->additional([
            'success' => true,
            'stats' => $this->stats(),
        ]);
    }

    public function show(Tag $tag): JsonResponse
    {
        $this->authorize('view', $tag);

        $tag->load('creator:id,name')->loadCount('catalogPrompts as usage_count');

        return response()->json([
            'success' => true,
            'data' => new AdminTagResource($tag),
        ]);
    }

    public function store(StoreTagRequest $request): JsonResponse
    {
        $this->authorize('create', Tag::class);

        $data = $request->validated();
        $user = $request->user();

        try {
            $tag = DB::transaction(fn () => Tag::create([
                'name' => $data['name'],
                'slug' => $data['slug'],
                'description' => $data['description'] ?? null,
                'sort_order' => $data['sort_order'] ?? $this->nextSortOrder(),
                'is_active' => (bool) ($data['is_active'] ?? true),
                'created_by' => $user?->id,
                'updated_by' => $user?->id,
            ]));
        } catch (QueryException $exception) {
            throw $this->duplicateViolation($exception);
        }

        $this->activityLogger->log(
            'tags',
            'Created tag',
            $tag,
            ['name' => $tag->name, 'slug' => $tag->slug, 'is_active' => $tag->is_active],
            $user,
            'created',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Tag created successfully.',
            'data' => new AdminTagResource($tag->loadCount('catalogPrompts as usage_count')),
        ], 201);
    }

    public function update(UpdateTagRequest $request, Tag $tag): JsonResponse
    {
        $this->authorize('update', $tag);

        $data = $request->validated();
        if (isset($data['slug']) && $data['slug'] !== $tag->slug && $tag->catalogPrompts()->exists()) {
            throw ValidationException::withMessages(['slug' => 'Existing public URLs cannot be changed.']);
        }

        $user = $request->user();
        $changes = [];

        foreach (['name', 'slug', 'description'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] !== $tag->{$field}) {
                $changes[$field] = ['from' => $tag->{$field}, 'to' => $data[$field]];
            }
        }

        if (array_key_exists('sort_order', $data) && (int) $data['sort_order'] !== $tag->sort_order) {
            $changes['sort_order'] = ['from' => $tag->sort_order, 'to' => (int) $data['sort_order']];
        }

        if (array_key_exists('is_active', $data) && (bool) $data['is_active'] !== $tag->is_active) {
            $changes['is_active'] = ['from' => $tag->is_active, 'to' => (bool) $data['is_active']];
        }

        if ($changes !== []) {
            $attributes = array_intersect_key($data, array_flip(['name', 'slug', 'description', 'sort_order', 'is_active']));
            $attributes['updated_by'] = $user?->id;

            try {
                DB::transaction(fn () => $tag->update($attributes));
            } catch (QueryException $exception) {
                throw $this->duplicateViolation($exception);
            }

            $this->activityLogger->log(
                'tags',
                'Updated tag',
                $tag,
                ['changes' => $changes],
                $user,
                'updated',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => 'Tag updated successfully.',
            'data' => new AdminTagResource($tag->fresh()->load('creator:id,name')->loadCount('catalogPrompts as usage_count')),
        ]);
    }

    public function destroy(Request $request, Tag $tag): JsonResponse
    {
        $this->authorize('delete', $tag);

        $usage = $tag->prompts()->withTrashed()->count() + (config('catalog.use_managed_prompts') ? 0 : $tag->promptRefs()->count());

        if ($usage > 0) {
            throw ValidationException::withMessages([
                'tag' => 'This tag is still used by '.$usage.' prompt(s). Remove it from those prompts before deleting it.',
            ]);
        }

        $tag->delete();

        $this->activityLogger->log(
            'tags',
            'Deleted tag',
            $tag,
            ['name' => $tag->name, 'slug' => $tag->slug],
            $request->user(),
            'deleted',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Tag deleted. You can restore it from the deleted filter.',
        ]);
    }

    public function restore(Request $request, Tag $tag): JsonResponse
    {
        $this->authorize('restore', $tag);

        if (! $tag->trashed()) {
            return response()->json([
                'success' => true,
                'message' => 'Tag is already active.',
                'data' => new AdminTagResource($tag),
            ]);
        }

        try {
            $tag->restore();
        } catch (QueryException $exception) {
            throw $this->duplicateViolation($exception);
        }

        $this->activityLogger->log(
            'tags',
            'Restored tag',
            $tag,
            ['name' => $tag->name, 'slug' => $tag->slug],
            $request->user(),
            'restored',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Tag restored successfully.',
            'data' => new AdminTagResource($tag),
        ]);
    }

    public function status(UpdateTagStatusRequest $request, Tag $tag): JsonResponse
    {
        $this->authorize('changeStatus', $tag);

        $isActive = (bool) $request->validated('is_active');
        $wasActive = (bool) $tag->is_active;

        if ($wasActive !== $isActive) {
            $tag->is_active = $isActive;
            $tag->updated_by = $request->user()?->id;
            $tag->save();

            $this->activityLogger->log(
                'tags',
                $isActive ? 'Activated tag' : 'Deactivated tag',
                $tag,
                ['is_active' => ['from' => $wasActive, 'to' => $isActive]],
                $request->user(),
                'status_changed',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => $isActive
                ? ($wasActive ? 'Tag is already active.' : 'Tag activated.')
                : ($wasActive ? 'Tag deactivated. It will no longer appear on the public website.' : 'Tag is already inactive.'),
            'data' => new AdminTagResource($tag),
        ]);
    }

    public function reorder(ReorderTagsRequest $request): JsonResponse
    {
        $this->authorize('reorder', Tag::class);

        $items = $request->validated('items');
        $user = $request->user();
        $applied = 0;

        DB::transaction(function () use ($items, $user, &$applied) {
            foreach ($items as $item) {
                $applied += Tag::query()
                    ->whereKey((int) $item['id'])
                    ->update([
                        'sort_order' => (int) $item['sort_order'],
                        'updated_by' => $user?->id,
                        'updated_at' => now(),
                    ]);
            }
        });

        $this->activityLogger->log(
            'tags',
            'Reordered tags',
            null,
            ['order' => array_map(fn ($item) => (int) $item['id'], $items)],
            $user,
            'reordered',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Tag order saved.',
            'data' => ['updated' => $applied],
        ]);
    }

    public function bulkAction(BulkTagActionRequest $request): JsonResponse
    {
        $action = $request->validated('action');
        $ids = array_map('intval', $request->validated('ids'));
        $user = $request->user();

        $isActive = $action === 'activate';
        $updated = 0;

        DB::transaction(function () use ($ids, $user, $isActive, &$updated) {
            foreach ($ids as $id) {
                $tag = Tag::query()->find($id);

                if (! $tag instanceof Tag) {
                    continue;
                }

                $this->authorize('changeStatus', $tag);

                if ((bool) $tag->is_active === $isActive) {
                    continue;
                }

                $tag->is_active = $isActive;
                $tag->updated_by = $user?->id;
                $tag->save();
                $updated++;
            }
        });

        $this->activityLogger->log(
            'tags',
            'Bulk tag action: '.$action,
            null,
            ['action' => $action, 'ids' => $ids, 'updated' => $updated],
            $user,
            'bulk_action',
        );

        $this->cache->flush();

        return response()->json([
            'success' => true,
            'message' => 'Updated '.$updated.' tag'.($updated === 1 ? '' : 's').'.',
            'data' => ['action' => $action, 'updated' => $updated],
        ]);
    }

    public function bulkCreate(BulkCreateTagsRequest $request): JsonResponse
    {
        $this->authorize('create', Tag::class);

        $names = $request->validated('names');
        $user = $request->user();
        $created = [];
        $skipped = [];

        DB::transaction(function () use ($names, $user, &$created, &$skipped) {
            $sortOrder = $this->nextSortOrder();

            foreach ($names as $name) {
                $key = mb_strtolower($name, 'UTF-8');
                $existing = Tag::withTrashed()
                    ->whereRaw('lower(name) = ?', [$key])
                    ->first();

                if ($existing instanceof Tag) {
                    $skipped[] = [
                        'name' => $name,
                        'reason' => $existing->trashed()
                            ? 'A deleted tag with this name exists. Restore it instead.'
                            : 'Tag already exists.',
                    ];

                    continue;
                }

                $slug = TaxonomySlug::make($name) ?? 'tag-'.Str::lower(Str::random(8));

                if (Tag::withTrashed()->where('slug', $slug)->exists()) {
                    $skipped[] = ['name' => $name, 'reason' => 'Slug already exists.'];

                    continue;
                }
                $tag = Tag::create([
                    'name' => $name,
                    'slug' => $slug,
                    'sort_order' => $sortOrder++,
                    'is_active' => true,
                    'created_by' => $user?->id,
                    'updated_by' => $user?->id,
                ]);

                $created[] = (int) $tag->id;
            }
        });

        if ($created !== []) {
            $this->activityLogger->log(
                'tags',
                'Bulk created tags',
                null,
                ['created' => count($created), 'skipped' => count($skipped)],
                $user,
                'created',
            );

            $this->cache->flush();
        }

        return response()->json([
            'success' => true,
            'message' => 'Added '.count($created).' new tag'.(count($created) === 1 ? '' : 's')
                .(count($skipped) > 0 ? ', skipped '.count($skipped).' duplicate(s).' : '.'),
            'data' => [
                'created' => $created,
                'skipped' => $skipped,
            ],
        ], $created === [] ? 200 : 201);
    }

    private function nextSortOrder(): int
    {
        return ((int) Tag::query()->max('sort_order')) + 1;
    }

    /**
     * @return array{total: int, active: int, used: int}
     */
    private function stats(): array
    {
        $base = Tag::query();

        return [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->active()->count(),
            'used' => (clone $base)->whereHas('catalogPrompts')->count(),
        ];
    }

    private function duplicateViolation(QueryException $exception): ValidationException
    {
        $message = strtolower((string) $exception->getMessage());

        if (str_contains($message, 'slug')) {
            return ValidationException::withMessages([
                'slug' => 'This slug is already taken.',
            ]);
        }

        if (str_contains($message, 'name')) {
            return ValidationException::withMessages([
                'name' => 'This tag already exists.',
            ]);
        }

        return ValidationException::withMessages([
            'tag' => 'The tag could not be saved because of a duplicate value.',
        ]);
    }
}
