<?php

namespace Tests\Feature;

use App\Models\CatalogPromptRef;
use App\Models\Category;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class TaxonomyAdminTest extends TestCase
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
            'name' => 'Base Category',
            'slug' => 'base-category',
        ], $overrides));
    }

    public function test_permission_matrix(): void
    {
        $customer = $this->actor('User');
        $this->actingAs($customer);
        $this->getJson('/api/admin/categories')->assertForbidden();
        $this->getJson('/api/admin/tags')->assertForbidden();

        $editor = $this->actor('Editor');
        $this->actingAs($editor);
        $this->getJson('/api/admin/categories')->assertOk();
        $this->getJson('/api/admin/tags')->assertOk();

        $created = $this->postJson('/api/admin/categories', ['name' => 'Editor Cat', 'slug' => 'editor-cat'])
            ->assertCreated()
            ->json('data.id');

        $this->patchJson("/api/admin/categories/{$created}", ['name' => 'Editor Cat Renamed'])->assertOk();
        $this->deleteJson("/api/admin/categories/{$created}")->assertForbidden();
        $this->patchJson("/api/admin/categories/{$created}/status", ['is_active' => false])->assertForbidden();
        $this->patchJson("/api/admin/categories/{$created}/featured", ['is_featured' => true])->assertForbidden();
        $this->postJson('/api/admin/categories/reorder', [
            'items' => [['id' => $created, 'sort_order' => 5]],
        ])->assertForbidden();

        $tag = $this->postJson('/api/admin/tags', ['name' => 'Editor Tag'])->assertCreated()->json('data.id');
        $this->deleteJson("/api/admin/tags/{$tag}")->assertForbidden();
        $this->patchJson("/api/admin/tags/{$tag}/status", ['is_active' => false])->assertForbidden();
        $this->postJson('/api/admin/tags/reorder', [
            'items' => [['id' => $tag, 'sort_order' => 1]],
        ])->assertForbidden();
    }

    public function test_category_create_show_update(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $response = $this->postJson('/api/admin/categories', [
            'name' => 'મોસંબી Offers',
            'description' => 'Citrus promos',
            'icon' => 'store',
            'is_featured' => true,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'મોસંબી Offers')
            ->assertJsonPath('data.slug', 'મોસંબી-offers')
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.is_featured', true);

        $id = $response->json('data.id');

        $this->getJson("/api/admin/categories/{$id}")->assertOk()
            ->assertJsonPath('data.description', 'Citrus promos');

        $this->patchJson("/api/admin/categories/{$id}", [
            'name' => 'Citrus Offers',
            'description' => 'Updated',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Citrus Offers');

        // The slug stays stable when not explicitly supplied.
        $this->assertDatabaseHas('categories', ['id' => $id, 'slug' => 'મોસંબી-offers']);

        $this->assertDatabaseHas('activity_log', ['log_name' => 'categories', 'event' => 'created']);
        $this->assertDatabaseHas('activity_log', ['log_name' => 'categories', 'event' => 'updated']);

        $list = $this->getJson('/api/admin/categories')->assertOk();
        $this->assertSame(1, $list->json('stats.total'));
        $this->assertSame(1, $list->json('stats.active'));
        $this->assertSame(1, $list->json('stats.featured'));
        $this->assertSame(0, $list->json('stats.subcategories'));
    }

    public function test_category_validation(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $this->postJson('/api/admin/categories', ['name' => 'Shared', 'slug' => 'shared'])
            ->assertCreated();

        $parent = Category::where('slug', 'shared')->firstOrFail();

        $this->postJson('/api/admin/categories', ['name' => 'shared', 'slug' => 'shared-2'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        // The same name is allowed under a different parent.
        $this->postJson('/api/admin/categories', [
            'name' => 'Shared',
            'slug' => 'shared-child',
            'parent_id' => $parent->id,
        ])->assertCreated();

        $this->postJson('/api/admin/categories', ['name' => 'Reserved', 'slug' => 'all'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('slug');

        $this->postJson('/api/admin/categories', ['name' => 'Bad Icon', 'slug' => 'bad-icon', 'icon' => 'not-an-icon'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('icon');

        $this->patchJson("/api/admin/categories/{$parent->id}", ['parent_id' => $parent->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('parent_id');

        $child = Category::where('slug', 'shared-child')->firstOrFail();
        $this->patchJson("/api/admin/categories/{$parent->id}", ['parent_id' => $child->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('parent_id');

        // A trashed duplicate blocks a new row until it is restored.
        $temp = $this->category(['name' => 'Temporary', 'slug' => 'temporary']);
        $this->deleteJson("/api/admin/categories/{$temp->id}")->assertOk();
        $this->postJson('/api/admin/categories', ['name' => 'Temporary', 'slug' => 'temporary'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        $this->postJson('/api/admin/categories', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'slug']);
    }

    public function test_privileged_fields_stripped_without_permission(): void
    {
        $this->actingAs($this->actor('Editor'));

        $id = $this->postJson('/api/admin/categories', [
            'name' => 'Privileged',
            'slug' => 'privileged',
            'is_active' => false,
            'is_featured' => true,
            'sort_order' => 99,
        ])->assertCreated()->json('data.id');

        $category = Category::findOrFail($id);
        $this->assertNotSame(99, $category->sort_order);
        $this->assertTrue($category->is_active);
        $this->assertFalse($category->is_featured);

        $this->patchJson("/api/admin/categories/{$id}", ['is_active' => false])->assertOk();
        $this->assertTrue($category->fresh()->is_active);
    }

    public function test_category_delete_and_restore_protection(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $parent = $this->category();
        $child = $this->category([
            'name' => 'Child',
            'slug' => 'child',
            'parent_id' => $parent->id,
        ]);

        $this->deleteJson("/api/admin/categories/{$parent->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('category');

        $this->deleteJson("/api/admin/categories/{$child->id}")->assertOk();
        $this->deleteJson("/api/admin/categories/{$parent->id}")->assertOk();
        $this->assertSoftDeleted('categories', ['id' => $parent->id]);

        $this->postJson("/api/admin/categories/{$parent->id}/restore")->assertOk();
        $this->assertDatabaseHas('categories', ['id' => $parent->id, 'deleted_at' => null]);

        // Prompt references block deletion until they are reassigned.
        $used = $this->category(['name' => 'Used', 'slug' => 'used']);
        $ref = CatalogPromptRef::create(['slug' => 'prompt-one', 'title' => 'One', 'category_id' => $used->id]);

        $this->deleteJson("/api/admin/categories/{$used->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('category');

        $ref->delete();
        $this->deleteJson("/api/admin/categories/{$used->id}")->assertOk();

        // Restoring a subcategory requires its parent first.
        $parentTwo = $this->category(['name' => 'Parent Two', 'slug' => 'parent-two']);
        $childTwo = $this->category([
            'name' => 'Child Two',
            'slug' => 'child-two',
            'parent_id' => $parentTwo->id,
        ]);
        $this->deleteJson("/api/admin/categories/{$childTwo->id}")->assertOk();
        $this->deleteJson("/api/admin/categories/{$parentTwo->id}")->assertOk();

        $this->postJson("/api/admin/categories/{$childTwo->id}/restore")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('category');

        $this->postJson("/api/admin/categories/{$parentTwo->id}/restore")->assertOk();
        $this->postJson("/api/admin/categories/{$childTwo->id}/restore")->assertOk();
    }

    public function test_status_featured_list_filters_and_tree(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $active = $this->category();
        $inactive = $this->category(['name' => 'Dormant', 'slug' => 'dormant', 'is_active' => false]);

        $this->patchJson("/api/admin/categories/{$inactive->id}/status", ['is_active' => true])
            ->assertOk()
            ->assertJsonPath('data.is_active', true);

        $this->patchJson("/api/admin/categories/{$inactive->id}/status", ['is_active' => false])->assertOk();

        $this->patchJson("/api/admin/categories/{$active->id}/featured", ['is_featured' => true])
            ->assertOk()
            ->assertJsonPath('data.is_featured', true);

        $this->getJson('/api/admin/categories?status=inactive')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'dormant');

        $this->getJson('/api/admin/categories?featured=featured')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'base-category');

        $this->getJson('/api/admin/categories?parent=root')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/admin/categories?search=dorman')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/admin/categories?trashed=only')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $child = $this->category(['name' => 'Nested', 'slug' => 'nested', 'parent_id' => $active->id]);
        $this->getJson('/api/admin/categories?parent='.$active->id)
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $tree = $this->getJson('/api/admin/categories/tree')->assertOk()->json('data');
        $slugs = array_column($tree, 'slug');
        $this->assertContains('base-category', $slugs);
        $this->assertContains('dormant', $slugs);

        $nested = collect($tree)->firstWhere('slug', 'base-category');
        $this->assertSame('nested', $nested['children'][0]['slug']);
        $this->assertSame($child->id, $nested['children'][0]['id']);
    }

    public function test_reorder_and_bulk_actions(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $first = $this->category(['sort_order' => 1]);
        $second = $this->category(['name' => 'Second', 'slug' => 'second', 'sort_order' => 2]);

        $this->postJson('/api/admin/categories/reorder', [
            'items' => [
                ['id' => $second->id, 'sort_order' => 1],
                ['id' => $first->id, 'sort_order' => 2],
            ],
        ])->assertOk();

        $this->assertSame(1, $second->fresh()->sort_order);
        $this->assertSame(2, $first->fresh()->sort_order);

        // Siblings from different parents cannot be reordered together.
        $other = $this->category(['name' => 'Other', 'slug' => 'other', 'parent_id' => $first->id]);
        $this->postJson('/api/admin/categories/reorder', [
            'items' => [
                ['id' => $first->id, 'sort_order' => 3],
                ['id' => $other->id, 'sort_order' => 1],
            ],
        ])->assertUnprocessable();

        $this->postJson('/api/admin/categories/bulk-action', [
            'action' => 'deactivate',
            'ids' => [$second->id],
        ])->assertOk()->assertJsonPath('data.updated', 1);
        $this->assertFalse($second->fresh()->is_active);

        $this->postJson('/api/admin/categories/bulk-action', [
            'action' => 'feature',
            'ids' => [$first->id, $second->id],
        ])->assertOk();
        $this->assertTrue($first->fresh()->is_featured);
        $this->assertTrue($second->fresh()->is_featured);

        $this->postJson('/api/admin/categories/bulk-action', [
            'action' => 'bogus',
            'ids' => [$first->id],
        ])->assertUnprocessable();
    }

    public function test_category_image_upload(): void
    {
        Storage::fake('public');
        $this->actingAs($this->actor('Super Admin'));

        $category = $this->category();

        $this->postJson("/api/admin/categories/{$category->id}/image", [
            'image' => UploadedFile::fake()->image('cover.jpg', 400, 300),
        ])->assertOk()
            ->assertJsonPath('data.image_path', fn ($path) => str_starts_with((string) $path, 'categories/'))
            ->assertJsonPath('data.image_url', fn ($url) => str_contains((string) $url, '/storage/categories/'));

        $firstPath = $category->fresh()->image_path;
        Storage::disk('public')->assertExists($firstPath);

        // Replacing the image removes the previous file.
        $this->postJson("/api/admin/categories/{$category->id}/image", [
            'image' => UploadedFile::fake()->image('cover2.png', 200, 200),
        ])->assertOk();
        Storage::disk('public')->assertMissing($firstPath);
        Storage::disk('public')->assertExists($category->fresh()->image_path);

        // Non-image payloads are rejected before anything is stored.
        $this->postJson("/api/admin/categories/{$category->id}/image", [
            'image' => UploadedFile::fake()->create('evil.txt', 20, 'text/plain'),
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('image');

        $stored = $category->fresh()->image_path;
        $this->deleteJson("/api/admin/categories/{$category->id}/image")->assertOk();
        $this->assertNull($category->fresh()->image_path);
        Storage::disk('public')->assertMissing($stored);
    }

    public function test_tag_crud_and_validation(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $id = $this->postJson('/api/admin/tags', ['name' => 'Summer Sale', 'description' => 'Seasonal'])
            ->assertCreated()
            ->assertJsonPath('data.slug', 'summer-sale')
            ->json('data.id');

        $this->getJson("/api/admin/tags/{$id}")->assertOk()->assertJsonPath('data.description', 'Seasonal');

        // Duplicate detection is case-insensitive.
        $this->postJson('/api/admin/tags', ['name' => 'SUMMER SALE'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        $this->patchJson("/api/admin/tags/{$id}", ['name' => 'Winter Sale', 'slug' => 'winter-sale'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Winter Sale');

        $list = $this->getJson('/api/admin/tags?search=winter')->assertOk();
        $this->assertSame(1, $list->json('stats.total'));
        $this->assertSame(1, $list->json('stats.active'));
        $this->assertSame(0, $list->json('stats.used'));

        $this->postJson('/api/admin/tags', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'slug']);
    }

    public function test_tag_delete_restore_and_usage_protection(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $tag = Tag::create(['name' => 'Used Tag', 'slug' => 'used-tag']);
        $ref = CatalogPromptRef::create(['slug' => 'tagged-prompt', 'title' => 'Tagged']);
        $tag->promptRefs()->attach($ref->id);

        $this->deleteJson("/api/admin/tags/{$tag->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('tag');

        $tag->promptRefs()->detach();
        $this->deleteJson("/api/admin/tags/{$tag->id}")->assertOk();
        $this->assertSoftDeleted('tags', ['id' => $tag->id]);

        $this->postJson("/api/admin/tags/{$tag->id}/restore")->assertOk();
        $this->assertDatabaseHas('tags', ['id' => $tag->id, 'deleted_at' => null]);

        // A deleted duplicate blocks re-creation until restored.
        $this->deleteJson("/api/admin/tags/{$tag->id}")->assertOk();
        $this->postJson('/api/admin/tags', ['name' => 'used tag'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');
    }

    public function test_tag_bulk_create_reorder_and_status(): void
    {
        $this->actingAs($this->actor('Super Admin'));

        $this->postJson('/api/admin/tags/bulk-create', [
            'input' => 'alpha, beta ,, ALPHA',
        ])->assertCreated()
            ->assertJsonPath('data.created', fn ($created) => count($created) === 2);

        $this->assertDatabaseHas('tags', ['name' => 'alpha']);
        $this->assertDatabaseHas('tags', ['name' => 'beta']);

        $second = $this->postJson('/api/admin/tags/bulk-create', ['input' => 'alpha, gamma'])
            ->assertSuccessful()
            ->assertJsonPath('data.created', fn ($created) => count($created) === 1);
        $this->assertCount(1, $second->json('data.skipped'));

        $alpha = Tag::where('slug', 'alpha')->firstOrFail();
        $beta = Tag::where('slug', 'beta')->firstOrFail();
        $gamma = Tag::where('slug', 'gamma')->firstOrFail();

        $alpha->update(['sort_order' => 1]);
        $beta->update(['sort_order' => 2]);
        $gamma->update(['sort_order' => 3]);

        $this->postJson('/api/admin/tags/reorder', [
            'items' => [
                ['id' => $gamma->id, 'sort_order' => 1],
                ['id' => $alpha->id, 'sort_order' => 2],
            ],
        ])->assertOk();
        $this->assertSame(1, $gamma->fresh()->sort_order);

        $this->postJson('/api/admin/tags/bulk-action', [
            'action' => 'deactivate',
            'ids' => [$alpha->id, $beta->id],
        ])->assertOk()->assertJsonPath('data.updated', 2);
        $this->assertFalse($alpha->fresh()->is_active);

        $this->patchJson("/api/admin/tags/{$beta->id}/status", ['is_active' => true])
            ->assertOk()
            ->assertJsonPath('data.is_active', true);
    }

    public function test_taxonomy_import_command(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'taxonomy');
        $backup = file_get_contents($file);

        try {
            file_put_contents($file, json_encode([
                'categories' => [
                    ['name' => 'Imported Cat', 'slug' => 'imported-cat', 'icon' => 'store', 'description' => 'From file'],
                ],
                'tags' => [
                    ['name' => 'Imported Tag', 'slug' => 'imported-tag'],
                ],
            ]));

            $this->artisan('catalog:import-taxonomy', ['file' => $file])->assertSuccessful();
            $this->assertDatabaseCount('categories', 0);
            $this->assertDatabaseCount('tags', 0);

            $this->artisan('catalog:import-taxonomy', ['file' => $file, '--apply' => true])->assertSuccessful();
            $this->assertDatabaseCount('categories', 1);
            $this->assertDatabaseCount('tags', 1);
            $this->assertDatabaseHas('categories', ['slug' => 'imported-cat', 'description' => 'From file']);

            // Re-importing is idempotent.
            $this->artisan('catalog:import-taxonomy', ['file' => $file, '--apply' => true])->assertSuccessful();
            $this->assertDatabaseCount('categories', 1);

            // Reserved slugs and unknown icons are rejected.
            file_put_contents($file, json_encode([
                'categories' => [['name' => 'Reserved', 'slug' => 'all']],
            ]));
            $this->artisan('catalog:import-taxonomy', ['file' => $file])->assertFailed();

            file_put_contents($file, json_encode([
                'categories' => [['name' => 'Bad Icon', 'slug' => 'bad-icon', 'icon' => 'nope']],
            ]));
            $this->artisan('catalog:import-taxonomy', ['file' => $file])->assertFailed();
        } finally {
            file_put_contents($file, $backup ?: '');
            unlink($file);
        }
    }

    public function test_import_preserves_edits_and_maps_real_prompt_references(): void
    {
        $args = ['file' => database_path('imports/taxonomy.json'), '--apply' => true];
        $this->artisan('catalog:import-taxonomy', $args)->assertSuccessful();
        $category = Category::whereSlug('fashion')->firstOrFail();
        $category->update(['name' => 'Edited name']);
        $this->artisan('catalog:import-taxonomy', $args)->assertSuccessful();
        $this->assertSame('Edited name', $category->fresh()->name);
        $this->assertDatabaseCount('catalog_prompt_refs', 9);
        $this->assertSame(2, $category->promptRefs()->count());
        $this->assertSame(3, Tag::whereSlug('minimalist')->firstOrFail()->promptRefs()->count());
        $this->actingAs($this->actor('Admin'))->patchJson('/api/admin/categories/'.$category->id, ['name' => 'Edited name', 'slug' => 'new-link'])->assertUnprocessable();
    }

    public function test_upgrade_keeps_custom_permissions_and_restricts_legacy_editor(): void
    {
        $role = Role::findByName('Editor', 'web');
        $role->givePermissionTo(['categories.delete', 'tags.delete', 'users.view']);
        foreach ([true, false, false] as $dry) {
            $this->artisan('rbac:sync', ['--dry-run' => $dry, '--restrict-legacy-editor' => true])->assertSuccessful();
            $this->assertSame($dry, $role->fresh()->hasPermissionTo('tags.delete'));
            $this->assertTrue($role->fresh()->hasPermissionTo('users.view'));
        }
    }
}
