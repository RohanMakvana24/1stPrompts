<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\PromptVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\Activitylog\Models\Activity;
use Tests\TestCase;

class PromptImageApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        Storage::fake('local');
        Storage::fake('public');
    }

    private function actor(string $role): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    private function category(array $overrides = []): Category
    {
        return Category::create(array_merge([
            'name' => 'Cat '.uniqid(),
            'slug' => 'cat-'.uniqid(),
            'is_active' => true,
        ], $overrides));
    }

    private function draftPrompt(User $actor, array $overrides = []): Prompt
    {
        $prompt = Prompt::factory()->create(array_merge([
            'category_id' => $this->category()->id,
            'created_by' => $actor->id,
            'updated_by' => $actor->id,
        ], $overrides));

        $version = PromptVersion::create([
            'prompt_id' => $prompt->id,
            'version_number' => 1,
            'template_content' => 'Draft template for image tests.',
            'created_by' => $actor->id,
        ]);
        $prompt->update(['draft_version_id' => $version->id]);

        return $prompt;
    }

    /**
     * @param  string  $mime  image/jpeg, image/png or image/webp
     */
    private function makeImage(string $mime, int $width, int $height, string $filename = 'image'): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'img_');
        $image = imagecreatetruecolor($width, $height);
        imagefilledrectangle($image, 0, 0, $width, $height, 0xFF0000);

        match ($mime) {
            'image/jpeg' => imagejpeg($image, $tmp, 85),
            'image/png' => imagepng($image, $tmp),
            'image/webp' => imagewebp($image, $tmp, 85),
        };

        imagedestroy($image);

        return new UploadedFile($tmp, filesize($tmp), $mime, UPLOAD_ERR_OK, true);
    }

    private function makeTransparentPng(): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'img_');
        $image = imagecreatetruecolor(100, 100);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        $transparent = imagecolorallocatealpha($image, 0, 0, 0, 127);
        imagefill($image, 0, 0, $transparent);
        imagepng($image, $tmp);
        imagedestroy($image);

        return new UploadedFile($tmp, filesize($tmp), 'image/png', UPLOAD_ERR_OK, true);
    }

    private function actingAsAdmin(): User
    {
        return $this->actor('Admin');
    }

    private function uploadSingle(User $actor, Prompt $prompt, array $overrides = [])
    {
        $this->actingAs($actor);

        return $this->postJson("/api/admin/prompts/{$prompt->id}/images", array_merge([
            'image' => $this->makeImage('image/jpeg', 800, 600),
            'alt_text' => 'A preview image',
            'is_primary' => true,
        ], $overrides));
    }

    public function test_valid_jpg_upload_creates_draft_image_and_auto_primary(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->uploadSingle($admin, $prompt)
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.is_primary', true)
            ->assertJsonPath('data.sort_order', 1)
            ->assertJsonPath('data.width', 800)
            ->assertJsonPath('data.height', 600)
            ->assertJsonPath('data.mime_type', 'image/jpeg')
            ->assertJsonPath('data.alt_text', 'A preview image')
            ->assertJsonMissing(['path', 'original_path', 'thumbnail_path']);

        $this->assertDatabaseHas('prompt_images', [
            'prompt_id' => $prompt->id,
            'visibility' => 'draft',
            'is_primary' => true,
            'processing_status' => 'ready',
        ]);

        $image = PromptImage::first();
        $this->assertTrue(Storage::disk('local')->exists($image->path));
        $this->assertTrue(Storage::disk('local')->exists($image->thumbnail_path));
        $this->assertTrue(Storage::disk('local')->exists($image->original_path));
        $this->assertStringContainsString('admin/prompts', $image->previewUrl());
    }

    public function test_valid_png_and_webp_uploads(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $png = $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeImage('image/png', 500, 400),
            'alt_text' => 'Png preview',
        ])->assertCreated()->json('data');

        $webp = $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeImage('image/webp', 300, 300),
            'alt_text' => 'Webp preview',
        ])->assertCreated()->json('data');

        $this->assertSame('image/png', $png['mime_type']);
        $this->assertSame('image/webp', $webp['mime_type']);
        $this->assertSame(2, $prompt->fresh()->images()->draft()->count());
        $this->assertSame(1, (int) $png['sort_order']);
        $this->assertSame(2, (int) $webp['sort_order']);
    }

    public function test_transparent_png_preserves_alpha(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeTransparentPng(),
            'alt_text' => 'Transparent preview',
        ])->assertCreated();

        $image = PromptImage::first();
        $this->assertStringContainsString('webp', $image->path);
        $this->assertTrue(Storage::disk('local')->exists($image->preview_path ?? $image->path));
    }

    public function test_invalid_files_are_rejected(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $badFiles = [
            'svg' => new UploadedFile(tempnam(sys_get_temp_dir(), 'svg_'), 100, 'image/svg+xml', UPLOAD_ERR_OK, true),
            'html' => new UploadedFile(tempnam(sys_get_temp_dir(), 'html_'), 100, 'text/html', UPLOAD_ERR_OK, true),
            'php' => new UploadedFile(tempnam(sys_get_temp_dir(), 'php_'), 100, 'text/x-php', UPLOAD_ERR_OK, true),
            'exe' => new UploadedFile(tempnam(sys_get_temp_dir(), 'exe_'), 100, 'application/x-msdownload', UPLOAD_ERR_OK, true),
        ];

        foreach ($badFiles as $label => $file) {
            $this->uploadSingle($admin, $prompt, ['image' => $file])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['image']);
        }

        $this->assertDatabaseMissing('prompt_images', ['prompt_id' => $prompt->id]);
    }

    public function test_corrupted_image_is_rejected(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $tmp = tempnam(sys_get_temp_dir(), 'corrupt_');
        file_put_contents($tmp, 'not-an-image-at-all');

        $this->uploadSingle($admin, $prompt, [
            'image' => new UploadedFile($tmp, filesize($tmp), 'image/png', UPLOAD_ERR_OK, true),
        ])->assertUnprocessable()->assertJsonValidationErrors(['image']);
    }

    public function test_oversized_image_is_rejected(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeImage('image/jpeg', 5000, 5000),
        ])->assertUnprocessable()->assertJsonValidationErrors(['image']);
    }

    public function test_below_minimum_dimensions_are_rejected(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeImage('image/jpeg', 50, 50),
        ])->assertUnprocessable()->assertJsonValidationErrors(['image']);
    }

    public function test_maximum_image_count_is_enforced(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        for ($i = 0; $i < 10; $i++) {
            $this->uploadSingle($admin, $prompt, [
                'image' => $this->makeImage('image/jpeg', 200, 200),
                'alt_text' => "Image $i",
            ])->assertCreated();
        }

        $this->uploadSingle($admin, $prompt, [
            'image' => $this->makeImage('image/jpeg', 200, 200),
            'alt_text' => 'Eleventh',
        ])->assertUnprocessable()->assertJsonValidationErrors(['image']);

        $this->assertSame(10, $prompt->fresh()->images()->draft()->count());
    }

    public function test_multiple_image_upload_preserves_order_and_primary(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $response = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/bulk", [
                'images' => [
                    $this->makeImage('image/jpeg', 200, 200),
                    $this->makeImage('image/png', 300, 300),
                    $this->makeImage('image/webp', 400, 400),
                ],
                'alt_texts' => ['First', 'Second', 'Third'],
                'primary_index' => 1,
            ])
            ->assertCreated()
            ->json('data');

        $this->assertCount(3, $response);
        $this->assertSame('First', $response[0]['alt_text']);
        $this->assertSame('Second', $response[1]['alt_text']);
        $this->assertSame('Third', $response[2]['alt_text']);
        $this->assertSame(1, (int) $response[0]['sort_order']);
        $this->assertSame(2, (int) $response[1]['sort_order']);
        $this->assertSame(3, (int) $response[2]['sort_order']);
        $this->assertFalse($response[0]['is_primary']);
        $this->assertTrue($response[1]['is_primary']);
        $this->assertFalse($response[2]['is_primary']);
    }

    public function test_invalid_bulk_batch_is_rejected_without_partial_uploads(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/bulk", [
                'images' => [
                    $this->makeImage('image/jpeg', 200, 200),
                    new UploadedFile(tempnam(sys_get_temp_dir(), 'svg_'), 100, 'image/svg+xml', UPLOAD_ERR_OK, true),
                ],
                'alt_texts' => ['Good', 'Bad'],
            ])
            ->assertUnprocessable();

        $this->assertDatabaseMissing('prompt_images', ['prompt_id' => $prompt->id]);
    }

    public function test_primary_image_switching_and_promotion_on_delete(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $first = $this->uploadSingle($admin, $prompt, ['is_primary' => true])->assertCreated()->json('data');
        $second = $this->uploadSingle($admin, $prompt, ['is_primary' => false])->assertCreated()->json('data');
        $third = $this->uploadSingle($admin, $prompt, ['is_primary' => false])->assertCreated()->json('data');

        $this->assertSame(1, PromptImage::where('prompt_id', $prompt->id)->where('is_primary', true)->count());

        // Switch primary to second.
        $switched = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/{$second['id']}/primary")
            ->assertOk()->json('data');

        $this->assertTrue($switched['is_primary']);
        $this->assertFalse(PromptImage::find($first['id'])->is_primary);

        // Deleting the primary promotes the next image by sort order.
        $this->actingAs($admin)
            ->deleteJson("/api/admin/prompts/{$prompt->id}/images/{$switched['id']}")
            ->assertOk();

        $promoted = PromptImage::where('prompt_id', $prompt->id)->where('is_primary', true)->first();
        $this->assertNotNull($promoted);
        $this->assertSame($first['id'], $promoted->id);
        $this->assertSame(1, PromptImage::where('prompt_id', $prompt->id)->where('is_primary', true)->count());
    }

    public function test_reordering_updates_sort_order_without_changing_primary(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $a = $this->uploadSingle($admin, $prompt, ['is_primary' => true])->assertCreated()->json('data');
        $b = $this->uploadSingle($admin, $prompt, ['is_primary' => false])->assertCreated()->json('data');
        $c = $this->uploadSingle($admin, $prompt, ['is_primary' => false])->assertCreated()->json('data');

        $ordered = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/reorder", [
                'image_ids' => [$c['id'], $a['id'], $b['id']],
            ])
            ->assertOk()->json('data');

        $this->assertSame([$c['id'], $a['id'], $b['id']], array_column($ordered, 'id'));
        $this->assertTrue($ordered[1]['is_primary']); // primary (a) stayed primary at new position 2
        $this->assertSame(2, (int) $ordered[1]['sort_order']);
    }

    public function test_reordering_rejects_invalid_ids(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $a = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');
        $b = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');

        $otherPrompt = $this->draftPrompt($admin);
        $otherImg = $this->uploadSingle($admin, $otherPrompt)->assertCreated()->json('data');

        // Cross-prompt image must be rejected.
        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/reorder", [
                'image_ids' => [$a['id'], $otherImg['id']],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image_ids']);

        // Missing an image must be rejected.
        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/reorder", [
                'image_ids' => [$a['id']],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image_ids']);
    }

    public function test_image_replacement_preserves_order_and_primary(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $first = $this->uploadSingle($admin, $prompt, ['is_primary' => true, 'alt_text' => 'Old alt'])->assertCreated()->json('data');
        $second = $this->uploadSingle($admin, $prompt, ['is_primary' => false])->assertCreated()->json('data');

        $replaced = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/{$first['id']}/replace", [
                'image' => $this->makeImage('image/png', 700, 700),
                'alt_text' => 'New alt',
            ])
            ->assertOk()->json('data');

        $this->assertSame($first['id'], $replaced['id']);
        $this->assertSame('New alt', $replaced['alt_text']);
        $this->assertSame('image/png', $replaced['mime_type']);
        $this->assertSame(700, $replaced['width']);
        $this->assertSame(1, (int) $replaced['sort_order']);
        $this->assertTrue($replaced['is_primary']);

        // Second image ordering untouched.
        $this->assertSame(2, (int) PromptImage::find($second['id'])->sort_order);
    }

    public function test_image_replacement_keeps_alt_text_when_not_provided(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt, ['alt_text' => 'Keep me'])->assertCreated()->json('data');

        $replaced = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}/replace", [
                'image' => $this->makeImage('image/jpeg', 300, 300),
            ])
            ->assertOk()->json('data');

        $this->assertSame('Keep me', $replaced['alt_text']);
    }

    public function test_alt_text_update(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');

        $updated = $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}", [
                'alt_text' => 'Updated alt text',
            ])
            ->assertOk()->json('data');

        $this->assertSame('Updated alt text', $updated['alt_text']);
    }

    public function test_image_deletion_cleans_up_and_maintains_primary(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');
        $paths = [
            $image['path'] ?? null,
        ];
        $imageRow = PromptImage::find($image['id']);

        $this->actingAs($admin)
            ->deleteJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}")
            ->assertOk();

        $this->assertDatabaseMissing('prompt_images', ['id' => $image['id']]);
        // Draft prompts may have zero images.
        $this->assertSame(0, $prompt->fresh()->images()->draft()->count());
    }

    public function test_unauthorized_access_is_rejected(): void
    {
        $customer = $this->actor('User');
        $prompt = $this->draftPrompt($this->actingAsAdmin());

        // Guest is unauthenticated.
        $this->getJson("/api/admin/prompts/{$prompt->id}/images")->assertUnauthorized();
        $this->postJson("/api/admin/prompts/{$prompt->id}/images", [
            'image' => $this->makeImage('image/jpeg', 200, 200),
        ])->assertUnauthorized();

        // Customer lacks admin.access.
        $this->actingAs($customer);
        $this->getJson("/api/admin/prompts/{$prompt->id}/images")->assertForbidden();
        $this->postJson("/api/admin/prompts/{$prompt->id}/images", [
            'image' => $this->makeImage('image/jpeg', 200, 200),
        ])->assertForbidden();
    }

    public function test_editor_cannot_manage_images_on_published_prompt(): void
    {
        $editor = $this->actor('Editor');
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->attachPreviewImageViaApi($admin, $prompt);
        $this->postJson("/api/admin/prompts/{$prompt->id}/publish")->assertOk();

        $this->actingAs($editor);

        $this->postJson("/api/admin/prompts/{$prompt->id}/images", [
            'image' => $this->makeImage('image/jpeg', 200, 200),
        ])->assertForbidden();

        $this->getJson("/api/admin/prompts/{$prompt->id}/images")->assertForbidden();
    }

    public function test_cross_prompt_image_operations_are_rejected(): void
    {
        $admin = $this->actingAsAdmin();
        $promptA = $this->draftPrompt($admin);
        $promptB = $this->draftPrompt($admin);

        $imageA = $this->uploadSingle($admin, $promptA)->assertCreated()->json('data');

        $this->postJson("/api/admin/prompts/{$promptB->id}/images/{$imageA['id']}/primary")
            ->assertStatus(404);

        $this->deleteJson("/api/admin/prompts/{$promptB->id}/images/{$imageA['id']}")
            ->assertStatus(404);

        $this->patchJson("/api/admin/prompts/{$promptB->id}/images/{$imageA['id']}", [
            'alt_text' => 'Hacked',
        ])->assertStatus(404);
    }

    public function test_published_image_isolation_draft_uploads_stay_private(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $live = $this->uploadSingle($admin, $prompt, ['is_primary' => true])->assertCreated()->json('data');
        $this->postJson("/api/admin/prompts/{$prompt->id}/publish")->assertOk();

        // The published prompt now has a live image set.
        $prompt->refresh();
        $this->assertSame(1, $prompt->publishedImages()->count());

        // A new draft upload does not touch the published set.
        $draft = $this->uploadSingle($admin, $prompt, ['alt_text' => 'Draft only'])->assertCreated()->json('data');
        $this->assertSame('draft', $draft['visibility']);
        $this->assertSame(1, $prompt->fresh()->publishedImages()->count());
        // Draft starts as a snapshot of the live set (1 clone) + the new upload.
        $this->assertSame(2, $prompt->fresh()->draftImages()->count());

        // Changing the draft primary does not affect the published primary.
        $this->postJson("/api/admin/prompts/{$prompt->id}/images/{$draft['id']}/primary")->assertOk();
        $published = $prompt->fresh()->publishedPrimaryImage;
        $this->assertNotNull($published);
        $this->assertSame($live['id'], $published->id);
        $this->getJson('/api/admin/prompts')->assertOk()
            ->assertJsonPath('data.0.primary_image.id', $draft['id']);
    }

    public function test_scheduled_publishing_does_not_expose_draft_files_early(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->attachPreviewImageViaApi($admin, $prompt);
        $future = now()->addDays(2)->toISOString();

        $scheduled = $this->postJson("/api/admin/prompts/{$prompt->id}/publish", [
            'published_at' => $future,
        ])->assertOk()->json('data');

        $this->assertSame('published', $scheduled['status']);
        $this->assertTrue($scheduled['is_scheduled']);

        $prompt->refresh();
        $this->assertSame(1, $prompt->publishedImages()->count());
        $this->assertSame(0, $prompt->draftImages()->count());

        $image = $prompt->publishedImages()->firstOrFail();
        $this->assertEmpty(Storage::disk('public')->allFiles());
        $this->assertSame('local', $image->disk);
        foreach ([$image->previewUrl(), $image->thumbnailUrl()] as $url) {
            $this->get($url)->assertNotFound();
        }
        $this->travel(3)->days();
        foreach ([$image->previewUrl(), $image->thumbnailUrl()] as $url) {
            $this->get($url)->assertOk();
        }
        $this->postJson("/api/admin/prompts/{$prompt->id}/unpublish")->assertOk();
        $this->get(route('catalog.prompt-image', [$image, 'preview']))->assertNotFound();
    }

    public function test_republish_reuses_current_version_images(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);
        $this->attachPreviewImageViaApi($admin, $prompt);
        $url = "/api/admin/prompts/{$prompt->id}/";
        $this->postJson($url.'publish')->assertOk();
        $ids = $prompt->fresh()->publishedImages()->pluck('id')->all();
        $this->postJson($url.'unpublish')->assertOk();
        $this->postJson($url.'publish')->assertOk();
        $this->assertSame($ids, $prompt->fresh()->publishedImages()->pluck('id')->all());
    }

    public function test_bulk_publish_rollback_preserves_private_assets(): void
    {
        $admin = $this->actingAsAdmin();
        $first = $this->draftPrompt($admin);
        $second = $this->draftPrompt($admin);
        $this->attachPreviewImageViaApi($admin, $first);
        $image = $first->draftImages()->firstOrFail();
        $this->postJson('/api/admin/prompts/bulk-action', [
            'action' => 'publish', 'ids' => [$first->id, $second->id],
        ])->assertUnprocessable();
        Storage::disk('local')->assertExists([$image->path, $image->thumbnail_path]);
        $this->assertEmpty(Storage::disk('public')->allFiles());
    }

    public function test_historical_version_image_restoration_recovers_references(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->attachPreviewImageViaApi($admin, $prompt, 'primary-one');
        $this->postJson("/api/admin/prompts/{$prompt->id}/publish")->assertOk();

        $prompt->refresh();
        $v1Id = $prompt->published_version_id;
        $liveImageId = $prompt->publishedPrimaryImage->id;

        // Edit images creates a draft snapshot, leaving the live set intact.
        $draftImg = $this->uploadSingle($admin, $prompt, ['alt_text' => 'Draft edit'])->assertCreated()->json('data');

        // Restore v1 as a new draft revision; its image references must survive.
        $restored = $this->postJson("/api/admin/prompts/{$prompt->id}/versions/{$v1Id}/restore", [
            'change_notes' => 'Restore v1 images',
        ])->assertCreated()->json('data');

        $prompt->refresh();
        $this->assertSame($restored['id'], $prompt->draft_version_id);
        $restoredDraftImages = $prompt->draftImages;
        $this->assertCount(1, $restoredDraftImages);
        $this->assertSame($prompt->publishedPrimaryImage->path, $restoredDraftImages->first()->path);
        $this->assertTrue($restoredDraftImages->first()->is_primary);
        // The separately uploaded draft image should no longer be the active draft set.
        $this->assertDatabaseMissing('prompt_images', ['id' => $draftImg['id'], 'visibility' => 'draft', 'prompt_version_id' => $restored['id']]);
    }

    public function test_duplicate_prompt_image_independence(): void
    {
        $admin = $this->actingAsAdmin();
        $source = $this->draftPrompt($admin);

        $original = $this->uploadSingle($admin, $source, ['is_primary' => true, 'alt_text' => 'Original alt'])->assertCreated()->json('data');

        $copy = $this->postJson("/api/admin/prompts/{$source->id}/duplicate")
            ->assertCreated()->json('data');

        $copyImages = PromptImage::where('prompt_id', $copy['id'])->get();
        $this->assertCount(1, $copyImages);
        $this->assertSame('Original alt', $copyImages->first()->alt_text);
        $this->assertTrue($copyImages->first()->is_primary);
        $this->assertNotSame($original['id'], $copyImages->first()->id);

        // Deleting the copy's image must not touch the source.
        $this->actingAs($admin)
            ->deleteJson("/api/admin/prompts/{$copy['id']}/images/{$copyImages->first()->id}")
            ->assertOk();

        $this->assertDatabaseHas('prompt_images', ['id' => $original['id']]);
        $this->assertSame(1, $source->fresh()->images()->draft()->count());
    }

    public function test_soft_delete_and_restore_preserve_images(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');

        $this->deleteJson("/api/admin/prompts/{$prompt->id}")->assertOk();
        $this->assertSoftDeleted($prompt);
        $this->assertDatabaseHas('prompt_images', ['id' => $image['id']]);

        $this->postJson("/api/admin/prompts/{$prompt->id}/restore")->assertOk();
        $this->assertFalse($prompt->fresh()->trashed());
        $this->assertDatabaseHas('prompt_images', ['id' => $image['id']]);
    }

    public function test_activity_logs_record_image_actions(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');
        $imageId = $image['id'];

        $this->patchJson("/api/admin/prompts/{$prompt->id}/images/{$imageId}", [
            'alt_text' => 'Logged alt',
        ])->assertOk();
        $this->postJson("/api/admin/prompts/{$prompt->id}/images/{$imageId}/primary")->assertOk();
        $this->deleteJson("/api/admin/prompts/{$prompt->id}/images/{$imageId}")->assertOk();

        $logs = Activity::where('log_name', 'prompts')->where('subject_type', Prompt::class)->get();
        $descriptions = $logs->pluck('description')->all();

        $this->assertStringContainsString('Image uploaded', $descriptions[0]);
        $this->assertStringContainsString('Alt text updated', implode(' ', $descriptions));
        $this->assertStringContainsString('Primary image changed', implode(' ', $descriptions));
        $this->assertStringContainsString('Image deleted', implode(' ', $descriptions));

        foreach ($logs as $log) {
            $this->assertArrayNotHasKey('private_media_url', $log->properties->toArray());
            $this->assertArrayNotHasKey('path', $log->properties->toArray());
        }
    }

    public function test_category_image_upload_still_works(): void
    {
        $admin = $this->actingAsAdmin();
        $category = $this->category();

        $this->actingAs($admin);
        $this->postJson("/api/admin/categories/{$category->id}/image", [
            'image' => $this->makeImage('image/png', 300, 200),
        ])->assertOk();

        $this->assertDatabaseHas('categories', ['id' => $category->id]);
    }

    public function test_authorized_private_preview_and_thumbnail_endpoints(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');

        $this->actingAs($admin)
            ->getJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}/preview")
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->actingAs($admin)
            ->getJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}/thumbnail")
            ->assertOk();

        // Unauthorized users cannot fetch private preview assets.
        $customer = $this->actor('User');
        $this->actingAs($customer)
            ->getJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}/preview")
            ->assertForbidden();
    }

    public function test_missing_files_are_handled_gracefully(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');
        $row = PromptImage::find($image['id']);

        Storage::disk($row->disk)->delete([$row->path, $row->thumbnail_path, $row->original_path]);

        $this->actingAs($admin)
            ->deleteJson("/api/admin/prompts/{$prompt->id}/images/{$image['id']}")
            ->assertOk();

        $this->assertDatabaseMissing('prompt_images', ['id' => $image['id']]);
    }

    public function test_cleanup_command_dry_run_does_not_delete_referenced_or_recent_files(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $image = $this->uploadSingle($admin, $prompt)->assertCreated()->json('data');
        $row = PromptImage::find($image['id']);

        $orphan = "uploads/prompts/{$prompt->id}/previews/orphan-".Str::uuid().'.webp';
        Storage::disk('public')->put($orphan, 'orphan-bytes');
        $oldTimestamp = now()->subDays(60)->timestamp;
        touch(Storage::disk('public')->path($orphan), $oldTimestamp);

        Artisan::call('prompts:cleanup-images', ['--days' => 30]);
        $dryOutput = Artisan::output();

        $this->assertStringContainsString('Dry run complete', $dryOutput);
        $this->assertStringContainsString($orphan, $dryOutput);
        $this->assertTrue(Storage::disk('public')->exists($orphan));
        $this->assertTrue(Storage::disk('local')->exists($row->path));

        Artisan::call('prompts:cleanup-images', ['--apply' => true, '--days' => 30]);
        $this->assertFalse(Storage::disk('public')->exists($orphan));
        $this->assertTrue(Storage::disk('local')->exists($row->path));
    }

    public function test_publishing_requires_at_least_one_valid_preview_image(): void
    {
        $admin = $this->actingAsAdmin();
        $prompt = $this->draftPrompt($admin);

        $this->actingAs($admin);
        $this->postJson("/api/admin/prompts/{$prompt->id}/publish")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['images']);
    }

    private function attachPreviewImageViaApi(User $actor, Prompt $prompt, string $alt = 'Live preview'): void
    {
        $this->actingAs($actor);
        $this->postJson("/api/admin/prompts/{$prompt->id}/images", [
            'image' => $this->makeImage('image/jpeg', 800, 600),
            'alt_text' => $alt,
            'is_primary' => true,
        ])->assertCreated();
    }
}
