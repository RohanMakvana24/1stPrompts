<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 4.5 admin prompt editor regressions (five handoff issues).
 *
 * Runs only against the isolated in-memory SQLite testing database and faked
 * storage disks configured in phpunit.xml.
 */
class Phase45EditorRegressionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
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

    private function tag(array $overrides = []): Tag
    {
        return Tag::create(array_merge([
            'name' => 'Tag '.uniqid(),
            'slug' => 'tag-'.uniqid(),
            'is_active' => true,
        ], $overrides));
    }

    private function makeImage(string $mime = 'image/jpeg', int $width = 400, int $height = 300): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'p45_');
        $image = imagecreatetruecolor($width, $height);
        imagefilledrectangle($image, 0, 0, $width, $height, 0x3366CC);

        match ($mime) {
            'image/jpeg' => imagejpeg($image, $tmp, 85),
            'image/png' => imagepng($image, $tmp),
            'image/webp' => imagewebp($image, $tmp, 85),
            default => imagejpeg($image, $tmp, 85),
        };

        imagedestroy($image);

        return new UploadedFile($tmp, filesize($tmp), $mime, UPLOAD_ERR_OK, true);
    }

    private function uploadImage(User $actor, Prompt $prompt, array $overrides = [])
    {
        $this->actingAs($actor);

        return $this->postJson("/api/admin/prompts/{$prompt->id}/images", array_merge([
            'image' => $this->makeImage(),
        ], $overrides));
    }

    private function createDraftPrompt(User $actor, array $overrides = []): array
    {
        return $this->actingAs($actor)
            ->postJson('/api/admin/prompts', array_merge([
                'title' => 'Phase 4.5 prompt '.uniqid(),
                'template_content' => 'A reproducible prompt template.',
                'category_id' => $this->category()->id,
            ], $overrides))
            ->assertCreated()
            ->json('data');
    }

    private function createPublishedPrompt(User $actor, array $overrides = []): array
    {
        $draft = $this->createDraftPrompt($actor, $overrides);
        $this->uploadImage($actor, Prompt::findOrFail($draft['id']), ['is_primary' => true])
            ->assertCreated();

        return $this->actingAs($actor)
            ->postJson("/api/admin/prompts/{$draft['id']}/publish")
            ->assertOk()
            ->json('data');
    }

    private function detail(User $actor, int $promptId): array
    {
        return $this->actingAs($actor)
            ->getJson("/api/admin/prompts/{$promptId}")
            ->assertOk()
            ->json('data');
    }

    /** BUG 1: taxonomy pagination, >50 items, hierarchy, inactive assignments. */
    public function test_taxonomy_requests_use_valid_pagination_and_preserve_inactive_assignments(): void
    {
        $admin = $this->actor('Super Admin');
        $root = $this->category(['name' => 'P45 Root '.uniqid()]);
        $inactiveSub = $this->category([
            'name' => 'P45 Sub '.uniqid(),
            'parent_id' => $root->id,
            'is_active' => false,
        ]);
        $inactiveTag = $this->tag(['name' => 'P45 Inactive Tag '.uniqid(), 'is_active' => false]);

        for ($i = 0; $i < 58; $i++) {
            $this->category(['name' => 'P45 Cat '.$i]);
            $this->tag(['name' => 'P45 Tag '.$i]);
        }

        $this->actingAs($admin)
            ->getJson('/api/admin/categories?per_page=100')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['per_page']);
        $this->actingAs($admin)
            ->getJson('/api/admin/tags?per_page=100')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['per_page']);

        $collect = function (string $path) use ($admin): array {
            $ids = [];
            $page = 1;
            $lastPage = 1;

            while ($page <= $lastPage) {
                $res = $this->actingAs($admin)
                    ->getJson("{$path}?per_page=50&page={$page}")
                    ->assertOk()
                    ->json();
                $ids = array_merge($ids, array_column($res['data'], 'id'));
                $lastPage = (int) $res['meta']['last_page'];
                $page++;
            }

            return $ids;
        };

        $categories = $collect('/api/admin/categories');
        $tags = $collect('/api/admin/tags');

        $this->assertGreaterThan(50, count($categories));
        $this->assertGreaterThan(50, count($tags));
        $this->assertSame(count($categories), count(array_unique($categories)));
        $this->assertSame(count($tags), count(array_unique($tags)));
        $this->assertContains($inactiveSub->id, $categories);
        $this->assertContains($inactiveTag->id, $tags);

        $draft = $this->createDraftPrompt($admin, [
            'category_id' => $inactiveSub->id,
            'tag_ids' => [$inactiveTag->id],
        ]);

        $detail = $this->detail($admin, $draft['id']);
        $this->assertSame($inactiveSub->id, $detail['category_id']);
        $this->assertFalse($detail['category']['is_active']);
        $this->assertSame([$inactiveTag->id], array_column($detail['tags'], 'id'));
    }

    /** BUG 2: quick toggles merge only their own field and keep permissions. */
    public function test_quick_toggles_only_change_their_field_and_preserve_edit_token_safety(): void
    {
        $admin = $this->actor('Super Admin');
        $editor = $this->actor('Editor');
        $published = $this->createPublishedPrompt($admin);
        $promptId = (int) $published['id'];

        $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}", [
                'edit_token' => $published['edit_token'],
                'short_description' => 'Staged summary',
            ])
            ->assertOk();

        $before = $this->detail($admin, $promptId);
        $this->assertSame('Staged summary', $before['pending_changes']['short_description']);

        $access = $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}/access", ['access_type' => 'premium'])
            ->assertOk()
            ->json('data');
        $this->assertSame('premium', $access['access_type']);
        $this->assertSame('Staged summary', $access['pending_changes']['short_description']);
        $this->assertSame($before['draft_version']['template_content'] ?? null, $access['draft_version']['template_content'] ?? null);
        $this->assertNotSame($before['edit_token'], $access['edit_token']);

        $featured = $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}/featured", ['is_featured' => true])
            ->assertOk()
            ->json('data');
        $this->assertTrue($featured['is_featured']);
        $this->assertSame('premium', $featured['access_type']);
        $this->assertSame('Staged summary', $featured['pending_changes']['short_description']);

        $trending = $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}/trending", ['is_trending' => true])
            ->assertOk()
            ->json('data');
        $this->assertTrue($trending['is_trending']);
        $this->assertTrue($trending['is_featured']);
        $this->assertSame('premium', $trending['access_type']);

        // A stale token captured before the toggles must still conflict.
        $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}", [
                'edit_token' => $published['edit_token'],
                'title' => 'Should not overwrite',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'STALE_RECORD');

        // Editors cannot use any of the three visibility endpoints.
        $this->actingAs($editor)
            ->patchJson("/api/admin/prompts/{$promptId}/access", ['access_type' => 'free'])
            ->assertForbidden();
        $this->actingAs($editor)
            ->patchJson("/api/admin/prompts/{$promptId}/featured", ['is_featured' => false])
            ->assertForbidden();
        $this->actingAs($editor)
            ->patchJson("/api/admin/prompts/{$promptId}/trending", ['is_trending' => false])
            ->assertForbidden();
    }

    /** BUG 3: upload rotates token via draft snapshot; genuine conflicts still 409. */
    public function test_upload_then_save_requires_fresh_token_and_two_tab_conflict_still_returns_409(): void
    {
        $admin = $this->actor('Super Admin');
        $published = $this->createPublishedPrompt($admin);
        $promptId = (int) $published['id'];

        $detailBefore = $this->detail($admin, $promptId);
        $staleToken = $detailBefore['edit_token'];
        $liveVersionId = $detailBefore['published_version_id'];

        // Tab A uploads a new image; this snapshots a draft version and token.
        $this->uploadImage($admin, Prompt::findOrFail($promptId), ['alt_text' => 'Fresh upload'])
            ->assertCreated();
        $detailAfterUpload = $this->detail($admin, $promptId);
        $this->assertNotSame($staleToken, $detailAfterUpload['edit_token']);
        $this->assertNotSame($liveVersionId, $detailAfterUpload['draft_version_id']);

        // Tab A saves using the refreshed token.
        $saved = $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}", [
                'edit_token' => $detailAfterUpload['edit_token'],
                'title' => 'Updated after upload',
            ])
            ->assertOk()
            ->json('data');
        $this->assertSame('Updated after upload', $saved['pending_changes']['title']);

        // Genuine two-tab conflict: Tab B uses the old token after Tab A saved.
        $this->actingAs($admin)
            ->patchJson("/api/admin/prompts/{$promptId}", [
                'edit_token' => $staleToken,
                'title' => 'Conflicting edit',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'STALE_RECORD');

        $this->assertSame('Updated after upload', $saved['pending_changes']['title']);
    }

    /** BUG 4: detail/images endpoints return the effective set only. */
    public function test_detail_and_images_endpoints_return_only_effective_collection(): void
    {
        $admin = $this->actor('Super Admin');
        $promptId = (int) $this->createPublishedPrompt($admin)['id'];
        $prompt = Prompt::findOrFail($promptId);

        $v1 = (int) $prompt->published_version_id;
        $v1Ids = $prompt->images()->where('visibility', 'published')->where('prompt_version_id', $v1)->pluck('id')->all();
        $this->assertCount(1, $v1Ids);

        $detail = $this->detail($admin, $promptId);
        $this->assertSame($v1Ids, array_column($detail['images'], 'id'));

        // Upload two more images into a new draft set.
        $this->uploadImage($admin, $prompt)->assertCreated();
        $this->uploadImage($admin, $prompt, ['is_primary' => true])->assertCreated();

        $detail = $this->detail($admin, $promptId);
        $gallery = $this->actingAs($admin)
            ->getJson("/api/admin/prompts/{$promptId}/images")
            ->assertOk()
            ->json('data');

        $this->assertCount(3, $detail['images']);
        $this->assertSame(array_column($detail['images'], 'id'), array_column($gallery, 'id'));
        $this->assertSame(1, count(array_filter($gallery, fn ($img) => $img['is_primary'])));
        $this->assertSame($gallery[count($gallery) - 1]['id'], $detail['primary_image']['id']);
        $this->assertNotContains($v1Ids[0], array_column($gallery, 'id'));

        // Live published cover is still the v1 image until publishing.
        $this->assertSame($v1Ids, $prompt->images()->where('visibility', 'published')->where('prompt_version_id', $v1)->pluck('id')->all());

        // Private draft previews remain protected.
        $draftImage = PromptImage::findOrFail($gallery[0]['id']);
        $previewUrl = $draftImage->previewUrl(admin: true);
        $this->actingAs($this->actor('User'))->get($previewUrl)->assertForbidden();

        // Publish v2: detail returns only the promoted set; v1 history remains intact.
        $v2 = $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$promptId}/publish")
            ->assertOk()
            ->json('data');
        $this->assertSame(array_column($gallery, 'id'), array_column($v2['images'], 'id'));
        $this->assertSame(1, PromptImage::where('prompt_id', $promptId)->where('visibility', 'published')->where('prompt_version_id', $v1)->count());
        $this->assertSame(3, PromptImage::where('prompt_id', $promptId)->where('visibility', 'published')->where('prompt_version_id', $v2['published_version_id'])->count());

        // Restoring v1 yields a fresh draft set copied from v1 only.
        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$promptId}/versions/{$v1}/restore")
            ->assertCreated();
        $restored = $this->detail($admin, $promptId);
        $this->assertCount(1, $restored['images']);
        $this->assertNotSame($v1Ids[0], $restored['images'][0]['id']);
        $this->assertTrue($restored['images'][0]['is_primary']);
    }

    /** BUG 5: partial upload failure leaves one draft with successful images only. */
    public function test_partial_upload_failure_preserves_successful_images_and_allows_clean_retry(): void
    {
        $admin = $this->actor('Super Admin');
        $draft = $this->createDraftPrompt($admin);
        $promptId = (int) $draft['id'];
        $prompt = Prompt::findOrFail($promptId);

        $this->uploadImage($admin, $prompt, ['alt_text' => 'First'])
            ->assertCreated()
            ->assertJsonPath('data.is_primary', true);

        // Simulate the second upload failing (invalid file).
        $bad = new UploadedFile(tempnam(sys_get_temp_dir(), 'p45_bad_'), 12, 'image/svg+xml', UPLOAD_ERR_OK, true);
        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$promptId}/images", ['image' => $bad])
            ->assertUnprocessable();

        $this->assertSame(1, PromptImage::where('prompt_id', $promptId)->where('visibility', 'draft')->count());

        // Retry the failed file only.
        $this->uploadImage($admin, $prompt, ['alt_text' => 'Second'])
            ->assertCreated()
            ->assertJsonPath('data.is_primary', false);

        $detail = $this->detail($admin, $promptId);
        $this->assertCount(2, $detail['images']);
        $this->assertSame(1, count(array_filter($detail['images'], fn ($img) => $img['is_primary'])));
        $this->assertSame(['First', 'Second'], array_column($detail['images'], 'alt_text'));

        $this->actingAs($admin)
            ->postJson("/api/admin/prompts/{$promptId}/publish")
            ->assertOk()
            ->assertJsonPath('data.status', 'published');
    }
}
