<?php

namespace App\Console\Commands;

use App\Models\CatalogPromptRef;
use App\Models\Prompt;
use App\Models\User;
use App\Services\PromptImageService;
use App\Services\PromptService;
use App\Services\TaxonomyCache;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use RuntimeException;
use Throwable;

class ImportLegacyPrompts extends Command
{
    protected $signature = 'catalog:import-prompts
        {file : Private legacy prompt manifest}
        {--apply : Import the prompts}
        {--actor= : Email of the authorized administrator}';

    protected $description = 'Preflight or import the nine legacy catalog prompts';

    public function handle(PromptService $prompts, PromptImageService $images, TaxonomyCache $cache): int
    {
        $apply = (bool) $this->option('apply');
        $actor = null;
        try {
            $rows = $this->readManifest();
            if ($apply) {
                if (! Schema::hasColumn('catalog_prompt_refs', 'prompt_id')) {
                    throw new RuntimeException('Apply the catalog prompt mapping migration first.');
                }
                $actor = User::query()->where('email', $this->option('actor'))
                    ->where('is_active', true)->first();
                if (! $actor || Gate::forUser($actor)->denies('create', Prompt::class)
                    || ! $actor->checkPermissionTo('prompts.publish')
                    || ! $actor->checkPermissionTo('prompts.manage-images')
                    || ! $actor->checkPermissionTo('prompts.manage-access')
                    || ! $actor->checkPermissionTo('prompts.manage-trending')) {
                    throw new RuntimeException('Apply requires an active administrator with prompt creation, publishing, media, access and trending permissions.');
                }
            }

            $files = [];
            $plan = DB::transaction(function () use ($rows, $apply, $actor, $prompts, $images, &$files) {
                DB::afterRollBack(function () use ($images, &$files) {
                    $images->discardCreatedFiles($files);
                });
                $plan = $this->preflight($rows, $apply);
                if (! $apply) {
                    return $plan;
                }

                foreach ($plan as [$row, $ref, $cover, $state]) {
                    if ($state === 'mapped') {
                        continue;
                    }

                    $prompt = $prompts->create([
                        'title' => $row['title'],
                        'slug' => $row['slug'],
                        'description' => $row['description'],
                        'category_id' => $ref->category_id,
                        'tag_ids' => $ref->tags->modelKeys(),
                        'style' => $row['style'],
                        'aspect_ratio' => $row['aspect_ratio'],
                        'access_type' => $row['is_premium'] ? 'premium' : 'free',
                        'is_trending' => $row['is_trending'],
                        'template_content' => $row['prompt_text'],
                    ], $actor);
                    Gate::forUser($actor)->authorize('manageImages', $prompt);
                    Gate::forUser($actor)->authorize('publish', $prompt);

                    $prompt->forceFill(['copy_count' => $row['copy_count'], 'created_at' => $row['created_at']])->save();
                    $prompt->draftVersion()->firstOrFail()->update([
                        'settings' => ['legacy_card' => array_intersect_key($row, array_flip([
                            'frame_bg', 'overlay_variant', 'overlay_eyebrow',
                            'overlay_headline', 'overlay_subline', 'overlay_cta',
                        ]))],
                    ]);

                    $image = $images->store(
                        $prompt, new UploadedFile($cover, basename($cover), null, null, true),
                        $row['title'], true, $actor,
                    );
                    $files[] = [$image->disk, $image->path];
                    $files[] = [$image->original_disk, $image->original_path];
                    $files[] = [$image->thumbnail_disk, $image->thumbnail_path];

                    $published = $prompts->publish($prompt, $row['created_at'], $actor);
                    if ($published->slug !== $ref->slug) {
                        throw new RuntimeException("Slug changed for {$row['id']}.");
                    }
                    $ref->forceFill(['prompt_id' => $published->id])->saveOrFail();
                }

                DB::afterCommit(fn () => $cache->flush());

                return $plan;
            });

            foreach ($plan as [$row, $ref, $cover, $state]) {
                $this->line($row['id'].' '.$row['slug'].' '.($state === 'mapped' ? 'unchanged' : ($apply ? 'imported' : 'ready')));
            }
        } catch (Throwable $exception) {
            // Avoid dumping SQL bindings or validation values containing templates.
            $this->error(get_class($exception) === RuntimeException::class
                ? $exception->getMessage()
                : 'Import reported an error ('.class_basename($exception).'). Rerun the dry run to confirm the committed mappings before retrying.');

            return self::FAILURE;
        }

        return self::SUCCESS;
    }

