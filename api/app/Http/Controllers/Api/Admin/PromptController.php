<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BulkPromptActionRequest;
use App\Http\Requests\Admin\ListPromptsRequest;
use App\Http\Requests\Admin\PublishPromptRequest;
use App\Http\Requests\Admin\ReorderPromptsRequest;
use App\Http\Requests\Admin\RestorePromptVersionRequest;
use App\Http\Requests\Admin\StorePromptRequest;
use App\Http\Requests\Admin\UpdatePromptAccessRequest;
use App\Http\Requests\Admin\UpdatePromptFeaturedRequest;
use App\Http\Requests\Admin\UpdatePromptRequest;
use App\Http\Requests\Admin\UpdatePromptTrendingRequest;
use App\Http\Resources\AdminPromptListResource;
use App\Http\Resources\AdminPromptResource;
use App\Http\Resources\PromptStatsResource;
use App\Http\Resources\PromptVersionResource;
use App\Models\Prompt;
use App\Models\PromptVersion;
use App\Models\User;
use App\Services\PromptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class PromptController extends Controller
{
    public function __construct(
        private readonly PromptService $prompts,
    ) {}

    public function index(ListPromptsRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Prompt::class);

        $filters = $request->validated();
        $likeOperator = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';

        $query = Prompt::query()
            ->with([
                'category:id,name,slug,parent_id,is_active',
                'tags:id,name,slug',
                'draftPrimaryImage',
                'publishedPrimaryImage',
                'creator:id,name',
            ]);

        $trashed = $filters['trashed'] ?? 'except';
        if ($trashed === 'with') {
            $query->withTrashed();
        } elseif ($trashed === 'only') {
            $query->onlyTrashed();
        }

        if (($search = trim((string) ($filters['search'] ?? ''))) !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $query->where(function ($builder) use ($like, $likeOperator): void {
                $builder->where('title', $likeOperator, $like)
                    ->orWhere('slug', $likeOperator, $like)
                    ->orWhere('short_description', $likeOperator, $like)
                    ->orWhereHas('category', fn ($cat) => $cat->where('name', $likeOperator, $like))
                    ->orWhereHas('tags', fn ($tag) => $tag->where('name', $likeOperator, $like));
            });
        }

        if (! empty($filters['subcategory_id'])) {
            $query->where('category_id', (int) $filters['subcategory_id']);
        } elseif (! empty($filters['category_id'])) {
            $categoryId = (int) $filters['category_id'];
            $query->where(function ($builder) use ($categoryId): void {
                $builder->where('category_id', $categoryId)
                    ->orWhereHas('category', fn ($cat) => $cat->where('parent_id', $categoryId));
            });
        }

        if (! empty($filters['tag_ids']) && is_array($filters['tag_ids'])) {
            $tagIds = array_map('intval', $filters['tag_ids']);
            $query->whereHas('tags', fn ($tag) => $tag->whereIn('tags.id', $tagIds));
        }

        if (! empty($filters['status'])) {
            $query->where('status', (string) $filters['status']);
        }

        if (! empty($filters['access_type'])) {
            $query->where('access_type', (string) $filters['access_type']);
        }

        if (! empty($filters['prompt_type'])) {
            $query->where('prompt_type', (string) $filters['prompt_type']);
        }

        if (array_key_exists('is_featured', $filters) && $filters['is_featured'] !== null) {
            $query->where('is_featured', (bool) $filters['is_featured']);
        }

        if (array_key_exists('is_trending', $filters) && $filters['is_trending'] !== null) {
            $query->where('is_trending', (bool) $filters['is_trending']);
        }

        if (! empty($filters['ai_model'])) {
            $query->where('ai_model', (string) $filters['ai_model']);
        }

        if (! empty($filters['aspect_ratio'])) {
            $query->where('aspect_ratio', (string) $filters['aspect_ratio']);
        }

        if (! empty($filters['language'])) {
            $query->where('language', (string) $filters['language']);
        }

        if (! empty($filters['created_by'])) {
            $query->where('created_by', (int) $filters['created_by']);
        }

        if (! empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', (string) $filters['date_from']);
        }

        if (! empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', (string) $filters['date_to']);
        }

        $sort = $filters['sort'] ?? 'newest';
        match ($sort) {
            'oldest' => $query->orderBy('created_at', 'asc')->orderBy('id', 'asc'),
            'title_asc' => $query->orderBy('title', 'asc')->orderBy('id', 'asc'),
            'title_desc' => $query->orderBy('title', 'desc')->orderBy('id', 'desc'),
            'most_viewed' => $query->orderBy('view_count', 'desc')->orderBy('id', 'desc'),
            'most_copied' => $query->orderBy('copy_count', 'desc')->orderBy('id', 'desc'),
            'most_favorited' => $query->orderBy('favorite_count', 'desc')->orderBy('id', 'desc'),
            'sort_order' => $query->orderBy('sort_order', 'asc')->orderBy('id', 'asc'),
            'recently_updated' => $query->orderBy('updated_at', 'desc')->orderBy('id', 'desc'),
            default => $query->orderBy('created_at', 'desc')->orderBy('id', 'desc'),
        };

        $perPage = min(100, max(1, (int) ($filters['per_page'] ?? 20)));
        $prompts = $query->paginate($perPage)->withQueryString();

        // Historical versions have their own primary images.
        $prompts->getCollection()->each(function (Prompt $prompt): void {
            $prompt->setRelation('primaryImage', $prompt->draftPrimaryImage ?? $prompt->publishedPrimaryImage);
        });

        return AdminPromptListResource::collection($prompts)->additional([
            'success' => true,
        ]);
    }

    public function stats(): JsonResponse
    {
        $this->authorize('viewAny', Prompt::class);

        return response()->json([
            'success' => true,
            'data' => new PromptStatsResource($this->prompts->stats()),
        ]);
    }

    public function store(StorePromptRequest $request): JsonResponse
    {
        $this->authorize('create', Prompt::class);

        $prompt = $this->prompts->create($request->validated(), $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt created successfully.',
            'data' => $this->detailResource($prompt, $request->user()),
        ], 201);
    }

    public function show(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('view', $prompt);

        return response()->json([
            'success' => true,
            'data' => $this->detailResource($prompt, $request->user()),
        ]);
    }

    public function update(UpdatePromptRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('update', $prompt);

        $data = $request->validated();
        $data['edit_token'] ??= trim((string) $request->header('If-Match'), ' "');

        $updated = $this->prompts->update($prompt, $data, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt updated successfully.',
            'data' => $this->detailResource($updated, $request->user()),
        ]);
    }

    public function destroy(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('delete', $prompt);

        $this->prompts->delete($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt moved to trash. You can restore it as a draft.',
        ]);
    }

    public function restore(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('restore', $prompt);

        $restored = $this->prompts->restore($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt restored as draft.',
            'data' => $this->detailResource($restored, $request->user()),
        ]);
    }

    public function duplicate(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('duplicate', $prompt);

        $copy = $this->prompts->duplicate($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt duplicated as a new draft.',
            'data' => $this->detailResource($copy, $request->user()),
        ], 201);
    }

    public function publish(PublishPromptRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('publish', $prompt);

        $published = $this->prompts->publish(
            $prompt,
            $request->validated('published_at'),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Prompt published successfully.',
            'data' => $this->detailResource($published, $request->user()),
        ]);
    }

    public function unpublish(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('publish', $prompt);

        $unpublished = $this->prompts->unpublish($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt unpublished and moved to draft.',
            'data' => $this->detailResource($unpublished, $request->user()),
        ]);
    }

    public function archive(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('archive', $prompt);

        $archived = $this->prompts->archive($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt archived.',
            'data' => $this->detailResource($archived, $request->user()),
        ]);
    }

    public function unarchive(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('archive', $prompt);

        $restored = $this->prompts->unarchive($prompt, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Archived prompt restored to draft.',
            'data' => $this->detailResource($restored, $request->user()),
        ]);
    }

    public function featured(UpdatePromptFeaturedRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageFeatured', $prompt);

        $updated = $this->prompts->setFeatured(
            $prompt,
            (bool) $request->validated('is_featured'),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => $updated->is_featured ? 'Prompt marked as featured.' : 'Featured status removed.',
            'data' => $this->detailResource($updated, $request->user()),
        ]);
    }

    public function trending(UpdatePromptTrendingRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageTrending', $prompt);

        $updated = $this->prompts->setTrending(
            $prompt,
            (bool) $request->validated('is_trending'),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => $updated->is_trending ? 'Prompt marked as trending.' : 'Trending status removed.',
            'data' => $this->detailResource($updated, $request->user()),
        ]);
    }

    public function access(UpdatePromptAccessRequest $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('manageAccess', $prompt);

        $updated = $this->prompts->setAccess(
            $prompt,
            (string) $request->validated('access_type'),
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Prompt access type updated.',
            'data' => $this->detailResource($updated, $request->user()),
        ]);
    }

    public function reorder(ReorderPromptsRequest $request): JsonResponse
    {
        $this->authorize('reorder', Prompt::class);

        $updated = $this->prompts->reorder($request->validated('items'), $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Prompt order saved.',
            'data' => ['updated' => $updated],
        ]);
    }

    public function bulkAction(BulkPromptActionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $updated = $this->prompts->bulkAction(
            (string) $data['action'],
            $data['ids'],
            $data,
            $request->user(),
        );

        return response()->json([
            'success' => true,
            'message' => 'Bulk action applied to '.$updated.' prompt'.($updated === 1 ? '' : 's').'.',
            'data' => [
                'action' => $data['action'],
                'updated' => $updated,
            ],
        ]);
    }

    public function versions(Request $request, Prompt $prompt): JsonResponse
    {
        $this->authorize('viewVersions', $prompt);

        $perPage = min(100, max(1, (int) $request->query('per_page', 20)));
        $paginator = $prompt->versions()
            ->with('creator:id,name')
            ->paginate($perPage)
            ->withQueryString();

        $user = $request->user();
        $items = $paginator->getCollection()->map(function (PromptVersion $version) use ($prompt, $user, $request) {
            $canSeeContent = $user instanceof User
                && Gate::forUser($user)->allows('viewVersions', [$prompt, $version]);

            return (new PromptVersionResource(
                $version,
                $canSeeContent,
                $prompt->published_version_id,
                $prompt->draft_version_id,
            ))->toArray($request);
        })->values()->all();

        return response()->json([
            'success' => true,
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function showVersion(Request $request, Prompt $prompt, PromptVersion $version): JsonResponse
    {
        if ((int) $version->prompt_id !== (int) $prompt->id) {
            abort(404, 'Version not found for this prompt.');
        }

        $this->authorize('viewVersions', [$prompt, $version]);

        $version->load('creator:id,name');

        return response()->json([
            'success' => true,
            'data' => new PromptVersionResource(
                $version,
                true,
                $prompt->published_version_id,
                $prompt->draft_version_id,
            ),
        ]);
    }

    public function restoreVersion(
        RestorePromptVersionRequest $request,
        Prompt $prompt,
        PromptVersion $version,
    ): JsonResponse {
        $this->authorize('restoreVersions', $prompt);

        $newDraft = $this->prompts->restoreVersion(
            $prompt,
            $version,
            $request->validated('change_notes'),
            $request->user(),
        );

        $newDraft->load('creator:id,name');

        return response()->json([
            'success' => true,
            'message' => 'Version restored as a new draft revision.',
            'data' => new PromptVersionResource(
                $newDraft,
                true,
                $prompt->published_version_id,
                $newDraft->id,
            ),
        ], 201);
    }

    private function detailResource(Prompt $prompt, ?User $user): AdminPromptResource
    {
        $prompt->load([
            'category:id,name,slug,parent_id,is_active',
            'tags:id,name,slug',
            'images',
            'primaryImage',
            'publishedVersion.creator:id,name',
            'draftVersion.creator:id,name',
            'creator:id,name',
            'updater:id,name',
        ]);

        $includePublished = false;
        $includeDraft = false;

        if ($user instanceof User) {
            if ($prompt->publishedVersion instanceof PromptVersion) {
                $includePublished = Gate::forUser($user)->allows('viewVersions', [$prompt, $prompt->publishedVersion]);
            }

            if ($prompt->draftVersion instanceof PromptVersion) {
                $includeDraft = Gate::forUser($user)->allows('viewVersions', [$prompt, $prompt->draftVersion]);
            }
        }

        return new AdminPromptResource($prompt, $includePublished, $includeDraft);
    }
}
