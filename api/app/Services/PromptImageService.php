<?php

namespace App\Services;

use App\Enums\PromptStatus;
use App\Exceptions\PromptConflictException;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\PromptVersion;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Admin prompt preview image management (Phase 4.3).
 *
 * Image sets are version-aware:
 * - Draft rows (visibility=draft) are what admins edit in the admin API.
 * - Published rows (visibility=published) are what the public website
 *   serves; they stay linked to the prompt version they were published
 *   with, so older versions keep their historical image references.
 * - Editing images on a published prompt first snapshots the live set
 *   into a new draft set. Mutations only ever touch the draft set;
 *   publishing promotes the draft set (copying private draft previews
 *   onto the public preview disk) without mutating historical rows.
 *
 * Draft rows that still share files with published rows share only
 * immutable files; deletion is reference-counted in
 * MediaStorageService, so removing a draft clone never deletes a live
 * or historical asset.
 */
class PromptImageService
{
    public const VISIBILITY_DRAFT = 'draft';

    public const VISIBILITY_PUBLISHED = 'published';

    public const STATUS_READY = 'ready';

    public function __construct(
        private readonly ImageProcessingService $processing,
        private readonly MediaStorageService $storage,
        private readonly ActivityLogger $activityLogger,
    ) {}

    /**
     * Roll back files created by a failed promotion/duplication.
     *
     * @param  list<array{0: string, 1: string}>  $files
     */
    public function discardCreatedFiles(array $files): void
    {
        $this->storage->deleteFiles($files);
    }

    /**
     * Remove superseded files once the owning transaction committed.
     *
     * @param  list<array{0: ?string, 1: ?string}>  $files
     */
    public function deleteObsoleteFiles(array $files): void
    {
        $this->storage->deleteUnreferencedFiles($files);
    }

    /**
     * The image set an admin should see and edit: the draft set once
     * any draft image exists, otherwise the currently published set
     * (or the draft set of a never-published prompt).
     */
    public function effectiveImages(Prompt $prompt): Collection
    {
        $draft = $this->draftImages($prompt->id);

        if ($draft->isNotEmpty()) {
            return $draft;
        }

        return $this->currentPublishedImages($prompt);
    }