    private function readManifest(): array
    {
        $path = realpath((string) $this->argument('file'));
        if (! $path || ! is_file($path) || ! is_readable($path)) {
            throw new RuntimeException('The manifest is missing or unreadable.');
        }
        foreach ([public_path(), base_path('../web/public')] as $public) {
            $root = realpath($public);
            if ($root && str_starts_with(strtolower($path), strtolower($root.DIRECTORY_SEPARATOR))) {
                throw new RuntimeException('Keep the manifest outside public directories.');
            }
        }

        $rows = json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        $validator = Validator::make(['rows' => $rows], [
            'rows' => 'required|array|size:9|list',
            'rows.*.id' => ['required', 'distinct', 'regex:/^prm-00[1-9]$/D'],
            'rows.*.slug' => ['required', 'distinct', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/D'],
            'rows.*.title' => 'required|string|max:255',
            'rows.*.description' => 'required|string|max:10000',
            'rows.*.category_slug' => 'required|string',
            'rows.*.style' => 'required|string|max:100',
            'rows.*.aspect_ratio' => 'required|string|max:20',
            'rows.*.is_premium' => 'required|boolean',
            'rows.*.is_trending' => 'required|boolean',
            'rows.*.copy_count' => 'required|integer|min:0|max:2147483647',
            'rows.*.image_url' => ['required', 'regex:/^\/images\/[a-z0-9-]+\.jpg$/D'],
            'rows.*.prompt_text' => 'required|string|max:50000',
            'rows.*.created_at' => 'required|date|before_or_equal:now',
        ]);
        if ($validator->fails()) {
            throw new RuntimeException('Invalid manifest fields: '.implode(', ', $validator->errors()->keys()));
        }

        return collect($rows)->sortBy('id')->values()->all();
    }

    private function preflight(array $rows, bool $lock): array
    {
        $plan = [];
        $root = realpath(base_path('../web/public/images'));
        $taxonomy = json_decode(file_get_contents(database_path('imports/taxonomy.json')), true, 512, JSON_THROW_ON_ERROR);
        $expected = collect($taxonomy['prompts'])->keyBy('external_id');
        foreach ($rows as $row) {
            $id = $row['id'];
            $entry = $expected->get($id);
            if (! $entry || $entry['slug'] !== $row['slug'] || $entry['category'] !== $row['category_slug']) {
                throw new RuntimeException("Manifest does not match the taxonomy export for {$id}.");
            }
            $query = CatalogPromptRef::query()->where('external_id', $id);
            $ref = ($lock ? $query->lockForUpdate() : $query)->first();
            if (! $ref || $ref->slug !== $row['slug']) {
                throw new RuntimeException("Missing or conflicting taxonomy reference for {$id}.");
            }

            if ($ref->prompt_id !== null) {
                if (! Prompt::withTrashed()->whereKey($ref->prompt_id)->exists()) {
                    throw new RuntimeException("Broken prompt mapping for {$id}.");
                }
                $plan[] = [$row, $ref, null, 'mapped'];

                continue;
            }

            if (Prompt::withTrashed()->where('slug', $row['slug'])->exists()) {
                throw new RuntimeException("An unrelated prompt already occupies the slug for {$id}.");
            }
            $category = $ref->category;
            $ref->load('tags');
            if (! $category || ! $category->is_active || $category->slug !== $row['category_slug']
                || $ref->tags->contains(fn ($tag) => ! $tag->is_active)
                || $ref->tags->pluck('slug')->sort()->values()->all() !== collect($entry['tags'])->sort()->values()->all()) {
                throw new RuntimeException("Missing, inactive or conflicting taxonomy for {$id}.");
            }

            $cover = $root ? realpath($root.DIRECTORY_SEPARATOR.basename($row['image_url'])) : false;
            if (! $cover || ! str_starts_with($cover, $root.DIRECTORY_SEPARATOR)
                || ! is_file($cover) || ! is_readable($cover)) {
                throw new RuntimeException("Missing source cover for {$id}.");
            }
            $plan[] = [$row, $ref, $cover, 'ready'];
        }

        return $plan;
    }
}
