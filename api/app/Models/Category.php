<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Category extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Guard against runaway ancestor walks on damaged data.
     */
    private const MAX_TREE_DEPTH = 50;

    /**
     * Slugs that would collide with reserved public API routes.
     *
     * @var list<string>
     */
    public const RESERVED_SLUGS = ['all', 'tree', 'featured', 'new', 'create'];

    /**
     * @var list<string>
     */
    protected $fillable = [
        'parent_id',
        'name',
        'slug',
        'description',
        'image_path',
        'icon',
        'sort_order',
        'is_active',
        'is_featured',
        'created_by',
        'updated_by',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'is_active' => true,
        'is_featured' => false,
        'sort_order' => 0,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'parent_id' => 'integer',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
            'is_featured' => 'boolean',
        ];
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Category::class, 'parent_id')->ordered();
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function catalogPrompts(): HasMany
    {
        return config('catalog.use_managed_prompts') ? $this->prompts() : $this->promptRefs();
    }

    public function publicCatalogPrompts(): HasMany
    {
        $relation = $this->catalogPrompts();
        if (config('catalog.use_managed_prompts')) {
            $relation->where('prompts.status', 'published')->where('prompts.published_at', '<=', now());
        }

        return $relation;
    }

    public function promptRefs(): HasMany
    {
        return $this->hasMany(CatalogPromptRef::class, 'category_id');
    }

    public function prompts(): HasMany
    {
        return $this->hasMany(Prompt::class, 'category_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function scopeFeatured(Builder $query): Builder
    {
        return $query->where('is_featured', true);
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('id');
    }

    public function scopeRoots(Builder $query): Builder
    {
        return $query->whereNull('parent_id');
    }

    /**
     * True when this category is an ancestor of the given category.
     * Used to reject parent assignments that would create a cycle.
     */
    public function isAncestorOf(Category $other): bool
    {
        $current = $other;
        $depth = 0;

        while ($current->parent_id !== null && $depth < self::MAX_TREE_DEPTH) {
            if ((int) $current->parent_id === (int) $this->id) {
                return true;
            }

            $current = $current->parent;

            if (! $current instanceof Category) {
                break;
            }

            $depth++;
        }

        return false;
    }

    /**
     * True when this category may be moved under the given parent without
     * creating a cycle or orphaning the tree.
     */
    public function canBeChildOf(?Category $parent): bool
    {
        if ($parent === null) {
            return true;
        }

        if ((int) $parent->id === (int) $this->id) {
            return false;
        }

        if ($parent->trashed()) {
            return false;
        }

        return ! $this->isAncestorOf($parent);
    }

    /**
     * Ancestor ids from the immediate parent up to the root.
     *
     * @return list<int>
     */
    public function ancestorIds(): array
    {
        $ids = [];
        $current = $this->parent;
        $depth = 0;

        while ($current instanceof Category && $depth < self::MAX_TREE_DEPTH) {
            $ids[] = (int) $current->id;
            $current = $current->parent;
            $depth++;
        }

        return $ids;
    }

    /**
     * Keep only categories whose entire ancestor chain is active and not
     * soft deleted, so inactive parents never expose their children.
     *
     * @param  EloquentCollection<int, Category>  $categories
     * @return EloquentCollection<int, Category>
     */
    public static function filterVisible(EloquentCollection $categories): EloquentCollection
    {
        if ($categories->isEmpty()) {
            return $categories;
        }

        $byId = $categories->keyBy('id');

        // Resolve any ancestors that were not part of the fetched set in a
        // bounded set of queries, one per level (trashed parents are included so they can hide
        // their children instead of looking like orphans).
        $missingParentIds = $categories
            ->pluck('parent_id')
            ->filter()
            ->unique()
            ->reject(fn ($id) => $byId->has($id));

        for ($pass = 0; $pass < self::MAX_TREE_DEPTH && $missingParentIds->isNotEmpty(); $pass++) {
            // union() (not merge()) keeps the original integer keys intact;
            // merge() would reindex them and corrupt ancestor lookups.
            $parents = self::withTrashed()->whereIn('id', $missingParentIds)->get()->keyBy('id');
            $byId = $byId->union($parents);
            $missingParentIds = $parents->pluck('parent_id')->filter()->unique()->reject(fn ($id) => $byId->has($id));
        }

        return $categories->filter(function (Category $category) use ($byId) {
            $currentId = $category->parent_id;
            $depth = 0;

            while ($currentId !== null && $depth < self::MAX_TREE_DEPTH) {
                $parent = $byId->get($currentId);

                if (! $parent instanceof Category || $parent->trashed() || ! $parent->is_active) {
                    return false;
                }

                $currentId = $parent->parent_id;
                $depth++;
            }

            // Broken chains are never exposed publicly.
            return $currentId === null;
        })->values();
    }

    /**
     * Depth-first ordering of a flat list into a nested tree of categories.
     *
     * Public callers keep the default visibility filtering (inactive or
     * soft-deleted ancestors hide their children). The admin tree passes
     * false so every non-trashed category is listed regardless of status.
     *
     * @param  EloquentCollection<int, Category>  $categories
     * @return list<array<string, mixed>>
     */
    public static function toTree(EloquentCollection $categories, bool $visibleOnly = true): array
    {
        $source = $visibleOnly ? self::filterVisible($categories) : $categories;
        $grouped = $source->groupBy('parent_id');

        $build = function (?int $parentId) use (&$build, $grouped): array {
            $nodes = [];

            foreach ($grouped->get($parentId, collect())->values() as $category) {
                /** @var Category $category */
                $nodes[] = [
                    'id' => (int) $category->id,
                    'name' => $category->name,
                    'slug' => $category->slug,
                    'description' => $category->description,
                    'icon' => $category->icon,
                    'image_path' => $category->image_path,
                    'is_active' => (bool) $category->is_active,
                    'is_featured' => (bool) $category->is_featured,
                    'sort_order' => (int) $category->sort_order,
                    'prompt_count' => isset($category->prompt_count) ? (int) $category->prompt_count : 0,
                    'children' => $build((int) $category->id),
                ];
            }

            usort($nodes, fn (array $a, array $b) => [$a['sort_order'], $a['id']] <=> [$b['sort_order'], $b['id']]);

            return $nodes;
        };

        return $build(null);
    }
}