    public function draftImages(int $promptId): Collection
    {
        return PromptImage::query()
            ->where('prompt_id', $promptId)
            ->where('visibility', self::VISIBILITY_DRAFT)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    public function currentPublishedImages(Prompt $prompt): Collection
    {
        if ($prompt->published_version_id === null) {
            return new Collection;
        }

        return $this->publishedImagesForVersion($prompt->id, (int) $prompt->published_version_id);
    }

    public function publishedImagesForVersion(int $promptId, int $versionId): Collection
    {
        return PromptImage::query()
            ->where('prompt_id', $promptId)
            ->where('visibility', self::VISIBILITY_PUBLISHED)
            ->where('prompt_version_id', $versionId)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    /**
     * Upload a single preview image. Returns HTTP-ready created row.
     */
    public function store(Prompt $prompt, UploadedFile $file, ?string $altText, bool $wantPrimary, User $actor): PromptImage
    {
        $this->assertNotArchived($prompt);

        $processed = $this->processing->process($file);
        $createdFiles = [];

        try {
            $image = DB::transaction(function () use ($prompt, $processed, $altText, $wantPrimary, $actor, $file, &$createdFiles): PromptImage {
                /** @var Prompt $locked */
                $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
                $this->assertNotArchived($locked);
                $draftVersionId = $this->ensureDraftSnapshot($locked, $actor);

                $draft = $this->draftImages($locked->id);
                $this->assertRoomFor($draft->count(), 1, 'image');

                $isPrimary = $wantPrimary || $draft->isEmpty();

                return $this->createImageRow(
                    $locked,
                    $draftVersionId,
                    $processed,
                    $this->safeOriginalFilename($file),
                    $altText,
                    $isPrimary,
                    $this->nextSortOrder($draft),
                    $createdFiles,
                );
            });
        } catch (\Throwable $exception) {
            $this->storage->deleteFiles($createdFiles);

            throw $exception;
        }

        $this->activityLogger->log(
            'prompts',
            'Image uploaded',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_id' => $image->id,
                'alt_text' => $image->alt_text,
                'width' => $image->width,
                'height' => $image->height,
                'mime_type' => $image->mime_type,
                'file_size' => $image->file_size,
                'is_primary' => $image->is_primary,
                'sort_order' => $image->sort_order,
                'visibility' => $image->visibility,
            ],
            $actor,
            'image_uploaded',
        );

        return $image->fresh();
    }

    /**
     * Upload several images atomically: every file is validated and
     * processed before anything is stored, upload order is preserved,
     * and a failed batch leaves no rows or files behind.
     *
     * @param  list<UploadedFile>  $files
     * @param  list<string|null>  $altTexts
     * @return list<PromptImage>
     */
    public function bulkStore(Prompt $prompt, array $files, array $altTexts, ?int $primaryIndex, User $actor): array
    {
        $this->assertNotArchived($prompt);

        $processedByIndex = [];
        $errors = [];

        foreach ($files as $index => $file) {
            try {
                $processedByIndex[$index] = $this->processing->process($file, 'images.'.$index);
            } catch (ValidationException $exception) {
                $errors = array_merge($errors, $exception->errors());
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        if ($primaryIndex !== null && ($primaryIndex < 0 || $primaryIndex >= count($files))) {
            throw ValidationException::withMessages([
                'primary_index' => 'The selected primary image is not part of this upload.',
            ]);
        }

        $createdFiles = [];

        try {
            $created = DB::transaction(function () use ($prompt, $files, $processedByIndex, $altTexts, $primaryIndex, $actor, &$createdFiles): array {
                /** @var Prompt $locked */
                $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
                $this->assertNotArchived($locked);
                $draftVersionId = $this->ensureDraftSnapshot($locked, $actor);

                $draft = $this->draftImages($locked->id);
                $this->assertRoomFor($draft->count(), count($files), 'images');

                $hasExistingPrimary = $draft->contains('is_primary', true);
                $targetPrimaryIndex = $primaryIndex ?? (! $hasExistingPrimary ? 0 : null);

                if ($targetPrimaryIndex !== null && $hasExistingPrimary) {
                    $this->clearDraftPrimary($locked->id);
                }

                $nextSort = $draft->isEmpty() ? 1 : ((int) $draft->max('sort_order')) + 1;
                $rows = [];

                foreach ($files as $index => $file) {
                    $rows[] = $this->createImageRow(
                        $locked,
                        $draftVersionId,
                        $processedByIndex[$index],
                        $this->safeOriginalFilename($file),
                        $altTexts[$index] ?? null,
                        $index === $targetPrimaryIndex,
                        $nextSort++,
                        $createdFiles,
                    );
                }

                return $rows;
            });
        } catch (\Throwable $exception) {
            $this->storage->deleteFiles($createdFiles);

            throw $exception;
        }

        $this->activityLogger->log(
            'prompts',
            'Multiple images uploaded',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_ids' => array_map(fn (PromptImage $image) => $image->id, $created),
                'count' => count($created),
            ],
            $actor,
            'images_uploaded',
        );

        return array_map(fn (PromptImage $image) => $image->fresh(), $created);
    }

    /**
     * Update editable image metadata (alt text).
     *
     * @param  array{alt_text?: string|null}  $data
     */
    public function update(Prompt $prompt, PromptImage $image, array $data, User $actor): PromptImage
    {
        $this->assertNotArchived($prompt);

        $updated = DB::transaction(function () use ($prompt, $image, $data, $actor): PromptImage {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
            $this->assertNotArchived($locked);
            $draftImage = $this->resolveDraftImage($locked, $image, $actor);

            $changed = [];

            if (array_key_exists('alt_text', $data) && $data['alt_text'] !== $draftImage->alt_text) {
                $draftImage->update(['alt_text' => $data['alt_text']]);
                $changed['alt_text'] = true;
            }

            if ($changed !== []) {
                $this->activityLogger->log(
                    'prompts',
                    'Alt text updated',
                    $locked,
                    [
                        'prompt_id' => $locked->id,
                        'image_id' => $draftImage->id,
                        'alt_text' => $draftImage->alt_text,
                    ],
                    $actor,
                    'image_alt_updated',
                );
            }

            return $draftImage->fresh();
        });

        return $updated;
    }

    /**
     * Make the given draft image the primary preview image.
     */
    public function setPrimary(Prompt $prompt, PromptImage $image, User $actor): PromptImage
    {
        $this->assertNotArchived($prompt);

        $updated = DB::transaction(function () use ($prompt, $image, $actor): PromptImage {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
            $this->assertNotArchived($locked);
            $draftImage = $this->resolveDraftImage($locked, $image, $actor);

            if (! $draftImage->is_primary) {
                $this->clearDraftPrimary($locked->id);
                $draftImage->update(['is_primary' => true]);
            }

            return $draftImage->fresh();
        });

        $this->activityLogger->log(
            'prompts',
            'Primary image changed',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_id' => $updated->id,
            ],
            $actor,
            'image_primary_changed',
        );

        return $updated;
    }

    /**
     * Replace an image's files while preserving ordering, primary
     * status, and (unless overridden) alt text. Old files are removed
     * only once no row references them any more.
     *
     * @param  array{alt_text?: string|null}  $data
     */
    public function replace(Prompt $prompt, PromptImage $image, UploadedFile $file, array $data, User $actor): PromptImage
    {
        $this->assertNotArchived($prompt);

        $processed = $this->processing->process($file);
        $createdFiles = [];
        $obsoleteFiles = [];

        try {
            $updated = DB::transaction(function () use ($prompt, $image, $processed, $data, $actor, $file, &$createdFiles, &$obsoleteFiles): PromptImage {
                /** @var Prompt $locked */
                $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
                $this->assertNotArchived($locked);
                $draftImage = $this->resolveDraftImage($locked, $image, $actor);

                $obsoleteFiles = $this->fileReferencesOf($draftImage);
                $written = $this->storeProcessedFiles($locked->id, $processed, $createdFiles);

                $draftImage->update([
                    'disk' => $written['preview_disk'],
                    'path' => $written['preview_path'],
                    'original_disk' => $written['original_disk'],
                    'original_path' => $written['original_path'],
                    'thumbnail_disk' => $written['thumbnail_disk'],
                    'thumbnail_path' => $written['thumbnail_path'],
                    'original_filename' => $this->safeOriginalFilename($file),
                    'mime_type' => $processed['mime_type'],
                    'file_size' => strlen($processed['preview_bytes']),
                    'width' => $processed['width'],
                    'height' => $processed['height'],
                    'preview_width' => $processed['preview_width'],
                    'preview_height' => $processed['preview_height'],
                    'alt_text' => array_key_exists('alt_text', $data) ? $data['alt_text'] : $draftImage->alt_text,
                    'processing_status' => self::STATUS_READY,
                ]);

                return $draftImage->fresh();
            });
        } catch (\Throwable $exception) {
            $this->storage->deleteFiles($createdFiles);

            throw $exception;
        }

        $this->storage->deleteUnreferencedFiles($obsoleteFiles);

        $this->activityLogger->log(
            'prompts',
            'Image replaced',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_id' => $updated->id,
                'alt_text' => $updated->alt_text,
                'width' => $updated->width,
                'height' => $updated->height,
            ],
            $actor,
            'image_replaced',
        );

        return $updated;
    }

