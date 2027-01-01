<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Services\TaxonomyCache;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Public, cacheable taxonomy endpoints for the website. Only categories
 * whose entire ancestor chain is active and not soft deleted are exposed.
 */
class CategoryController extends Controller
{
    public function __construct(private readonly TaxonomyCache $cache) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $search = trim((string) $request->query('search', ''));

        $load = function () use ($search) {
            $query = Category::query()
                ->active()
                ->ordered()
                ->with('parent:id,name,slug')
                ->withCount('publicCatalogPrompts as prompt_count')
                ->with(['publicCatalogPrompts:id,slug,category_id', 'publicCatalogPrompts.tags' => fn ($tags) => $tags->active()->select('tags.id', 'tags.slug')]);

            if ($search !== '') {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(function ($builder) use ($like) {
                    $builder->where('name', 'like', $like)->orWhere('slug', 'like', $like);
                });
            }

            $categories = $query->get();

            return Category::filterVisible($categories);
        };

        // Search results are intentionally uncached so admin edits show up
        // immediately while full listings stay cheap to serve.
        $categories = $search === ''
            ? $this->cache->remember('catalog.categories.index', $load)
            : $load();

        return CategoryResource::collection($categories);
    }

    public function tree(): JsonResponse
    {
        $categories = $this->cache->remember('catalog.categories.tree', function () {
            $loaded = Category::query()
                ->active()
                ->ordered()
                ->with('parent:id,name,slug')
                ->withCount('publicCatalogPrompts as prompt_count')
                ->get();

            return Category::toTree(Category::filterVisible($loaded));
        });

        return response()->json([
            'success' => true,
            'data' => $categories,
        ]);
    }

    public function featured(): JsonResponse
    {
        $categories = $this->cache->remember('catalog.categories.featured', function () {
            $loaded = Category::query()
                ->active()
                ->featured()
                ->ordered()
                ->with('parent:id,name,slug')
                ->withCount('publicCatalogPrompts as prompt_count')
                ->get();

            return Category::filterVisible($loaded);
        });

        return response()->json([
            'success' => true,
            'data' => CategoryResource::collection($categories),
        ]);
    }

    public function show(string $slug): JsonResponse
    {
        $category = Category::query()
            ->active()
            ->where('slug', $slug)
            ->with('parent:id,name,slug')
            ->withCount('publicCatalogPrompts as prompt_count')
            ->first();

        if (! $category instanceof Category) {
            return response()->json([
                'success' => false,
                'message' => 'Category not found.',
            ], 404);
        }

        // A category stays hidden while any of its ancestors are inactive
        // or soft deleted.
        if (Category::filterVisible(new Collection([$category]))->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Category not found.',
            ], 404);
        }

        $children = Category::query()
            ->active()
            ->where('parent_id', $category->id)
            ->ordered()
            ->withCount('publicCatalogPrompts as prompt_count')
            ->get();

        return response()->json([
            'success' => true,
            'data' => array_merge(
                (new CategoryResource($category))->toArray(request()),
                ['children' => CategoryResource::collection($children)->toArray(request())],
            ),
        ]);
    }
}
