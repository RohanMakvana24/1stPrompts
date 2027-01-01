<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;

/**
 * Short-lived cache for public taxonomy listings. Every taxonomy write
 * must call flush() so the website never serves a stale category or tag
 * listing after an admin change.
 */
class TaxonomyCache
{
    /**
     * @var list<string>
     */
    public const KEYS = [
        'catalog.categories.index',
        'catalog.categories.tree',
        'catalog.categories.featured',
        'catalog.tags.index',
    ];

    /**
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    public function remember(string $key, callable $callback): mixed
    {
        if (config('catalog.use_managed_prompts')) {
            $key .= '.managed';
        }

        return Cache::remember($key, (int) config('catalog.cache_ttl_seconds', 300), $callback);
    }

    public function flush(): void
    {
        foreach (self::KEYS as $key) {
            Cache::forget($key);
            Cache::forget($key.'.managed');
        }
    }
}