    /**
     * Delete a draft image. Deleting the primary promotes the next
     * image by sort order, then ID. Published/historical files that
     * are still referenced are never removed.
     */
    public function delete(Prompt $prompt, PromptImage $image, User $actor): void
    {
        $this->assertNotArchived($prompt);

        $obsoleteFiles = [];
        $deletedImageId = null;

        DB::transaction(function () use ($prompt, $image, $actor, &$obsoleteFiles, &$deletedImageId): void {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
            $this->assertNotArchived($locked);
            $draftImage = $this->resolveDraftImage($locked, $image, $actor);

            $obsoleteFiles = $this->fileReferencesOf($draftImage);
            $wasPrimary = (bool) $draftImage->is_primary;
            $deletedImageId = $draftImage->id;

            $draftImage->delete();

            if ($wasPrimary) {
                $next = $this->draftImages($locked->id)->first();

                if ($next instanceof PromptImage) {
                    $next->update(['is_primary' => true]);
                }
            }
        });

        $this->storage->deleteUnreferencedFiles($obsoleteFiles);

        $this->activityLogger->log(
            'prompts',
            'Image deleted',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_id' => $deletedImageId,
            ],
            $actor,
            'image_deleted',
        );
    }

    /**
     * Reorder the draft image set. The payload must list every draft
     * image exactly once; the primary image is never changed here.
     *
     * @param  list<int>  $imageIds
     * @return list<PromptImage>
     */
    public function reorder(Prompt $prompt, array $imageIds, User $actor): array
    {
        $this->assertNotArchived($prompt);

        $ordered = DB::transaction(function () use ($prompt, $imageIds, $actor): array {
            /** @var Prompt $locked */
            $locked = Prompt::query()->whereKey($prompt->id)->lockForUpdate()->firstOrFail();
            $this->assertNotArchived($locked);
            $this->ensureDraftSnapshot($locked, $actor);

            $draft = $this->draftImages($locked->id);
            $draftIds = $draft->pluck('id')->map(fn ($id) => (int) $id)->all();

            $unrelated = array_values(array_diff($imageIds, $draftIds));
            $missing = array_values(array_diff($draftIds, $imageIds));

            if ($unrelated !== [] || $missing !== []) {
                throw ValidationException::withMessages([
                    'image_ids' => 'Image order must include every image of this prompt exactly once.',
                ]);
            }

            foreach ($imageIds as $position => $imageId) {
                PromptImage::query()
                    ->whereKey($imageId)
                    ->where('prompt_id', $locked->id)
                    ->update(['sort_order' => $position + 1]);
            }

            return $this->draftImages($locked->id)->all();
        });

        $this->activityLogger->log(
            'prompts',
            'Image reordered',
            $prompt,
            [
                'prompt_id' => $prompt->id,
                'image_ids' => $imageIds,
            ],
            $actor,
            'images_reordered',
        );

        return $ordered;
    }

    /**
     * Publishing gate for images. Must run inside the publish
     * transaction with the prompt row locked.
     *
     * A first-time publish requires at least one ready draft image
     * with exactly one primary and an accessible preview file.
     * Prompts published before Phase 4.3 (no images at all, already
     * published once) are grandfathered so legacy Neon records keep
     * publishing; re-publishing a 4.3-era prompt without image edits
     * simply carries the live set forward.
     */
    public function assertPublishableImages(Prompt $locked): void
    {
        $alreadyPublished = $locked->published_version_id !== null;
        $draft = $this->draftImages($locked->id);

        if ($draft->isEmpty()) {
            if ($alreadyPublished) {
                return;
            }

            throw ValidationException::withMessages([
                'images' => 'At least one preview image is required before publishing.',
            ]);
        }

        $primaryCount = $draft->where('is_primary', true)->count();

        if ($primaryCount !== 1) {
            throw ValidationException::withMessages([
                'images' => 'Exactly one primary preview image is required before publishing.',
            ]);
        }

        foreach ($draft as $image) {
            if ($image->processing_status !== self::STATUS_READY
                || $image->path === null || $image->path === ''
                || ! $this->storage->exists((string) $image->disk, (string) $image->path)
                || ! in_array($image->mime_type, ['image/jpeg', 'image/png', 'image/webp'], true)) {
                throw ValidationException::withMessages([
                    'images' => 'One or more preview images are missing or failed processing. Re-upload the affected images before publishing.',
                ]);
            }
        }
    }

    /**
     * Promote the draft image set to published inside the publish
     * transaction (prompt row already locked, prompt row already
     * updated with the new published_version_id).
     *
     * Draft previews stored on the private disk are copied to the
     * public preview paths; rows already pointing at public assets
     * (snapshot clones of the live set) keep their paths. When no
     * draft edits exist, the live set is cloned forward onto the new
     * version so historical rows stay intact. Obsolete private draft
     * files are returned for post-commit reference-counted cleanup.
     *
     * @param  list<array{0: string, 1: string}>  $createdFiles  Appended with files created here (rollback cleanup).
     * @param  list<array{0: ?string, 1: ?string}>  $obsoleteFiles  Appended with superseded draft files.
     */
    public function promoteForPublish(Prompt $locked, PromptVersion $draftVersion, int $previousPublishedVersionId, array &$createdFiles, array &$obsoleteFiles): void
    {
        $draft = $this->draftImages($locked->id);

        if ($draft->isEmpty()) {
            if ($previousPublishedVersionId > 0 && $previousPublishedVersionId !== (int) $draftVersion->id) {
                foreach ($this->publishedImagesForVersion((int) $locked->id, $previousPublishedVersionId) as $live) {
                    $this->cloneImageRow($live, (int) $locked->id, (int) $draftVersion->id, self::VISIBILITY_PUBLISHED);
                }
            }

            return;
        }

        $previewDisk = $this->storage->previewDisk();

        foreach ($draft as $image) {
            $updates = [
                'visibility' => self::VISIBILITY_PUBLISHED,
                'prompt_version_id' => (int) $draftVersion->id,
            ];

            $needsPublicCopy = $image->disk !== $previewDisk
                || str_starts_with((string) $image->path, "uploads/prompts/{$locked->id}/drafts/");

            // Scheduled assets stay private. The catalog route checks the release time on every request.
            if ($needsPublicCopy && ! $locked->published_at?->isFuture()) {
                $basename = basename((string) $image->path);
                $newPreviewPath = $this->storage->previewPath((int) $locked->id, $basename);

                if (! $this->storage->copy((string) $image->disk, (string) $image->path, $previewDisk, $newPreviewPath)) {
                    throw new RuntimeException('A published preview image could not be prepared.');
                }

                $createdFiles[] = [$previewDisk, $newPreviewPath];
                $obsoleteFiles[] = [$image->disk, $image->path];
                $updates['disk'] = $previewDisk;
                $updates['path'] = $newPreviewPath;

                if ($image->thumbnail_path !== null && $image->thumbnail_path !== '') {
                    $newThumbnailPath = $this->storage->thumbnailPath((int) $locked->id, basename((string) $image->thumbnail_path));

                    if (! $this->storage->copy((string) $image->thumbnail_disk, (string) $image->thumbnail_path, $previewDisk, $newThumbnailPath)) {
                        throw new RuntimeException('A published thumbnail image could not be prepared.');
                    }

                    $createdFiles[] = [$previewDisk, $newThumbnailPath];
                    $obsoleteFiles[] = [$image->thumbnail_disk, $image->thumbnail_path];
                    $updates['thumbnail_disk'] = $previewDisk;
                    $updates['thumbnail_path'] = $newThumbnailPath;
                }
            }

            $image->update($updates);
        }
    }

    /**
     * Physically copy the source prompt's image assets onto the
     * duplicated prompt. Must run inside the duplicate transaction;
     * created files are tracked by the caller for rollback cleanup.
     *
     * @param  list<array{0: string, 1: string}>  $createdFiles
     */
    public function duplicateImages(Prompt $source, Prompt $copy, PromptVersion $copyVersion, ?PromptVersion $usedVersion, array &$createdFiles): void
    {
        $sourceSet = new Collection;

        if ($usedVersion instanceof PromptVersion
            && $source->published_version_id !== null
            && (int) $usedVersion->id === (int) $source->published_version_id) {
            $sourceSet = $this->publishedImagesForVersion((int) $source->id, (int) $usedVersion->id);
        } elseif ($usedVersion instanceof PromptVersion) {
            $sourceSet = $this->draftImages((int) $source->id);
        }

        if ($sourceSet->isEmpty()) {
            $sourceSet = $this->effectiveImages($source);
        }

        foreach ($sourceSet as $sourceImage) {
            $uuid = (string) Str::uuid();
            $attributes = [
                'prompt_id' => $copy->id,
                'prompt_version_id' => $copyVersion->id,
                'visibility' => self::VISIBILITY_DRAFT,
                'processing_status' => $sourceImage->processing_status ?: self::STATUS_READY,
                'original_filename' => $sourceImage->original_filename,
                'mime_type' => $sourceImage->mime_type,
                'file_size' => $sourceImage->file_size,
                'width' => $sourceImage->width,
                'height' => $sourceImage->height,
                'preview_width' => $sourceImage->preview_width,
                'preview_height' => $sourceImage->preview_height,
                'alt_text' => $sourceImage->alt_text,
                'is_primary' => (bool) $sourceImage->is_primary,
                'sort_order' => (int) $sourceImage->sort_order,
            ];

            $preview = $this->copyAsset(
                $sourceImage->disk,
                $sourceImage->path,
                $this->storage->privateDisk(),
                $this->storage->draftPreviewPath((int) $copy->id, $uuid.'.webp'),
                $createdFiles,
            );
            $attributes['disk'] = $preview[0];
            $attributes['path'] = $preview[1];

            $thumbnail = $this->copyAsset(
                $sourceImage->thumbnail_disk,
                $sourceImage->thumbnail_path,
                $this->storage->privateDisk(),
                $this->storage->draftThumbnailPath((int) $copy->id, $uuid.'.webp'),
                $createdFiles,
            );
            $attributes['thumbnail_disk'] = $thumbnail[0];
            $attributes['thumbnail_path'] = $thumbnail[1];

            $extension = $sourceImage->original_path !== null && $sourceImage->original_path !== ''
                ? pathinfo((string) $sourceImage->original_path, PATHINFO_EXTENSION)
                : 'webp';
            $original = $this->copyAsset(
                $sourceImage->original_disk,
                $sourceImage->original_path,
                $this->storage->privateDisk(),
                $this->storage->originalPath((int) $copy->id, $uuid.'.'.($extension !== '' ? $extension : 'webp')),
                $createdFiles,
            );
            $attributes['original_disk'] = $original[0];
            $attributes['original_path'] = $original[1];

            PromptImage::create($attributes);
        }
    }

    /**
     * Replace the draft image set with the published set of a
     * historical version (used when restoring a version). Must run
     * inside the restore transaction; superseded draft files are
     * returned for post-commit reference-counted cleanup.
     *
     * @param  list<array{0: ?string, 1: ?string}>  $obsoleteFiles
     */
    public function replaceDraftSetWithVersionImages(Prompt $prompt, PromptVersion $historical, int $newDraftVersionId, array &$obsoleteFiles): void
    {
        foreach ($this->draftImages((int) $prompt->id) as $draftImage) {
            $obsoleteFiles = array_merge($obsoleteFiles, $this->fileReferencesOf($draftImage));
            $draftImage->delete();
        }

        foreach ($this->publishedImagesForVersion((int) $prompt->id, (int) $historical->id) as $published) {
            $this->cloneImageRow($published, (int) $prompt->id, $newDraftVersionId, self::VISIBILITY_DRAFT);
        }
    }

    /**
     * Ensure a draft image set exists for a published prompt by
     * snapshotting the live set (and, when needed, branching a new
     * draft version first, mirroring metadata edits). Must be called
     * with the prompt row locked. Returns the draft version ID.
     */
    private function ensureDraftSnapshot(Prompt $locked, User $actor): ?int
    {
        $draftVersionId = $locked->draft_version_id !== null ? (int) $locked->draft_version_id : null;

        if ($this->draftImages((int) $locked->id)->isNotEmpty()) {
            return $draftVersionId;
        }

        $published = $this->currentPublishedImages($locked);

        if ($published->isEmpty()) {
            return $draftVersionId;
        }

        if ($locked->published_version_id !== null
            && ($draftVersionId === null || $draftVersionId === (int) $locked->published_version_id)) {
            $publishedVersionId = (int) $locked->published_version_id;
            $base = PromptVersion::query()->whereKey($publishedVersionId)->first();

            if ($base instanceof PromptVersion) {
                $settings = is_array($base->settings) ? $base->settings : [];
                unset($settings['pending_metadata']);

                $nextNumber = ((int) PromptVersion::query()
                    ->where('prompt_id', $locked->id)
                    ->max('version_number')) + 1;

                $newDraft = PromptVersion::create([
                    'prompt_id' => $locked->id,
                    'version_number' => $nextNumber,
                    'template_content' => $base->template_content,
                    'negative_prompt' => $base->negative_prompt,
                    'customization_schema' => $base->customization_schema,
                    'settings' => $settings === [] ? null : $settings,
                    'change_notes' => 'Draft revision for image edits.',
                    'created_by' => $actor->id,
                ]);

                $locked->update(['draft_version_id' => $newDraft->id]);
                $draftVersionId = (int) $newDraft->id;
            }
        }

        foreach ($published as $live) {
            $this->cloneImageRow($live, (int) $locked->id, $draftVersionId, self::VISIBILITY_DRAFT);
        }

        return $draftVersionId;
    }

    /**
     * Resolve the draft row an admin mutation targets. When the
     * client still holds a live-set image ID (list loaded before any
     * draft edit), the matching snapshot clone is used.
     */
    private function resolveDraftImage(Prompt $locked, PromptImage $image, User $actor): PromptImage
    {
        if ((int) $image->prompt_id !== (int) $locked->id) {
            abort(404, 'Image not found for this prompt.');
        }

        $inDraftSet = PromptImage::query()
            ->whereKey($image->id)
            ->where('prompt_id', $locked->id)
            ->where('visibility', self::VISIBILITY_DRAFT)
            ->first();

        if ($inDraftSet instanceof PromptImage) {
            return $inDraftSet;
        }

        $position = $this->currentPublishedImages($locked)
            ->search(fn (PromptImage $candidate) => (int) $candidate->id === (int) $image->id);

        if ($position === false) {
            abort(404, 'Image not found for this prompt.');
        }

        $this->ensureDraftSnapshot($locked, $actor);
        $clone = $this->draftImages((int) $locked->id)->get($position);

        if (! $clone instanceof PromptImage) {
            abort(404, 'Image not found for this prompt.');
        }

        return $clone;
    }

    /**
     * @param  array<string, mixed>  $processed
     * @param  list<array{0: string, 1: string}>  $createdFiles
     */
    private function createImageRow(
        Prompt $locked,
        ?int $draftVersionId,
        array $processed,
        ?string $originalFilename,
        ?string $altText,
        bool $isPrimary,
        int $sortOrder,
        array &$createdFiles,
    ): PromptImage {
        if ($isPrimary) {
            $this->clearDraftPrimary((int) $locked->id);
        }

        $written = $this->storeProcessedFiles((int) $locked->id, $processed, $createdFiles);

        return PromptImage::create([
            'prompt_id' => $locked->id,
            'prompt_version_id' => $draftVersionId,
            'visibility' => self::VISIBILITY_DRAFT,
            'processing_status' => self::STATUS_READY,
            'disk' => $written['preview_disk'],
            'path' => $written['preview_path'],
            'original_disk' => $written['original_disk'],
            'original_path' => $written['original_path'],
            'thumbnail_disk' => $written['thumbnail_disk'],
            'thumbnail_path' => $written['thumbnail_path'],
            'original_filename' => $originalFilename,
            'mime_type' => $processed['mime_type'],
            'file_size' => strlen($processed['preview_bytes']),
            'width' => $processed['width'],
            'height' => $processed['height'],
            'preview_width' => $processed['preview_width'],
            'preview_height' => $processed['preview_height'],
            'alt_text' => $altText,
            'is_primary' => $isPrimary,
            'sort_order' => $sortOrder,
        ]);
    }

    /**
     * Store original (private), preview, and thumbnail (private draft
     * locations) for one processed upload.
     *
     * @param  array<string, mixed>  $processed
     * @param  list<array{0: string, 1: string}>  $createdFiles
     * @return array{preview_disk: string, preview_path: string, original_disk: string, original_path: string, thumbnail_disk: string, thumbnail_path: string}
     */
    private function storeProcessedFiles(int $promptId, array $processed, array &$createdFiles): array
    {
        $uuid = (string) Str::uuid();
        $privateDisk = $this->storage->privateDisk();

        $originalPath = $this->storage->originalPath($promptId, $uuid.'.'.$processed['extension']);
        $previewPath = $this->storage->draftPreviewPath($promptId, $uuid.'.webp');
        $thumbnailPath = $this->storage->draftThumbnailPath($promptId, $uuid.'.webp');

        $writes = [
            [$privateDisk, $originalPath, $processed['original_bytes']],
            [$privateDisk, $previewPath, $processed['preview_bytes']],
            [$privateDisk, $thumbnailPath, $processed['thumbnail_bytes']],
        ];

        foreach ($writes as [$disk, $path, $bytes]) {
            if (! $this->storage->put($disk, $path, $bytes)) {
                throw new RuntimeException('The image could not be stored. Please try again.');
            }

            $createdFiles[] = [$disk, $path];
        }

        return [
            'preview_disk' => $privateDisk,
            'preview_path' => $previewPath,
            'original_disk' => $privateDisk,
            'original_path' => $originalPath,
            'thumbnail_disk' => $privateDisk,
            'thumbnail_path' => $thumbnailPath,
        ];
    }

    private function cloneImageRow(PromptImage $source, int $promptId, ?int $versionId, string $visibility): PromptImage
    {
        return PromptImage::create([
            'prompt_id' => $promptId,
            'prompt_version_id' => $versionId,
            'visibility' => $visibility,
            'processing_status' => $source->processing_status ?: self::STATUS_READY,
            'disk' => $source->disk,
            'path' => $source->path,
            'original_disk' => $source->original_disk,
            'original_path' => $source->original_path,
            'thumbnail_disk' => $source->thumbnail_disk,
            'thumbnail_path' => $source->thumbnail_path,
            'original_filename' => $source->original_filename,
            'mime_type' => $source->mime_type,
            'file_size' => $source->file_size,
            'width' => $source->width,
            'height' => $source->height,
            'preview_width' => $source->preview_width,
            'preview_height' => $source->preview_height,
            'alt_text' => $source->alt_text,
            'is_primary' => (bool) $source->is_primary,
            'sort_order' => (int) $source->sort_order,
        ]);
    }

    /**
     * Copy one asset to a new location. Legacy rows whose files do
     * not exist (for example factory fixtures) keep their shared
     * reference instead of failing the whole duplication; reference
     * counted deletion still protects the shared file.
     *
     * @param  list<array{0: string, 1: string}>  $createdFiles
     * @return array{0: ?string, 1: ?string}
     */
    private function copyAsset(?string $fromDisk, ?string $fromPath, string $toDisk, string $toPath, array &$createdFiles): array
    {
        if ($fromPath === null || $fromPath === '' || $fromDisk === null || $fromDisk === '') {
            return [$fromDisk, $fromPath];
        }

        if (! $this->storage->exists($fromDisk, $fromPath)) {
            return [$fromDisk, $fromPath];
        }

        if (! $this->storage->copy($fromDisk, $fromPath, $toDisk, $toPath)) {
            throw new RuntimeException('A duplicated image asset could not be prepared.');
        }

        $createdFiles[] = [$toDisk, $toPath];

        return [$toDisk, $toPath];
    }

    /**
     * @return list<array{0: ?string, 1: ?string}>
     */
    private function fileReferencesOf(PromptImage $image): array
    {
        return [
            [$image->disk, $image->path],
            [$image->thumbnail_disk, $image->thumbnail_path],
            [$image->original_disk, $image->original_path],
        ];
    }

    private function clearDraftPrimary(int $promptId): void
    {
        PromptImage::query()
            ->where('prompt_id', $promptId)
            ->where('visibility', self::VISIBILITY_DRAFT)
            ->where('is_primary', true)
            ->update(['is_primary' => false]);
    }

    private function assertRoomFor(int $existingCount, int $incomingCount, string $field): void
    {
        $maxCount = (int) config('prompt-images.max_count', 10);

        if ($existingCount + $incomingCount > $maxCount) {
            throw ValidationException::withMessages([
                $field => "A prompt can have at most {$maxCount} preview images.",
            ]);
        }
    }

    private function assertNotArchived(Prompt $prompt): void
    {
        if ($prompt->status === PromptStatus::Archived) {
            throw new PromptConflictException(
                'Images cannot be changed on an archived prompt. Restore it to draft first.',
                'INVALID_STATE_TRANSITION',
            );
        }
    }

    private function nextSortOrder(Collection $draft): int
    {
        return $draft->isEmpty() ? 1 : ((int) $draft->max('sort_order')) + 1;
    }

    /**
     * The client-supplied file name is stored as inert metadata only;
     * the stored name is always generated. Control characters and
     * directory separators are removed.
     */
    private function safeOriginalFilename(UploadedFile $file): ?string
    {
        $name = basename((string) $file->getClientOriginalName());
        $name = preg_replace('/[\x00-\x1F\x7F]/', '', $name) ?? '';

        return $name === '' ? null : Str::limit($name, 255, '');
    }
}
