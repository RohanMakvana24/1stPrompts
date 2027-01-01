<?php

namespace Tests\Feature;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use App\Models\Category;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\PromptVersion;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Spatie\Activitylog\Models\Activity;
use Tests\TestCase;

class PromptAdminApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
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

    private function tag(array $overrides = []): Tag
    {
        return Tag::create(array_merge([
            'name' => 'Tag '.uniqid(),
            'slug' => 'tag-'.uniqid(),
            'is_active' => true,
        ], $overrides));
    }

    /**
     * Attach a fake-but-valid preview image row so a draft can be
     * published. The file only needs to exist on the faked disk for the
     * publishing gate; real upload processing is covered by the
     * dedicated image test suite.
     */
    private function attachPreviewImage(Prompt $prompt, bool $primary = true): void
    {
        Storage::fake('public');
        Storage::fake('local');

        $path = "uploads/prompts/{$prompt->id}/previews/fake-preview.webp";
        Storage::disk('public')->put($path, 'fake-image-bytes');

        PromptImage::create([
            'prompt_id' => $prompt->id,
            'prompt_version_id' => null,
            'visibility' => 'draft',
            'processing_status' => 'ready',
            'disk' => 'public',
            'path' => $path,
            'original_disk' => 'local',
            'original_path' => "uploads/prompts/{$prompt->id}/originals/fake-original.webp",
            'thumbnail_disk' => 'public',
            'thumbnail_path' => "uploads/prompts/{$prompt->id}/thumbnails/fake-thumb.webp",
            'original_filename' => 'fake.webp',
            'mime_type' => 'image/webp',
            'file_size' => 1234,
            'width' => 400,
            'height' => 300,
            'preview_width' => 400,
            'preview_height' => 300,
            'alt_text' => 'Fake preview image',
            'is_primary' => $primary,
            'sort_order' => 1,
        ]);
    }

    public function test_guest_and_customer_cannot_access_admin_prompt_apis(): void
    {
        $this->getJson('/api/admin/prompts')->assertUnauthorized();
        $this->getJson('/api/admin/prompts/stats')->assertUnauthorized();

        $customer = $this->actor('User');
        $this->actingAs($customer);
        $this->getJson('/api/admin/prompts')->assertForbidden();
        $this->getJson('/api/admin/prompts/stats')->assertForbidden();
        $this->postJson('/api/admin/prompts', [
            'title' => 'Nope',
            'template_content' => 'Nope',
        ])->assertForbidden();
    }

    public function test_create_prompt_with_unicode_title_and_initial_draft_version(): void
    {
        $admin = $this->actor('Admin');
        $category = $this->category(['name' => 'Festivals', 'slug' => 'festivals']);
        $tagA = $this->tag(['name' => 'Kite', 'slug' => 'kite']);
        $tagB = $this->tag(['name' => 'Offer', 'slug' => 'offer']);

        $this->actingAs($admin);

        $response = $this->postJson('/api/admin/prompts', [
            'title' => 'Happy Uttarayan Festival Poster',
            'short_description' => 'Premium kite festival poster',
            'category_id' => $category->id,
            'tag_ids' => [$tagA->id, $tagB->id],
            'prompt_type' => 'customizable',
            'access_type' => 'free',
            'ai_model' => 'ChatGPT',
            'aspect_ratio' => '1:1',
            'language' => 'English',
            'difficulty_level' => 'beginner',
            'allow_customization' => true,
            'template_content' => 'Create a premium Uttarayan poster using {{business_logo}}.',
            'negative_prompt' => 'Avoid blurry text and distorted logos.',
        ])->assertCreated();

        $id = $response->json('data.id');

        $response->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.slug', 'happy-uttarayan-festival-poster')
            ->assertJsonPath('data.created_by', $admin->id)
            ->assertJsonPath('data.updated_by', $admin->id)
            ->assertJsonPath('data.draft_version.version_number', 1)
            ->assertJsonPath('data.draft_version.template_content', 'Create a premium Uttarayan poster using {{business_logo}}.');

        $this->assertDatabaseHas('prompt_tag', ['prompt_id' => $id, 'tag_id' => $tagA->id]);
        $this->assertDatabaseHas('prompt_tag', ['prompt_id' => $id, 'tag_id' => $tagB->id]);

        // Second create with the same title generates a unique slug.
        $second = $this->postJson('/api/admin/prompts', [
            'title' => 'Happy Uttarayan Festival Poster',
            'template_content' => 'Second variation.',
        ])->assertCreated();
        $this->assertSame('happy-uttarayan-festival-poster-2', $second->json('data.slug'));

        // Unicode Gujarati title produces a valid non-empty slug.
        $gujarati = $this->postJson('/api/admin/prompts', [
            'title' => 'ઉત્તરાયણ પોસ્ટર',
            'template_content' => 'Gujarati festival creative.',
        ])->assertCreated();
        $this->assertNotEmpty($gujarati->json('data.slug'));

        // Activity log must never store raw template content.
        $log = Activity::query()->where('log_name', 'prompts')->where('subject_id', $id)->first();
        $this->assertNotNull($log);
        $this->assertArrayNotHasKey('template_content', $log->properties->toArray());
        $this->assertArrayNotHasKey('negative_prompt', $log->properties->toArray());
    }

    public function test_create_rejects_prohibited_fields_and_invalid_relations(): void
    {
        $admin = $this->actor('Super Admin');
        $this->actingAs($admin);

        $this->postJson('/api/admin/prompts', [
            'title' => 'Blocked Payload',
            'template_content' => 'Test',
            'status' => 'published',
            'created_by' => 999,
            'view_count' => 1000,
            'customization_schema' => ['fields' => []],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['status', 'created_by', 'view_count', 'customization_schema.fields']);

        $this->postJson('/api/admin/prompts', [
            'title' => 'Bad Category',
            'template_content' => 'Test',
            'category_id' => 999999,
            'tag_ids' => [999999],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['category_id', 'tag_ids.0']);
    }

    public function test_update_published_prompt_isolates_draft_and_enforces_optimistic_concurrency(): void
    {
        $admin = $this->actor('Admin');
        $category = $this->category();
        $this->actingAs($admin);

        $created = $this->postJson('/api/admin/prompts', [
            'title' => 'Original Prompt',
            'category_id' => $category->id,
            'template_content' => 'Live v1 content',
        ])->assertCreated()->json('data');

        $id = $created['id'];

        $this->attachPreviewImage(Prompt::findOrFail($id));

        $published = $this->postJson("/api/admin/prompts/{$id}/publish")
            ->assertOk()
            ->json('data');

        $publishedVersionId = $published['published_version_id'];
        $staleTimestamp = $published['updated_at'];

        // Simulate a subsequent edit by another session after 2 seconds.
        $this->travel(2)->seconds();

        // Editing a published prompt creates a separate draft version.
        $updated = $this->patchJson("/api/admin/prompts/{$id}", [
            'edit_token' => $published['edit_token'],
            'title' => 'Original Prompt Updated',
            'template_content' => 'Draft v2 content',
            'change_notes' => 'Refined CTA wording',
        ])->assertOk()->json('data');

        // Live published metadata stays isolated until explicitly published.
        $this->assertSame('Original Prompt', $updated['title']);
        $this->assertSame('Original Prompt Updated', $updated['pending_changes']['title']);
        $this->assertSame($publishedVersionId, $updated['published_version_id']);
        $this->assertNotSame($publishedVersionId, $updated['draft_version_id']);
        $this->assertSame('Live v1 content', $updated['published_version']['template_content']);
        $this->assertSame('Draft v2 content', $updated['draft_version']['template_content']);
        $this->assertTrue($updated['has_unpublished_changes']);

        // Slug cannot change after publication.
        $this->patchJson("/api/admin/prompts/{$id}", [
            'edit_token' => $updated['edit_token'],
            'slug' => 'changed-slug-after-publish',
        ])->assertUnprocessable()->assertJsonValidationErrors(['slug']);

        // Stale update returns 409 Conflict (via expected_updated_at AND If-Match).
        $this->patchJson("/api/admin/prompts/{$id}", [
            'title' => 'Should Not Overwrite',
            'expected_updated_at' => $staleTimestamp,
        ])->assertStatus(409)->assertJsonPath('code', 'STALE_RECORD');

        $this->patchJson("/api/admin/prompts/{$id}", [
            'title' => 'Should Not Overwrite Header',
        ], ['If-Match' => '"'.$staleTimestamp.'"'])
            ->assertStatus(409)
            ->assertJsonPath('code', 'STALE_RECORD');

        // Re-publishing promotes pending metadata and new draft version atomically.
        $republished = $this->postJson("/api/admin/prompts/{$id}/publish")
            ->assertOk()
            ->json('data');
        $this->assertSame('Original Prompt Updated', $republished['title']);
        $this->assertSame('Draft v2 content', $republished['published_version']['template_content']);
        $this->assertNull($republished['pending_changes']);

        // Sending unchanged template content does not spawn a new version.
        $versionCountBefore = PromptVersion::where('prompt_id', $id)->count();
        $this->patchJson("/api/admin/prompts/{$id}", [
            'edit_token' => $republished['edit_token'],
            'template_content' => 'Draft v2 content',
            'change_notes' => 'Refined CTA wording',
        ])->assertOk();
        $this->assertSame($versionCountBefore, PromptVersion::where('prompt_id', $id)->count());
    }

    public function test_same_second_edits_require_a_fresh_token(): void
    {
        $this->freezeTime();
        $this->actingAs($this->actor('Admin'));
        $draft = $this->postJson('/api/admin/prompts', [
            'title' => 'Concurrent saves', 'category_id' => $this->category()->id,
            'template_content' => 'Initial',
        ])->assertCreated()->json('data');
        $url = '/api/admin/prompts/'.$draft['id'];
        $this->patchJson($url, ['template_content' => 'Missing'])->assertJsonValidationErrors('edit_token');
        $saved = $this->patchJson($url, ['template_content' => 'First'], ['If-Match' => '"'.$draft['edit_token'].'"'])->assertOk()->json('data');
        $this->assertNotSame($draft['edit_token'], $saved['edit_token']);
        $this->patchJson($url, ['template_content' => 'Second', 'edit_token' => $draft['edit_token']])->assertStatus(409);
        $this->getJson($url)->assertJsonPath('data.draft_version.template_content', 'First');
    }

    public function test_staged_metadata_survives_unpublish_and_later_edits_win(): void
    {
        $this->actingAs($this->actor('Admin'));
        $old = $this->category();
        $new = $this->category();
        $tag = $this->tag();
        $id = $this->postJson('/api/admin/prompts', [
            'title' => 'Live title', 'category_id' => $old->id,
            'template_content' => 'Body',
        ])->assertCreated()->json('data.id');
        $url = '/api/admin/prompts/'.$id;
        $this->attachPreviewImage(Prompt::findOrFail($id));
        $live = $this->postJson($url.'/publish')->assertOk()->json('data');
        $this->patchJson($url, [
            'edit_token' => $live['edit_token'], 'category_id' => $new->id,
            'tag_ids' => [$tag->id], 'title' => 'First draft',
        ])->assertOk();
        $prompt = Prompt::findOrFail($id);
        $this->assertSame($old->id, $prompt->category_id);
        $this->assertCount(0, $prompt->tags);
        $draft = $this->postJson($url.'/unpublish')->assertOk()->json('data');
        $this->patchJson($url, ['title' => 'Final draft', 'edit_token' => $draft['edit_token']])->assertOk();
        $this->postJson($url.'/publish')->assertOk()->assertJsonPath('data.title', 'Final draft');
        $prompt->refresh();
        $this->assertSame($new->id, $prompt->category_id);
        $this->assertSame([$tag->id], $prompt->tags->modelKeys());
    }

    public function test_publishing_workflow_and_category_hierarchy_rules(): void
    {
        $admin = $this->actor('Admin');
        $inactiveParent = $this->category(['is_active' => false]);
        $childOfInactive = $this->category(['parent_id' => $inactiveParent->id, 'is_active' => true]);
        $activeParent = $this->category(['is_active' => true]);
        $this->actingAs($admin);

        // Prompt under inactive ancestor cannot be published.
        $blocked = $this->postJson('/api/admin/prompts', [
            'title' => 'Hidden Category Prompt',
            'category_id' => $childOfInactive->id,
            'template_content' => 'Template text',
        ])->assertCreated()->json('data.id');

        $this->postJson("/api/admin/prompts/{$blocked}/publish")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category_id']);

        // Scheduled publish in the future works.
        $this->patchJson("/api/admin/prompts/{$blocked}", ['category_id' => $activeParent->id, 'edit_token' => Prompt::findOrFail($blocked)->editToken()])->assertOk();
        $this->attachPreviewImage(Prompt::findOrFail($blocked));
        $future = now()->addDays(2)->toISOString();
        $scheduled = $this->postJson("/api/admin/prompts/{$blocked}/publish", [
            'published_at' => $future,
        ])->assertOk()->json('data');

        $this->assertSame('published', $scheduled['status']);
        $this->assertTrue($scheduled['is_scheduled']);
        $this->assertSame(0, Prompt::visibleToPublic()->count());

        // Unpublish -> Draft -> Archive -> Publish rejected (409).
        $this->postJson("/api/admin/prompts/{$blocked}/unpublish")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        $this->postJson("/api/admin/prompts/{$blocked}/archive")
            ->assertOk()
            ->assertJsonPath('data.status', 'archived');

        $this->postJson("/api/admin/prompts/{$blocked}/publish")
            ->assertStatus(409)
            ->assertJsonPath('code', 'INVALID_STATE_TRANSITION');

        // Archived -> Draft via unarchive endpoint.
        $this->postJson("/api/admin/prompts/{$blocked}/unarchive")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        // Archived -> Draft also supported via restore endpoint.
        $this->postJson("/api/admin/prompts/{$blocked}/archive")->assertOk();
        $this->postJson("/api/admin/prompts/{$blocked}/restore")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        // An incomplete customizable draft cannot be published.
        $customizable = $this->postJson('/api/admin/prompts', [
            'title' => 'Incomplete Customizable',
            'category_id' => $activeParent->id,
            'prompt_type' => 'customizable',
            'allow_customization' => true,
            'template_content' => 'Poster for {{business_name}}',
        ])->assertCreated()->json('data.id');

        $this->postJson("/api/admin/prompts/{$customizable}/publish")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['customization_schema']);
    }

    public function test_customization_fields_are_validated_and_versioned_with_the_template(): void
    {
        $this->actingAs($this->actor('Super Admin'));
        $category = $this->category();
        $first = [
            ['key' => 'headline', 'label' => 'Headline', 'type' => 'text', 'required' => true, 'default' => 'Summer Sale'],
            ['key' => 'accent', 'label' => 'Accent', 'type' => 'color', 'required' => false, 'default' => '#3366cc'],
            ['key' => 'logo', 'label' => 'Logo', 'type' => 'image', 'required' => false, 'default' => 'https://example.test/logo.png'],
        ];
        $second = [
            ['key' => 'launch', 'label' => 'Launch date', 'type' => 'date', 'required' => true, 'default' => '2028-02-29'],
            ['key' => 'format', 'label' => 'Format', 'type' => 'dropdown', 'required' => true, 'default' => 'Square', 'options' => ['Square', 'Portrait']],
        ];
        $create = [
            'title' => 'Campaign artwork',
            'category_id' => $category->id,
            'prompt_type' => 'customizable',
            'allow_customization' => true,
            'template_content' => 'Artwork for {{ headline }} in {{accent}} with {{logo}}.',
            'negative_prompt' => 'Avoid obscuring {{headline}}.',
            'customization_schema' => ['fields' => $first],
        ];
        $draft = $this->postJson('/api/admin/prompts', $create)->assertCreated()
            ->assertJsonPath('data.draft_version.customization_schema.fields', $first)
            ->json('data');
        $url = '/api/admin/prompts/'.$draft['id'];
        $this->attachPreviewImage(Prompt::findOrFail($draft['id']));
        $published = $this->postJson($url.'/publish')->assertOk()->json('data');

        $this->postJson('/api/admin/prompts', array_replace($create, [
            'title' => 'Launch artwork',
            'template_content' => 'Launch {{launch}} in {{format}}.',
            'negative_prompt' => null,
            'customization_schema' => ['fields' => $second],
        ]))->assertCreated()->assertJsonPath('data.draft_version.customization_schema.fields', $second);

        $this->patchJson($url, [
            'edit_token' => $published['edit_token'],
            'customization_schema' => ['fields' => $second],
        ])->assertOk()
            ->assertJsonPath('data.draft_version.customization_schema.fields', $second)
            ->assertJsonPath('data.published_version.customization_schema.fields', $first);
        $this->postJson($url.'/publish')->assertUnprocessable()->assertJsonValidationErrors('template_content');

        $second[1]['default'] = 'Invalid option';
        $this->postJson('/api/admin/prompts', array_replace($create, [
            'title' => 'Invalid options',
            'customization_schema' => ['fields' => $second],
        ]))->assertUnprocessable()->assertJsonValidationErrors('customization_schema.fields.1.default');
    }

    public function test_editor_restrictions_and_premium_template_protection(): void
    {
        $admin = $this->actor('Super Admin');
        $editor = $this->actor('Editor');
        $category = $this->category();

        $this->actingAs($admin);
        $premium = $this->postJson('/api/admin/prompts', [
            'title' => 'Premium Secret Prompt',
            'category_id' => $category->id,
            'access_type' => 'premium',
            'template_content' => 'ULTRA_SECRET_TEMPLATE',
        ])->assertCreated()->json('data.id');

        $freePublished = $this->postJson('/api/admin/prompts', [
            'title' => 'Live Free Prompt',
            'category_id' => $category->id,
            'access_type' => 'free',
            'template_content' => 'Public free template',
        ])->assertCreated()->json('data.id');
        $this->attachPreviewImage(Prompt::findOrFail($freePublished));
        $this->postJson("/api/admin/prompts/{$freePublished}/publish")->assertOk();

        $this->actingAs($editor);

        // Editor can create a free draft.
        $draft = $this->postJson('/api/admin/prompts', [
            'title' => 'Editor Draft',
            'category_id' => $category->id,
            'template_content' => 'Draft content',
        ])->assertCreated()->json('data.id');

        // Editor cannot set premium, featured, trending, sort_order, or reorder.
        $this->postJson('/api/admin/prompts', [
            'title' => 'Editor Premium Attempt',
            'access_type' => 'premium',
            'template_content' => 'No',
        ])->assertForbidden();
        $this->postJson('/api/admin/prompts', [
            'title' => 'Editor Sort Order Attempt',
            'sort_order' => 5,
            'template_content' => 'No',
        ])->assertForbidden();
        $this->patchJson("/api/admin/prompts/{$draft}/featured", ['is_featured' => true])->assertForbidden();
        $this->patchJson("/api/admin/prompts/{$draft}/trending", ['is_trending' => true])->assertForbidden();
        $this->patchJson("/api/admin/prompts/{$draft}/access", ['access_type' => 'premium'])->assertForbidden();
        $this->postJson('/api/admin/prompts/reorder', [
            'items' => [['id' => $draft, 'sort_order' => 1]],
        ])->assertForbidden();

        // Editor cannot publish, unpublish, archive, delete, restore, or edit published prompt.
        $this->postJson("/api/admin/prompts/{$draft}/publish")->assertForbidden();
        $this->postJson("/api/admin/prompts/{$freePublished}/unpublish")->assertForbidden();
        $this->postJson("/api/admin/prompts/{$freePublished}/archive")->assertForbidden();
        $this->deleteJson("/api/admin/prompts/{$draft}")->assertForbidden();
        $this->patchJson("/api/admin/prompts/{$freePublished}", ['title' => 'No'])->assertForbidden();

        // Editor cannot leak or duplicate premium template content.
        $premiumDetail = $this->getJson("/api/admin/prompts/{$premium}")->assertOk()->json('data');
        $this->assertArrayNotHasKey('template_content', $premiumDetail['draft_version']);
        $this->postJson("/api/admin/prompts/{$premium}/duplicate")->assertForbidden();

        // Editor cannot bypass restrictions via bulk action.
        $this->postJson('/api/admin/prompts/bulk-action', [
            'action' => 'publish',
            'ids' => [$draft],
        ])->assertForbidden();

        // List endpoint never returns template content.
        $list = $this->getJson('/api/admin/prompts')->assertOk()->json('data');
        $this->assertNotEmpty($list);
        foreach ($list as $item) {
            $this->assertArrayNotHasKey('template_content', $item);
            $this->assertArrayNotHasKey('negative_prompt', $item);
        }
    }

    public function test_duplicate_delete_restore_and_version_history(): void
    {
        $admin = $this->actor('Admin');
        $category = $this->category();
        $tag = $this->tag();
        $this->actingAs($admin);

        $created = $this->postJson('/api/admin/prompts', [
            'title' => 'Source Prompt',
            'category_id' => $category->id,
            'tag_ids' => [$tag->id],
            'template_content' => 'Version 1 template',
            'is_featured' => true,
            'is_trending' => true,
        ])->assertCreated()->json('data');

        $sourceId = $created['id'];
        $v1Id = $created['draft_version_id'];

        $this->attachPreviewImage(Prompt::findOrFail($sourceId));
        $this->postJson("/api/admin/prompts/{$sourceId}/publish")->assertOk();
        $this->patchJson("/api/admin/prompts/{$sourceId}", [
            'edit_token' => Prompt::findOrFail($sourceId)->editToken(),
            'template_content' => 'Version 2 draft template',
        ])->assertOk();

        // Duplicate starts fresh as draft, resets flags & counters.
        $copy = $this->postJson("/api/admin/prompts/{$sourceId}/duplicate")
            ->assertCreated()
            ->json('data');

        $this->assertNotSame($sourceId, $copy['id']);
        $this->assertSame('draft', $copy['status']);
        $this->assertFalse($copy['is_featured']);
        $this->assertFalse($copy['is_trending']);
        $this->assertSame(0, $copy['view_count']);
        $this->assertStringContainsString('(Copy)', $copy['title']);

        // Cross-prompt version access rejected with 404.
        $this->getJson("/api/admin/prompts/{$copy['id']}/versions/{$v1Id}")->assertNotFound();

        // Restore v1 as a new draft revision (v3) without mutating v1 or republishing.
        $restoredVersion = $this->postJson("/api/admin/prompts/{$sourceId}/versions/{$v1Id}/restore", [
            'change_notes' => 'Rollback draft to v1',
        ])->assertCreated()->json('data');

        $this->assertSame(3, $restoredVersion['version_number']);
        $this->assertSame('Version 1 template', $restoredVersion['template_content']);
        $this->assertTrue($restoredVersion['is_draft']);
        $this->assertFalse($restoredVersion['is_published']);

        // Soft delete and restore safely as draft.
        $this->deleteJson("/api/admin/prompts/{$sourceId}")->assertOk();
        $this->getJson('/api/admin/prompts')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/admin/prompts?trashed=only')->assertOk()->assertJsonCount(1, 'data');

        $restoredPrompt = $this->postJson("/api/admin/prompts/{$sourceId}/restore")
            ->assertOk()
            ->json('data');
        $this->assertSame('draft', $restoredPrompt['status']);
    }

    public function test_listing_search_filters_sorting_stats_reorder_and_bulk(): void
    {
        $admin = $this->actor('Super Admin');
        $parent = $this->category(['name' => 'Business', 'slug' => 'business']);
        $sub = $this->category(['name' => 'Bakery', 'slug' => 'bakery', 'parent_id' => $parent->id]);
        $tagFestive = $this->tag(['name' => 'Diwali', 'slug' => 'diwali']);
        $this->actingAs($admin);

        $p1 = Prompt::factory()->published()->featured()->create([
            'title' => 'Alpha Cake Poster',
            'slug' => 'alpha-cake-poster',
            'category_id' => $sub->id,
            'ai_model' => 'ChatGPT',
            'aspect_ratio' => '1:1',
            'language' => 'en',
            'view_count' => 50,
            'copy_count' => 20,
            'favorite_count' => 10,
            'sort_order' => 2,
            'published_at' => now()->subHour(),
            'created_by' => $admin->id,
        ]);
        $v1 = PromptVersion::factory()->create(['prompt_id' => $p1->id, 'version_number' => 1]);
        $p1->update(['published_version_id' => $v1->id, 'draft_version_id' => $v1->id]);
        $p1->tags()->attach($tagFestive->id);

        $p2 = Prompt::factory()->premium()->trending()->create([
            'title' => 'Beta Bread Promo',
            'slug' => 'beta-bread-promo',
            'category_id' => $parent->id,
            'ai_model' => 'Midjourney',
            'aspect_ratio' => '4:5',
            'language' => 'gu',
            'prompt_type' => PromptType::Customizable,
            'allow_customization' => true,
            'view_count' => 10,
            'copy_count' => 5,
            'favorite_count' => 2,
            'sort_order' => 1,
            'created_by' => $admin->id,
        ]);
        $v2 = PromptVersion::factory()->create(['prompt_id' => $p2->id, 'version_number' => 1]);
        $p2->update(['draft_version_id' => $v2->id]);

        // Search by tag name.
        $this->getJson('/api/admin/prompts?search=Diwali')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $p1->id);

        // Parent category filter includes subcategory prompts.
        $this->getJson("/api/admin/prompts?category_id={$parent->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Subcategory filter isolates child prompts.
        $this->getJson("/api/admin/prompts?subcategory_id={$sub->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $p1->id);

        // Sort by most_viewed.
        $this->getJson('/api/admin/prompts?sort=most_viewed')
            ->assertOk()
            ->assertJsonPath('data.0.id', $p1->id);

        // Stats endpoint.
        $this->getJson('/api/admin/prompts/stats')
            ->assertOk()
            ->assertJsonPath('data.total_prompts', 2)
            ->assertJsonPath('data.published_prompts', 1)
            ->assertJsonPath('data.draft_prompts', 1)
            ->assertJsonPath('data.free_prompts', 1)
            ->assertJsonPath('data.premium_prompts', 1)
            ->assertJsonPath('data.featured_prompts', 1)
            ->assertJsonPath('data.trending_prompts', 1)
            ->assertJsonPath('data.customizable_prompts', 1)
            ->assertJsonPath('data.standard_prompts', 1)
            ->assertJsonPath('data.total_views', 60)
            ->assertJsonPath('data.total_copies', 25)
            ->assertJsonPath('data.total_favorites', 12);

        // Reorder endpoint.
        $this->postJson('/api/admin/prompts/reorder', [
            'items' => [
                ['id' => $p1->id, 'sort_order' => 0],
                ['id' => $p2->id, 'sort_order' => 5],
            ],
        ])->assertOk()->assertJsonPath('data.updated', 2);

        $this->assertSame(0, $p1->fresh()->sort_order);
        $this->assertSame(5, $p2->fresh()->sort_order);

        // Bulk access update.
        $this->postJson('/api/admin/prompts/bulk-action', [
            'action' => 'set_access',
            'ids' => [$p1->id, $p2->id],
            'access_type' => PromptAccessType::Premium->value,
        ])->assertOk()->assertJsonPath('data.updated', 2);

        $this->assertSame(PromptAccessType::Premium, $p1->fresh()->access_type);
        $this->assertSame(PromptAccessType::Premium, $p2->fresh()->access_type);
    }

    public function test_phase_3_category_and_tag_delete_protection_includes_real_prompts(): void
    {
        $admin = $this->actor('Super Admin');
        $category = $this->category(['name' => 'Protected Cat', 'slug' => 'protected-cat']);
        $tag = $this->tag(['name' => 'Protected Tag', 'slug' => 'protected-tag']);
        $this->actingAs($admin);

        $prompt = Prompt::factory()->create([
            'category_id' => $category->id,
            'status' => PromptStatus::Draft,
        ]);
        $prompt->tags()->attach($tag->id);

        $this->deleteJson("/api/admin/categories/{$category->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category']);

        $this->deleteJson("/api/admin/tags/{$tag->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tag']);

        // Even soft-deleted prompts protect linked categories and tags until reassigned.
        $prompt->delete();

        $this->deleteJson("/api/admin/categories/{$category->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category']);

        $this->deleteJson("/api/admin/tags/{$tag->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tag']);
    }
}
