<?php

namespace App\Console\Commands;

use App\Models\CatalogPromptRef;
use App\Models\Category;
use App\Models\Tag;
use App\Services\TaxonomyCache;
use App\Support\TaxonomySlug;
use Illuminate\Console\Command;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Import categories and tags from a trusted JSON export. Runs as a dry
 * check by default and only writes with --apply, mirroring the
 * customers:import workflow. Existing rows are matched by slug, trashed
 * rows are never resurrected, and rows missing from the file are never
 * deleted.
 */
class ImportTaxonomy extends Command
{
    protected $signature = 'catalog:import-taxonomy
        {file : Trusted JSON taxonomy export outside the web root}
        {--apply : Write the changes (default is a dry run)}';

    protected $description = 'Check or import categories and tags from a JSON export without deleting existing taxonomy';

    public function handle(TaxonomyCache $cache): int
    {
        $path = (string) $this->argument('file');

        if (! is_file($path)) {
            $this->error('File not found: '.$path);

            return self::FAILURE;
        }

        try {
            $payload = json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $exception) {
            $this->error('Invalid JSON: '.$exception->getMessage());

            return self::FAILURE;
        }

        if (! is_array($payload)) {
            return self::FAILURE;
        }
        $validator = Validator::make($payload, [
            'prompts' => ['sometimes', 'array'],
            'prompts.*.slug' => ['required', 'distinct', 'string', 'max:255'],
            'prompts.*.external_id' => ['required', 'distinct', 'string', 'max:255'],
            'prompts.*.category' => ['required', 'string'],
            'prompts.*.tags' => ['present', 'array'],
            'prompts.*.tags.*' => ['string'],
            'categories' => ['sometimes', 'array'],
            'categories.*.name' => ['required', 'string', 'min:2', 'max:100'],
            'categories.*.slug' => ['sometimes', 'nullable', 'string', 'min:1', 'max:140'],
            'categories.*.parent_slug' => ['sometimes', 'nullable', 'string', 'min:1', 'max:140'],
            'categories.*.description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'categories.*.icon' => ['sometimes', 'nullable', 'string', Rule::in(config('catalog.icons', []))],
            'categories.*.sort_order' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000'],
            'categories.*.is_active' => ['sometimes', 'nullable', 'boolean'],
            'categories.*.is_featured' => ['sometimes', 'nullable', 'boolean'],
            'tags' => ['sometimes', 'array'],
            'tags.*.name' => ['required', 'string', 'min:1', 'max:60'],
            'tags.*.slug' => ['sometimes', 'nullable', 'string', 'min:1', 'max:140'],
            'tags.*.description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'tags.*.sort_order' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000'],
            'tags.*.is_active' => ['sometimes', 'nullable', 'boolean'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $apply = (bool) $this->option('apply');
        try {
            DB::transaction(function () use ($payload, $apply) {
                $categories = $this->importRows(Category::class, $payload['categories'] ?? [], $apply);
                $tags = $this->importRows(Tag::class, $payload['tags'] ?? [], $apply);
                $added = 0;
                foreach ($payload['prompts'] ?? [] as $row) {
                    $slug = $row['slug'];
                    if (! isset($categories[$row['category']]) || array_diff($row['tags'], array_keys($tags))) {
                        throw new \RuntimeException("Unresolved category or tag for $slug");
                    }
                    $existing = CatalogPromptRef::where('slug', $slug)->orWhere('external_id', $row['external_id'])->first();
                    if ($existing) {
                        if ($existing->external_id !== $row['external_id'] || $existing->slug !== $slug) {
                            throw new \RuntimeException("Conflicting reference for $slug");
                        }

                        continue;
                    }
                    if ($apply) {
                        $ref = CatalogPromptRef::create(['slug' => $slug, 'external_id' => $row['external_id'], 'category_id' => $categories[$row['category']]]);
                        $ref->tags()->sync(array_map(fn ($tag) => $tags[$tag], $row['tags']));
                    }
                    $added++;
                }
                $this->line("New prompt references: $added");
            });
        } catch (\RuntimeException $e) {
            $this->error($e instanceof QueryException ? 'Database rejected the import. Check constraints and connectivity.' : $e->getMessage());

            return self::FAILURE;
        }
        if ($apply) {
            $cache->flush();
        }
        $this->info($apply ? 'Imported.' : 'Dry run only.');

        return self::SUCCESS;
    }

    /** Resolve parents before children, including in a read-only dry run. */
    private function importRows(string $model, array $rows, bool $apply): array
    {
        $category = $model === Category::class;
        $known = $model::query()->pluck('id', 'slug')->all();
        $deleted = $model::onlyTrashed()->pluck('slug')->all();
        $pending = [];
        foreach ($rows as $row) {
            $slug = $this->resolveSlug($row, $category);
            if (! $slug || isset($pending[$slug])) {
                throw new \RuntimeException('Invalid or duplicate slug for '.$row['name']);
            }
            if (in_array($slug, $deleted, true)) {
                $this->warn("Skipping deleted $slug");

                continue;
            }
            if (isset($known[$slug])) {
                continue;
            }
            $pending[$slug] = $row;
        }
        $this->line('New '.class_basename($model).' rows: '.count($pending));
        while ($pending) {
            $before = count($pending);
            foreach ($pending as $slug => $row) {
                $parent = $category ? ($row['parent_slug'] ?? null) : null;
                if ($parent && ! isset($known[$parent])) {
                    continue;
                }
                $attrs = array_intersect_key($row, array_flip(['name', 'description', 'sort_order', 'is_active']));
                if ($category) {
                    $attrs += array_intersect_key($row, array_flip(['is_featured', 'icon']));
                    $attrs['parent_id'] = $parent ? $known[$parent] : null;
                }
                $attrs['slug'] = $slug;
                $known[$slug] = $apply ? $model::create($attrs)->getKey() : -1;
                unset($pending[$slug]);
            }
            if ($before === count($pending)) {
                throw new \RuntimeException('Missing or circular parent for '.implode(', ', array_keys($pending)));
            }
        }

        return $known;
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private function resolveSlug(array $row, bool $reservedCheck): ?string
    {
        if (! empty($row['slug'])) {
            $slug = TaxonomySlug::normalize((string) $row['slug']);
        } else {
            $slug = TaxonomySlug::make((string) $row['name']);
        }

        if ($slug === null || $slug === '') {
            return null;
        }

        if ($reservedCheck && TaxonomySlug::isReserved($slug)) {
            return null;
        }

        return $slug;
    }
}
