<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Http\Controllers\Controller;
use App\Http\Resources\TagResource;
use App\Models\Tag;
use App\Services\TaxonomyCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TagController extends Controller
{
    public function __construct(private readonly TaxonomyCache $cache) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $search = trim((string) $request->query('search', ''));

        $load = function () use ($search) {
            $query = Tag::query()
                ->active()
                ->ordered()
                ->withCount('publicCatalogPrompts as usage_count');

            if ($search !== '') {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(function ($builder) use ($like) {
                    $builder->where('name', 'like', $like)->orWhere('slug', 'like', $like);
                });
            }

            return $query->get();
        };

        $tags = $search === ''
            ? $this->cache->remember('catalog.tags.index', $load)
            : $load();

        return TagResource::collection($tags);
    }

    public function show(string $slug): JsonResponse
    {
        $tag = Tag::query()
            ->active()
            ->where('slug', $slug)
            ->withCount('publicCatalogPrompts as usage_count')
            ->first();

        if (! $tag instanceof Tag) {
            return response()->json([
                'success' => false,
                'message' => 'Tag not found.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => new TagResource($tag),
        ]);
    }
}
