<?php

namespace App\Services;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use App\Exceptions\PromptConflictException;
use App\Models\Category;
use App\Models\Prompt;
use App\Models\PromptVersion;
use App\Models\Tag;
use App\Models\User;
use App\Support\PromptCustomization;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class PromptService
{
    public function __construct(
        private readonly PromptSlugService $slugs,
        private readonly ActivityLogger $activityLogger,
        private readonly TaxonomyCache $cache,
        private readonly PromptImageService $promptImages,
    ) {}

    /**
     * Create a new prompt in draft state with an initial draft version.
     *
     * @param  array<string, mixed>  $data
     */
    public function create(array $data, User $actor): Prompt
    {
        $this->assertAllowedPrivilegedFieldsOnCreate($data, $actor);
        PromptCustomization::validate($data['customization_schema'] ?? null);

        $tagIds = $this->normalizeTagIds($data['tag_ids'] ?? []);
        $explicitSlug = isset($data['slug']) && trim((string) $data['slug']) !== '';

        try {
            $prompt = DB::transaction(function () use ($data, $actor, $tagIds, $explicitSlug): Prompt {
                $slug = $explicitSlug
                    ? $this->slugs->normalize((string) $data['slug'])
                    : $this->slugs->generateUnique((string) $data['title']);

                $prompt = Prompt::create([
                    'title' => trim((string) $data['title']),
                    'slug' => $slug,
                    'short_description' => $data['short_description'] ?? null,
                    'description' => $data['description'] ?? null,
                    'category_id' => isset($data['category_id']) ? (int) $data['category_id'] : null,
                    'prompt_type' => $data['prompt_type'] ?? PromptType::Standard->value,
                    'access_type' => $data['access_type'] ?? PromptAccessType::Free->value,
                    'status' => PromptStatus::Draft->value,
                    'ai_model' => $data['ai_model'] ?? null,
                    'aspect_ratio' => $data['aspect_ratio'] ?? null,
                    'language' => $data['language'] ?? 'en',
                    'difficulty_level' => $data['difficulty_level'] ?? null,
                    'style' => $data['style'] ?? null,
                    'is_featured' => (bool) ($data['is_featured'] ?? false),
                    'is_trending' => (bool) ($data['is_trending'] ?? false),
                    'allow_customization' => (bool) ($data['allow_customization'] ?? false),
                    'sort_order' => (int) ($data['sort_order'] ?? 0),
                    'seo_title' => $data['seo_title'] ?? null,
                    'seo_description' => $data['seo_description'] ?? null,
                    'published_at' => null,
                    'created_by' => $actor->id,
                    'updated_by' => $actor->id,
                ]);

                $version = PromptVersion::create([
                    'prompt_id' => $prompt->id,
                    'version_number' => 1,
                    'template_content' => (string) $data['template_content'],
                    'negative_prompt' => $data['negative_prompt'] ?? null,
                    'customization_schema' => $data['customization_schema'] ?? null,
                    'settings' => null,
                    'change_notes' => $data['change_notes'] ?? 'Initial draft.',
                    'created_by' => $actor->id,
                ]);

                $prompt->update(['draft_version_id' => $version->id]);

                if ($tagIds !== []) {
                    $prompt->tags()->sync($tagIds);
                }

                return $prompt;
            });
        } catch (QueryException $exception) {
            throw $this->mapDatabaseConflict($exception);
        }

        $this->activityLogger->log(
            'prompts',
            'Created prompt',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'slug' => $prompt->slug,
                'status' => $prompt->status->value,
                'access_type' => $prompt->access_type->value,
                'prompt_type' => $prompt->prompt_type->value,
            ],
            $actor,
            'created',
        );

        $this->cache->flush();

        return $prompt->fresh();
    }

    /**
     * Partially update a prompt with optimistic concurrency and draft isolation.
     *
     * @param  array<string, mixed>  $data
     */
    public function update(Prompt $prompt, array $data, User $actor): Prompt
    {

        $result = DB::transaction(function () use ($prompt, $data, $actor): array {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            Gate::forUser($actor)->authorize('update', $locked);
            $this->assertAllowedPrivilegedFieldsOnUpdate($locked, $data, $actor);
            $this->assertNotStale($locked, $data['expected_updated_at'] ?? null);
            if (array_key_exists('edit_token', $data)) {
                if ($data['edit_token'] === '') {
                    throw ValidationException::withMessages(['edit_token' => 'Load the latest prompt before editing.']);
                }
                if (! hash_equals($locked->editToken(), $data['edit_token'])) {
                    throw new PromptConflictException('Reload the latest prompt before saving.', 'STALE_RECORD');
                }
            }

            if (array_key_exists('slug', $data)) {
                $normalizedSlug = $this->slugs->normalize((string) $data['slug']);
                if ($normalizedSlug !== $locked->slug && $locked->published_version_id !== null) {
                    throw ValidationException::withMessages([
                        'slug' => 'Slug cannot be changed after a prompt has been published to preserve public URLs.',
                    ]);
                }
                $data['slug'] = $normalizedSlug;
            }

            $draftMetadataFields = [
                'title',
                'short_description',
                'description',
                'category_id',
                'prompt_type',
                'ai_model',
                'aspect_ratio',
                'language',
                'difficulty_level',
                'style',
                'allow_customization',
                'seo_title',
                'seo_description',
            ];

            $immediateFields = [
                'is_featured',
                'is_trending',
                'access_type',
                'sort_order',
            ];

            $attributes = ['updated_by' => $actor->id];
            $changedFields = [];

            if ($locked->published_version_id !== null) {
                // Preserve pending edits across unpublish and archive transitions.
                // Full draft isolation: metadata & tags edited on a published prompt
                // are staged inside the separate draft version's settings.pending_metadata
                // so the live record remains completely untouched until explicitly published.
                $pendingChanges = [];

                foreach ($draftMetadataFields as $field) {
                    if (! array_key_exists($field, $data)) {
                        continue;
                    }
                    $pendingChanges[$field] = $data[$field];
                    $changedFields[] = $field;
                }

                if (array_key_exists('tag_ids', $data)) {
                    $pendingChanges['tag_ids'] = $this->normalizeTagIds($data['tag_ids']);
                    $changedFields[] = 'tags';
                }

                foreach ($immediateFields as $field) {
                    if (! array_key_exists($field, $data)) {
                        continue;
                    }

                    $newValue = $data[$field];
                    $currentValue = $locked->getAttribute($field);
                    $currentScalar = $currentValue instanceof \BackedEnum ? $currentValue->value : $currentValue;

                    if ($newValue !== $currentScalar) {
                        $attributes[$field] = $newValue;
                        $changedFields[] = $field;
                    }
                }

                $versionChanged = $this->syncDraftVersion($locked, $data, $actor, $pendingChanges);
                if ($versionChanged) {
                    $changedFields[] = 'draft_version';
                }

                if ($changedFields !== []) {
                    try {
                        $attributes['updated_at'] = now();
                        $locked->update($attributes);
                    } catch (QueryException $exception) {
                        throw $this->mapDatabaseConflict($exception);
                    }
                }
            } else {
                foreach (array_merge($draftMetadataFields, ['slug'], $immediateFields) as $field) {
                    if (! array_key_exists($field, $data)) {
                        continue;
                    }

                    $newValue = $data[$field];
                    $currentValue = $locked->getAttribute($field);
                    $currentScalar = $currentValue instanceof \BackedEnum ? $currentValue->value : $currentValue;

                    if ($newValue !== $currentScalar) {
                        $attributes[$field] = $newValue;
                        $changedFields[] = $field;
                    }
                }

                $versionChanged = $this->syncDraftVersion($locked, $data, $actor);
                if ($versionChanged) {
                    $changedFields[] = 'draft_version';
                }

                if (array_key_exists('tag_ids', $data)) {
                    $tagIds = $this->normalizeTagIds($data['tag_ids']);
                    $syncResult = $locked->tags()->sync($tagIds);
                    if ($syncResult['attached'] !== [] || $syncResult['detached'] !== []) {
                        $changedFields[] = 'tags';
                    }
                }

                if ($changedFields !== []) {
                    try {
                        $attributes['updated_at'] = now();
                        $locked->update($attributes);
                    } catch (QueryException $exception) {
                        throw $this->mapDatabaseConflict($exception);
                    }
                }
            }

            return ['prompt' => $locked, 'changed_fields' => $changedFields];
        });

        /** @var Prompt $updated */
        $updated = $result['prompt'];

        if ($result['changed_fields'] !== []) {
            $this->activityLogger->log(
                'prompts',
                'Updated prompt',
                $updated,
                [
                    'prompt_id' => $updated->id,
                    'slug' => $updated->slug,
                    'changed_fields' => $result['changed_fields'],
                ],
                $actor,
                'updated',
            );

            $this->cache->flush();
        }

        return $updated->fresh();
    }

    /**
     * Publish the prompt's current draft version atomically.
     */
    public function publish(Prompt $prompt, ?string $publishedAt, User $actor): Prompt
    {
        $createdPublicFiles = [];
        $obsoleteDraftFiles = [];

        try {
            $updated = DB::transaction(function () use ($prompt, $publishedAt, $actor, &$createdPublicFiles, &$obsoleteDraftFiles): Prompt {
                /** @var Prompt $locked */
                $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

                if ($locked->isArchived()) {
                    throw new PromptConflictException(
                        'Archived prompts must be restored to draft before publishing.',
                        'INVALID_STATE_TRANSITION',
                    );
                }

                $draftVersion = $locked->draft_version_id !== null
                    ? PromptVersion::query()->whereKey($locked->draft_version_id)->first()
                    : null;

                if (! $draftVersion instanceof PromptVersion || (int) $draftVersion->prompt_id !== (int) $locked->id) {
                    throw ValidationException::withMessages([
                        'draft_version' => 'A valid draft version is required before publishing.',
                    ]);
                }

                $pendingSettings = is_array($draftVersion->settings) ? $draftVersion->settings : [];
                $pendingMetadata = is_array($pendingSettings['pending_metadata'] ?? null)
                    ? $pendingSettings['pending_metadata']
                    : [];

                $effectiveTitle = array_key_exists('title', $pendingMetadata)
                    ? (string) $pendingMetadata['title']
                    : (string) $locked->title;
                $effectiveCategoryId = array_key_exists('category_id', $pendingMetadata)
                    ? ($pendingMetadata['category_id'] !== null ? (int) $pendingMetadata['category_id'] : null)
                    : $locked->category_id;
                $effectiveType = array_key_exists('prompt_type', $pendingMetadata)
                    ? (string) $pendingMetadata['prompt_type']
                    : $locked->prompt_type->value;
                $effectiveAllowCustomization = array_key_exists('allow_customization', $pendingMetadata)
                    ? (bool) $pendingMetadata['allow_customization']
                    : (bool) $locked->allow_customization;

                if (trim($effectiveTitle) === '') {
                    throw ValidationException::withMessages([
                        'title' => 'A title is required before publishing.',
                    ]);
                }

                if (trim((string) $draftVersion->template_content) === '') {
                    throw ValidationException::withMessages([
                        'template_content' => 'Template content cannot be empty when publishing.',
                    ]);
                }

                if ($effectiveType === PromptType::Customizable->value) {
                    if (! $effectiveAllowCustomization) {
                        throw ValidationException::withMessages([
                            'prompt_type' => 'Customizable prompts must have allow_customization enabled before publishing.',
                        ]);
                    }

                    PromptCustomization::validate(
                        $draftVersion->customization_schema,
                        $draftVersion->template_content,
                        $draftVersion->negative_prompt,
                    );
                }

                $this->assertCategoryPublishable($effectiveCategoryId);

                $pendingTagIds = array_key_exists('tag_ids', $pendingMetadata) && is_array($pendingMetadata['tag_ids'])
                    ? $this->normalizeTagIds($pendingMetadata['tag_ids'])
                    : null;

                if ($pendingTagIds !== null) {
                    $this->assertTagIdsValid($pendingTagIds);
                } else {
                    $this->assertTagsValid($locked);
                }

                $this->promptImages->assertPublishableImages($locked);
                $previousPublishedVersionId = (int) ($locked->published_version_id ?? 0);

                $timestamp = $publishedAt !== null ? Carbon::parse($publishedAt) : now();

                $promote = [
                    'status' => PromptStatus::Published->value,
                    'published_version_id' => $draftVersion->id,
                    'published_at' => $timestamp,
                    'updated_by' => $actor->id,
                ];

                foreach ([
                    'title',
                    'short_description',
                    'description',
                    'category_id',
                    'prompt_type',
                    'ai_model',
                    'aspect_ratio',
                    'language',
                    'difficulty_level',
                    'style',
                    'allow_customization',
                    'seo_title',
                    'seo_description',
                ] as $field) {
                    if (array_key_exists($field, $pendingMetadata)) {
                        $promote[$field] = $pendingMetadata[$field];
                    }
                }

                $locked->update($promote);

                if ($pendingTagIds !== null) {
                    $locked->tags()->sync($pendingTagIds);
                }

                if (array_key_exists('pending_metadata', $pendingSettings)) {
                    unset($pendingSettings['pending_metadata']);
                    $draftVersion->update([
                        'settings' => $pendingSettings === [] ? null : $pendingSettings,
                    ]);
                }

                $this->promptImages->promoteForPublish($locked, $draftVersion, $previousPublishedVersionId, $createdPublicFiles, $obsoleteDraftFiles);

                return $locked;
            });
        } catch (\Throwable $exception) {
            $this->promptImages->discardCreatedFiles($createdPublicFiles);

            throw $exception;
        }

        // A bulk publish can still roll back after the inner transaction commits.
        if (DB::transactionLevel() > 0) {
            DB::afterRollBack(fn () => $this->promptImages->discardCreatedFiles($createdPublicFiles));
        }
        DB::afterCommit(fn () => $this->promptImages->deleteObsoleteFiles($obsoleteDraftFiles));

        $this->activityLogger->log(
            'prompts',
            'Published prompt',
            $updated,
            [
                'prompt_id' => $updated->id,
                'slug' => $updated->slug,
                'published_version_id' => $updated->published_version_id,
                'published_at' => $updated->published_at?->toISOString(),
            ],
            $actor,
            'published',
        );

        $this->cache->flush();

        return $updated->fresh();
    }

    /**
     * Unpublish a published prompt back to draft.
     */
    public function unpublish(Prompt $prompt, User $actor): Prompt
    {
        $updated = DB::transaction(function () use ($prompt, $actor): Prompt {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            if (! $locked->isPublished()) {
                throw new PromptConflictException(
                    'Only published prompts can be unpublished.',
                    'INVALID_STATE_TRANSITION',
                );
            }

            $locked->update([
                'status' => PromptStatus::Draft->value,
                'updated_by' => $actor->id,
            ]);

            return $locked;
        });

        $this->activityLogger->log(
            'prompts',
            'Unpublished prompt',
            $updated,
            [
                'prompt_id' => $updated->id,
                'slug' => $updated->slug,
            ],
            $actor,
            'unpublished',
        );

        $this->cache->flush();

        return $updated->fresh();
    }

    /**
     * Archive a draft or published prompt.
     */
    public function archive(Prompt $prompt, User $actor): Prompt
    {
        $updated = DB::transaction(function () use ($prompt, $actor): Prompt {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            if ($locked->isArchived()) {
                throw new PromptConflictException(
                    'Prompt is already archived.',
                    'INVALID_STATE_TRANSITION',
                );
            }

            $locked->update([
                'status' => PromptStatus::Archived->value,
                'updated_by' => $actor->id,
            ]);

            return $locked;
        });

        $this->activityLogger->log(
            'prompts',
            'Archived prompt',
            $updated,
            [
                'prompt_id' => $updated->id,
                'slug' => $updated->slug,
            ],
            $actor,
            'archived',
        );

        $this->cache->flush();

        return $updated->fresh();
    }

    /**
     * Duplicate an authorized prompt as a brand-new draft with fresh version 1.
     */
    public function duplicate(Prompt $source, User $actor): Prompt
    {
        $canCopyPremium = Gate::forUser($actor)->allows('manageAccess', $source);
        if ($source->isPremium() && ! $canCopyPremium) {
            abort(403, 'You are not authorized to duplicate a premium prompt.');
        }

        $sourceVersion = $source->draftVersion ?? $source->publishedVersion;
        if (! $sourceVersion instanceof PromptVersion) {
            $sourceVersion = $source->versions()->first();
        }

        if (! $sourceVersion instanceof PromptVersion) {
            throw ValidationException::withMessages([
                'prompt' => 'The source prompt has no template version to duplicate.',
            ]);
        }

        $createdDuplicateFiles = [];

        try {
            $duplicate = DB::transaction(function () use ($source, $sourceVersion, $actor, &$createdDuplicateFiles): Prompt {
                $newTitle = mb_substr($source->title, 0, 248, 'UTF-8').' (Copy)';
                $newSlug = $this->slugs->generateUnique($source->slug.'-copy');

                $copy = Prompt::create([
                    'title' => $newTitle,
                    'slug' => $newSlug,
                    'short_description' => $source->short_description,
                    'description' => $source->description,
                    'category_id' => $source->category_id,
                    'prompt_type' => $source->prompt_type->value,
                    'access_type' => PromptAccessType::Free->value,
                    'status' => PromptStatus::Draft->value,
                    'ai_model' => $source->ai_model,
                    'aspect_ratio' => $source->aspect_ratio,
                    'language' => $source->language,
                    'difficulty_level' => $source->difficulty_level,
                    'style' => $source->style,
                    'is_featured' => false,
                    'is_trending' => false,
                    'allow_customization' => (bool) $source->allow_customization,
                    'sort_order' => (int) $source->sort_order,
                    'seo_title' => $source->seo_title,
                    'seo_description' => $source->seo_description,
                    'published_at' => null,
                    'created_by' => $actor->id,
                    'updated_by' => $actor->id,
                ]);

                $version = PromptVersion::create([
                    'prompt_id' => $copy->id,
                    'version_number' => 1,
                    'template_content' => $sourceVersion->template_content,
                    'negative_prompt' => $sourceVersion->negative_prompt,
                    'customization_schema' => $sourceVersion->customization_schema,
                    'settings' => $sourceVersion->settings,
                    'change_notes' => 'Duplicated from prompt #'.$source->id.'.',
                    'created_by' => $actor->id,
                ]);

                $copy->update(['draft_version_id' => $version->id]);

                $tagIds = $source->tags()->pluck('tags.id')->all();
                if ($tagIds !== []) {
                    $copy->tags()->sync($tagIds);
                }

                $this->promptImages->duplicateImages($source, $copy, $version, $sourceVersion, $createdDuplicateFiles);

                return $copy;
            });
        } catch (\Throwable $exception) {
            $this->promptImages->discardCreatedFiles($createdDuplicateFiles);

            throw $exception;
        }

        $this->activityLogger->log(
            'prompts',
            'Duplicated prompt',
            $duplicate,
            [
                'prompt_id' => $duplicate->id,
                'source_prompt_id' => $source->id,
                'slug' => $duplicate->slug,
            ],
            $actor,
            'duplicated',
        );

        return $duplicate->fresh();
    }

    /**
     * Soft-delete a prompt while preserving versions, tags, and preview images.
     */
    public function delete(Prompt $prompt, User $actor): void
    {
        $prompt->delete();

        $this->activityLogger->log(
            'prompts',
            'Deleted prompt',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'slug' => $prompt->slug,
            ],
            $actor,
            'deleted',
        );

        $this->cache->flush();
    }

    /**
     * Restore a soft-deleted prompt safely as draft (never accidentally republishing).
     * Also handles restoring an archived prompt back to draft.
     */
    public function restore(Prompt $prompt, User $actor): Prompt
    {
        if (! $prompt->trashed()) {
            if ($prompt->isArchived()) {
                return $this->unarchive($prompt, $actor);
            }

            return $prompt;
        }

        $restored = DB::transaction(function () use ($prompt, $actor): Prompt {
            /** @var Prompt $locked */
            $locked = Prompt::withTrashed()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            $locked->restore();

            $updates = [
                'status' => PromptStatus::Draft->value,
                'updated_by' => $actor->id,
            ];

            if ($locked->category_id !== null && ! Category::query()->whereKey($locked->category_id)->exists()) {
                $updates['category_id'] = null;
            }

            $locked->update($updates);

            return $locked;
        });

        $this->activityLogger->log(
            'prompts',
            'Restored prompt as draft',
            $restored,
            [
                'prompt_id' => $restored->id,
                'slug' => $restored->slug,
                'status' => PromptStatus::Draft->value,
            ],
            $actor,
            'restored',
        );

        $this->cache->flush();

        return $restored->fresh();
    }

    /**
     * Restore an archived prompt back to draft (Archived -> Draft).
     */
    public function unarchive(Prompt $prompt, User $actor): Prompt
    {
        $updated = DB::transaction(function () use ($prompt, $actor): Prompt {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            if (! $locked->isArchived()) {
                throw new PromptConflictException(
                    'Only archived prompts can be restored to draft.',
                    'INVALID_STATE_TRANSITION',
                );
            }

            $locked->update([
                'status' => PromptStatus::Draft->value,
                'updated_by' => $actor->id,
            ]);

            return $locked;
        });

        $this->activityLogger->log(
            'prompts',
            'Restored archived prompt to draft',
            $updated,
            [
                'prompt_id' => $updated->id,
                'slug' => $updated->slug,
                'status' => PromptStatus::Draft->value,
            ],
            $actor,
            'unarchived',
        );

        $this->cache->flush();

        return $updated->fresh();
    }

    public function setFeatured(Prompt $prompt, bool $isFeatured, User $actor): Prompt
    {
        $was = (bool) $prompt->is_featured;

        if ($was !== $isFeatured) {
            $prompt->update([
                'is_featured' => $isFeatured,
                'updated_by' => $actor->id,
            ]);

            $this->activityLogger->log(
                'prompts',
                $isFeatured ? 'Marked prompt as featured' : 'Removed featured status from prompt',
                $prompt,
                [
                    'prompt_id' => $prompt->id,
                    'is_featured' => ['from' => $was, 'to' => $isFeatured],
                ],
                $actor,
                'featured_changed',
            );

            $this->cache->flush();
        }

        return $prompt->fresh();
    }

    public function setTrending(Prompt $prompt, bool $isTrending, User $actor): Prompt
    {
        $was = (bool) $prompt->is_trending;

        if ($was !== $isTrending) {
            $prompt->update([
                'is_trending' => $isTrending,
                'updated_by' => $actor->id,
            ]);

            $this->activityLogger->log(
                'prompts',
                $isTrending ? 'Marked prompt as trending' : 'Removed trending status from prompt',
                $prompt,
                [
                    'prompt_id' => $prompt->id,
                    'is_trending' => ['from' => $was, 'to' => $isTrending],
                ],
                $actor,
                'trending_changed',
            );

            $this->cache->flush();
        }

        return $prompt->fresh();
    }

    public function setAccess(Prompt $prompt, string $accessType, User $actor): Prompt
    {
        $was = $prompt->access_type->value;

        if ($was !== $accessType) {
            $prompt->update([
                'access_type' => $accessType,
                'updated_by' => $actor->id,
            ]);

            $this->activityLogger->log(
                'prompts',
                'Changed prompt access type',
                $prompt,
                [
                    'prompt_id' => $prompt->id,
                    'access_type' => ['from' => $was, 'to' => $accessType],
                ],
                $actor,
                'access_changed',
            );

            $this->cache->flush();
        }

        return $prompt->fresh();
    }

    /**
     * Restore a historical version as a NEW draft revision (never mutating history or publishing).
     */
    public function restoreVersion(Prompt $prompt, PromptVersion $version, ?string $changeNotes, User $actor): PromptVersion
    {
        if ((int) $version->prompt_id !== (int) $prompt->id) {
            abort(404, 'Version not found for this prompt.');
        }

        $obsoleteRestoredFiles = [];

        $restored = DB::transaction(function () use ($prompt, $version, $changeNotes, $actor, &$obsoleteRestoredFiles): PromptVersion {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();

            $nextNumber = ((int) PromptVersion::query()
                ->where('prompt_id', $locked->id)
                ->max('version_number')) + 1;

            $newDraft = PromptVersion::create([
                'prompt_id' => $locked->id,
                'version_number' => $nextNumber,
                'template_content' => $version->template_content,
                'negative_prompt' => $version->negative_prompt,
                'customization_schema' => $version->customization_schema,
                'settings' => $version->settings,
                'change_notes' => $changeNotes ?? 'Restored from version #'.$version->version_number.'.',
                'created_by' => $actor->id,
            ]);

            $locked->update([
                'draft_version_id' => $newDraft->id,
                'updated_by' => $actor->id,
            ]);

            $this->promptImages->replaceDraftSetWithVersionImages($locked, $version, (int) $newDraft->id, $obsoleteRestoredFiles);

            return $newDraft;
        });

        $this->promptImages->deleteObsoleteFiles($obsoleteRestoredFiles);

        $this->activityLogger->log(
            'prompts',
            'Restored prompt version as draft',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'source_version_id' => $version->id,
                'source_version_number' => $version->version_number,
                'new_version_id' => $restored->id,
                'new_version_number' => $restored->version_number,
            ],
            $actor,
            'version_restored',
        );

        return $restored;
    }

    /**
     * @param  list<array{id: int|string, sort_order: int|string}>  $items
     */
    public function reorder(array $items, User $actor): int
    {
        $applied = 0;

        DB::transaction(function () use ($items, $actor, &$applied): void {
            foreach ($items as $item) {
                $applied += Prompt::query()
                    ->whereKey((int) $item['id'])
                    ->update([
                        'sort_order' => (int) $item['sort_order'],
                        'updated_by' => $actor->id,
                        'updated_at' => now(),
                    ]);
            }
        });

        $this->activityLogger->log(
            'prompts',
            'Reordered prompts',
            null,
            [
                'count' => count($items),
                'prompt_ids' => array_map(fn ($item) => (int) $item['id'], $items),
            ],
            $actor,
            'reordered',
        );

        $this->cache->flush();

        return $applied;
    }

    /**
     * Execute an atomic bulk operation. Rejects the entire batch if any record is unauthorized or invalid.
     *
     * @param  list<int>  $ids
     * @param  array<string, mixed>  $payload
     */
    public function bulkAction(string $action, array $ids, array $payload, User $actor): int
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $includeTrashed = $action === 'restore';

        $prompts = ($includeTrashed ? Prompt::withTrashed() : Prompt::query())
            ->whereIn('id', $ids)
            ->get()
            ->keyBy('id');

        $missingIds = array_values(array_diff($ids, $prompts->keys()->map(fn ($id) => (int) $id)->all()));
        if ($missingIds !== []) {
            throw ValidationException::withMessages([
                'ids' => 'Some selected prompts could not be found: '.implode(', ', $missingIds),
            ]);
        }

        // Authorization check across EVERY selected prompt before mutating anything.
        foreach ($ids as $id) {
            /** @var Prompt $prompt */
            $prompt = $prompts->get($id);
            $ability = match ($action) {
                'publish', 'unpublish' => 'publish',
                'archive', 'unarchive' => 'archive',
                'delete' => 'delete',
                'restore' => 'restore',
                'feature', 'unfeature' => 'manageFeatured',
                'trend', 'untrend' => 'manageTrending',
                'set_access' => 'manageAccess',
                'set_category' => 'update',
                default => throw ValidationException::withMessages(['action' => 'Unsupported bulk action.']),
            };

            if (! Gate::forUser($actor)->allows($ability, $prompt)) {
                abort(403, 'You are not authorized to perform '.$action.' on prompt #'.$prompt->id.'.');
            }
        }

        $updated = 0;

        DB::transaction(function () use ($action, $ids, $prompts, $payload, $actor, &$updated): void {
            foreach ($ids as $id) {
                /** @var Prompt $prompt */
                $prompt = $prompts->get($id);

                match ($action) {
                    'publish' => $this->publish($prompt, $payload['published_at'] ?? null, $actor),
                    'unpublish' => $this->unpublish($prompt, $actor),
                    'archive' => $this->archive($prompt, $actor),
                    'unarchive' => $this->unarchive($prompt, $actor),
                    'delete' => $this->delete($prompt, $actor),
                    'restore' => $this->restore($prompt, $actor),
                    'feature' => $this->setFeatured($prompt, true, $actor),
                    'unfeature' => $this->setFeatured($prompt, false, $actor),
                    'trend' => $this->setTrending($prompt, true, $actor),
                    'untrend' => $this->setTrending($prompt, false, $actor),
                    'set_access' => $this->setAccess($prompt, (string) $payload['access_type'], $actor),
                    'set_category' => $this->update($prompt, ['category_id' => (int) $payload['category_id']], $actor),
                };

                $updated++;
            }
        });

        $this->activityLogger->log(
            'prompts',
            'Bulk prompt action: '.$action,
            null,
            [
                'action' => $action,
                'prompt_ids' => $ids,
                'updated' => $updated,
            ],
            $actor,
            'bulk_action',
        );

        $this->cache->flush();

        return $updated;
    }

    /**
     * Real aggregate statistics from the database.
     *
     * @return array<string, int>
     */
    public function stats(): array
    {
        $now = now()->toDateTimeString();

        $row = Prompt::query()
            ->selectRaw('COUNT(*) as total_prompts')
            ->selectRaw("SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published_prompts")
            ->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_prompts")
            ->selectRaw("SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) as archived_prompts")
            ->selectRaw("SUM(CASE WHEN status = 'published' AND published_at > ? THEN 1 ELSE 0 END) as scheduled_prompts", [$now])
            ->selectRaw("SUM(CASE WHEN access_type = 'free' THEN 1 ELSE 0 END) as free_prompts")
            ->selectRaw("SUM(CASE WHEN access_type = 'premium' THEN 1 ELSE 0 END) as premium_prompts")
            ->selectRaw('SUM(CASE WHEN is_featured = true THEN 1 ELSE 0 END) as featured_prompts')
            ->selectRaw('SUM(CASE WHEN is_trending = true THEN 1 ELSE 0 END) as trending_prompts')
            ->selectRaw("SUM(CASE WHEN prompt_type = 'customizable' THEN 1 ELSE 0 END) as customizable_prompts")
            ->selectRaw("SUM(CASE WHEN prompt_type = 'standard' THEN 1 ELSE 0 END) as standard_prompts")
            ->selectRaw('COALESCE(SUM(view_count), 0) as total_views')
            ->selectRaw('COALESCE(SUM(copy_count), 0) as total_copies')
            ->selectRaw('COALESCE(SUM(favorite_count), 0) as total_favorites')
            ->first();

        $trashed = Prompt::onlyTrashed()->count();

        return [
            'total_prompts' => (int) ($row?->total_prompts ?? 0),
            'published_prompts' => (int) ($row?->published_prompts ?? 0),
            'draft_prompts' => (int) ($row?->draft_prompts ?? 0),
            'archived_prompts' => (int) ($row?->archived_prompts ?? 0),
            'scheduled_prompts' => (int) ($row?->scheduled_prompts ?? 0),
            'free_prompts' => (int) ($row?->free_prompts ?? 0),
            'premium_prompts' => (int) ($row?->premium_prompts ?? 0),
            'featured_prompts' => (int) ($row?->featured_prompts ?? 0),
            'trending_prompts' => (int) ($row?->trending_prompts ?? 0),
            'customizable_prompts' => (int) ($row?->customizable_prompts ?? 0),
            'standard_prompts' => (int) ($row?->standard_prompts ?? 0),
            'trashed_prompts' => $trashed,
            'total_views' => (int) ($row?->total_views ?? 0),
            'total_copies' => (int) ($row?->total_copies ?? 0),
            'total_favorites' => (int) ($row?->total_favorites ?? 0),
        ];
    }

    /**
     * Create or update a draft version without ever mutating the published version.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, mixed>  $pendingMetadata
     */
    private function syncDraftVersion(Prompt $prompt, array $data, User $actor, array $pendingMetadata = []): bool
    {
        $hasContent = array_key_exists('template_content', $data);
        $hasNegative = array_key_exists('negative_prompt', $data);
        $hasNotes = array_key_exists('change_notes', $data);
        $hasSchema = array_key_exists('customization_schema', $data);
        $hasMetadata = $pendingMetadata !== [];

        if (! $hasContent && ! $hasNegative && ! $hasNotes && ! $hasSchema && ! $hasMetadata) {
            return false;
        }

        $currentDraft = $prompt->draft_version_id !== null
            ? PromptVersion::query()->whereKey($prompt->draft_version_id)->first()
            : null;
        $currentPublished = $prompt->published_version_id !== null
            ? PromptVersion::query()->whereKey($prompt->published_version_id)->first()
            : null;

        $baseVersion = $currentDraft ?? $currentPublished;

        $nextTemplate = $hasContent
            ? (string) $data['template_content']
            : ($baseVersion?->template_content ?? '');
        $nextNegative = $hasNegative
            ? $data['negative_prompt']
            : $baseVersion?->negative_prompt;
        $nextNotes = $hasNotes
            ? $data['change_notes']
            : $baseVersion?->change_notes;

        $nextSchema = $hasSchema ? $data['customization_schema'] : $baseVersion?->customization_schema;
        if ($hasSchema) {
            PromptCustomization::validate($nextSchema);
        }

        $nextSettings = is_array($baseVersion?->settings) ? $baseVersion->settings : [];
        if ($hasMetadata) {
            $existingPending = is_array($nextSettings['pending_metadata'] ?? null)
                ? $nextSettings['pending_metadata']
                : [];
            $nextSettings['pending_metadata'] = array_merge($existingPending, $pendingMetadata);
        }

        if (
            ! $hasMetadata
            && $baseVersion !== null
            && $nextTemplate === $baseVersion->template_content
            && $nextNegative === $baseVersion->negative_prompt
            && $nextSchema === $baseVersion->customization_schema
            && (! $hasNotes || $nextNotes === $baseVersion->change_notes)
        ) {
            return false;
        }

        $draftIsSeparateFromPublished = $currentDraft instanceof PromptVersion
            && ($prompt->published_version_id === null || (int) $currentDraft->id !== (int) $prompt->published_version_id);

        if ($draftIsSeparateFromPublished) {
            $currentDraft->update([
                'template_content' => $nextTemplate,
                'negative_prompt' => $nextNegative,
                'customization_schema' => $nextSchema,
                'change_notes' => $nextNotes,
                'settings' => $nextSettings === [] ? null : $nextSettings,
            ]);

            return true;
        }

        $nextNumber = ((int) PromptVersion::query()
            ->where('prompt_id', $prompt->id)
            ->max('version_number')) + 1;

        $newDraft = PromptVersion::create([
            'prompt_id' => $prompt->id,
            'version_number' => $nextNumber,
            'template_content' => $nextTemplate,
            'negative_prompt' => $nextNegative,
            'customization_schema' => $nextSchema,
            'settings' => $nextSettings === [] ? null : $nextSettings,
            'change_notes' => $nextNotes ?? 'Draft revision.',
            'created_by' => $actor->id,
        ]);

        $prompt->update(['draft_version_id' => $newDraft->id]);

        return true;
    }

    private function assertNotStale(Prompt $prompt, ?string $expectedUpdatedAt): void
    {
        if ($expectedUpdatedAt === null || trim($expectedUpdatedAt) === '') {
            return;
        }

        $raw = trim($expectedUpdatedAt);
        $hasFractionalSeconds = str_contains($raw, '.');
        $expected = Carbon::parse($raw)->utc();
        $actual = $prompt->updated_at?->copy()->utc();

        if ($actual === null) {
            throw new PromptConflictException(
                'This prompt was updated by another request. Reload the latest version before saving.',
                'STALE_RECORD',
            );
        }

        $matches = $hasFractionalSeconds
            ? $actual->format('Y-m-d H:i:s.u') === $expected->format('Y-m-d H:i:s.u')
            : $actual->startOfSecond()->equalTo($expected->startOfSecond());

        if (! $matches) {
            throw new PromptConflictException(
                'This prompt was updated by another request. Reload the latest version before saving.',
                'STALE_RECORD',
            );
        }
    }

    private function assertCategoryPublishable(?int $categoryId): void
    {
        if ($categoryId === null) {
            throw ValidationException::withMessages([
                'category_id' => 'An active category is required before publishing.',
            ]);
        }

        $category = Category::query()->find($categoryId);
        if (! $category instanceof Category || ! $category->is_active) {
            throw ValidationException::withMessages([
                'category_id' => 'The assigned category must be active before publishing.',
            ]);
        }

        $visible = Category::filterVisible(collect([$category])->pipe(fn ($c) => new Collection($c->all())));
        if ($visible->isEmpty()) {
            throw ValidationException::withMessages([
                'category_id' => 'All parent categories must be active before publishing.',
            ]);
        }
    }

    private function assertTagsValid(Prompt $prompt): void
    {
        $tagIds = $prompt->tags()->pluck('tags.id')->all();
        $this->assertTagIdsValid($tagIds);
    }

    /**
     * @param  list<int>  $tagIds
     */
    private function assertTagIdsValid(array $tagIds): void
    {
        if ($tagIds === []) {
            return;
        }

        $validCount = Tag::query()->whereIn('id', $tagIds)->count();
        if ($validCount !== count($tagIds)) {
            throw ValidationException::withMessages([
                'tag_ids' => 'One or more assigned tags are no longer available.',
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function assertAllowedPrivilegedFieldsOnCreate(array $data, User $actor): void
    {
        if (($data['is_featured'] ?? false) && ! $actor->checkPermissionTo('prompts.manage-featured')) {
            abort(403, 'You are not authorized to mark prompts as featured.');
        }

        if (($data['is_trending'] ?? false) && ! $actor->checkPermissionTo('prompts.manage-trending')) {
            abort(403, 'You are not authorized to mark prompts as trending.');
        }

        if (($data['access_type'] ?? PromptAccessType::Free->value) === PromptAccessType::Premium->value
            && ! $actor->checkPermissionTo('prompts.manage-access')) {
            abort(403, 'You are not authorized to set premium access.');
        }

        if (array_key_exists('sort_order', $data) && (int) $data['sort_order'] !== 0
            && ! $actor->checkPermissionTo('prompts.reorder')) {
            abort(403, 'You are not authorized to set custom prompt sort order.');
        }
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function assertAllowedPrivilegedFieldsOnUpdate(Prompt $prompt, array $data, User $actor): void
    {
        if (array_key_exists('is_featured', $data) && (bool) $data['is_featured'] !== (bool) $prompt->is_featured
            && ! Gate::forUser($actor)->allows('manageFeatured', $prompt)) {
            abort(403, 'You are not authorized to change featured status.');
        }

        if (array_key_exists('is_trending', $data) && (bool) $data['is_trending'] !== (bool) $prompt->is_trending
            && ! Gate::forUser($actor)->allows('manageTrending', $prompt)) {
            abort(403, 'You are not authorized to change trending status.');
        }

        if (array_key_exists('access_type', $data) && (string) $data['access_type'] !== $prompt->access_type->value
            && ! Gate::forUser($actor)->allows('manageAccess', $prompt)) {
            abort(403, 'You are not authorized to change prompt access type.');
        }

        if (array_key_exists('sort_order', $data) && (int) $data['sort_order'] !== (int) $prompt->sort_order
            && ! Gate::forUser($actor)->allows('reorder', Prompt::class)) {
            abort(403, 'You are not authorized to reorder prompts.');
        }
    }

    /**
     * @param  array<int, int|string>  $rawTagIds
     * @return list<int>
     */
    private function normalizeTagIds(array $rawTagIds): array
    {
        return array_values(array_unique(array_map('intval', $rawTagIds)));
    }

    private function mapDatabaseConflict(QueryException $exception): ValidationException
    {
        $message = strtolower((string) $exception->getMessage());

        if (str_contains($message, 'slug')) {
            return ValidationException::withMessages([
                'slug' => 'This slug is already taken.',
            ]);
        }

        return ValidationException::withMessages([
            'prompt' => 'The prompt could not be saved due to a database constraint.',
        ]);
    }
}
