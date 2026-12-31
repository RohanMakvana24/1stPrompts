<?php

namespace Tests\Feature;

use App\Models\CatalogPromptRef;
use App\Models\Category;
use App\Models\Tag;
use App\Models\User;
use App\Services\TaxonomyCache;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaxonomyPublicTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
    }

    private function category(array $overrides = []): Category
    {
        return Category::create(array_merge([
            'name' => 'Visible Root',
            'slug' => 'visible-root',
        ], $overrides));
    }

    public function test_public_index_filters_inactive_and_trashed(): void
    {
        $root = $this->category();
        $child = $this->category([
            'name' => 'Visible Child',
            'slug' => 'visible-child',
            'parent_id' => $root->id,
        ]);
        $inactive = $this->category([
            'name' => 'Hidden Root',
            'slug' => 'hidden-root',
            'is_active' => false,
        ]);
        $orphan = $this->category([
            'name' => 'Hidden Child',
            'slug' => 'hidden-child',
            'parent_id' => $inactive->id,
        ]);
        $trashed = $this->category(['name' => 'Deleted Root', 'slug' => 'deleted-root']);
        $trashed->delete();

        $response = $this->getJson('/api/categories')->assertOk();
        $slugs = array_column($response->json('data'), 'slug');

        $this->assertContains('visible-root', $slugs);
        $this->assertContains('visible-child', $slugs);
        $this->assertNotContains('hidden-root', $slugs);
        $this->assertNotContains('hidden-child', $slugs);
        $this->assertNotContains('deleted-root', $slugs);

        // A child under a soft-deleted parent is hidden too. Direct model
        // writes intentionally do not flush the read cache, so clear it
        // first to observe the refreshed listing.
        $root->delete();
        app(TaxonomyCache::class)->flush();
        $this->getJson('/api/categories')
            ->assertOk()
            ->assertJsonMissingPath('data.0');
    }

    public function test_public_index_search_is_uncached(): void
    {
        $this->category();
        $this->category(['name' => 'Searchable Target', 'slug' => 'searchable-target']);

        $this->getJson('/api/categories')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/categories?search=searchable')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'searchable-target');

        // A new row appears immediately in search results even before any
        // cache flush, because searches bypass the cache.
        $this->category(['name' => 'Fresh Find', 'slug' => 'fresh-find']);
        $this->getJson('/api/categories?search=fresh')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_public_cache_is_flushed_on_admin_write(): void
    {
        $this->actingAs($this->actor());
        $this->category();

        // Prime the public cache with a single category.
        $this->getJson('/api/categories')->assertOk()->assertJsonCount(1, 'data');

        // A direct model write does not flush the cache.
        $this->category(['name' => 'Cache Bypass', 'slug' => 'cache-bypass']);
        $this->getJson('/api/categories')->assertJsonCount(1, 'data');

        // An admin API write flushes it, so the listing refreshes.
        $this->postJson('/api/admin/categories', ['name' => 'Api Created', 'slug' => 'api-created'])
            ->assertCreated();
        $this->getJson('/api/categories')->assertJsonCount(3, 'data');
    }

    public function test_public_featured_and_tree_endpoints(): void
    {
        $featured = $this->category(['name' => 'Featured One', 'slug' => 'featured-one', 'is_featured' => true]);
        $this->category(['name' => 'Plain One', 'slug' => 'plain-one']);
        $child = $this->category([
            'name' => 'Featured Child',
            'slug' => 'featured-child',
            'parent_id' => $featured->id,
            'is_featured' => true,
        ]);

        $this->getJson('/api/categories/featured')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $tree = $this->getJson('/api/categories/tree')->assertOk()->json('data');
        $this->assertCount(2, $tree);

        $node = collect($tree)->firstWhere('slug', 'featured-one');
        $this->assertSame('featured-child', $node['children'][0]['slug']);
        $this->assertSame($child->id, $node['children'][0]['id']);

        // Reserved virtual slugs never resolve to a category.
        $this->getJson('/api/categories/all')->assertNotFound();
        $this->getJson('/api/categories/tree')->assertOk();
    }

    public function test_public_show_and_prompt_counts(): void
    {
        $root = $this->category();
        $child = $this->category([
            'name' => 'Show Child',
            'slug' => 'show-child',
            'parent_id' => $root->id,
        ]);
        CatalogPromptRef::create(['slug' => 'counted-prompt', 'title' => 'Counted', 'category_id' => $child->id]);
        CatalogPromptRef::create(['slug' => 'counted-prompt-2', 'title' => 'Counted 2', 'category_id' => $child->id]);

        $this->getJson('/api/categories/visible-root')
            ->assertOk()
            ->assertJsonPath('data.slug', 'visible-root')
            ->assertJsonPath('data.prompt_count', 0)
            ->assertJsonPath('data.children.0.slug', 'show-child')
            ->assertJsonPath('data.children.0.prompt_count', 2);

        $this->getJson('/api/categories/does-not-exist')->assertNotFound();
    }

    public function test_public_show_hides_inactive_ancestors(): void
    {
        $parent = $this->category(['is_active' => false]);
        $child = $this->category([
            'name' => 'Shadowed Child',
            'slug' => 'shadowed-child',
            'parent_id' => $parent->id,
        ]);

        $this->getJson('/api/categories/shadowed-child')->assertNotFound();
        $this->getJson('/api/categories/'.$parent->slug)->assertNotFound();
        $this->assertNotNull($child->fresh());
    }

    public function test_public_tags_visibility_and_show(): void
    {
        $active = Tag::create(['name' => 'Public Tag', 'slug' => 'public-tag']);
        Tag::create(['name' => 'Hidden Tag', 'slug' => 'hidden-tag', 'is_active' => false]);
        $trashed = Tag::create(['name' => 'Gone Tag', 'slug' => 'gone-tag']);
        $trashed->delete();

        $ref = CatalogPromptRef::create(['slug' => 'tagged-public', 'title' => 'Tagged']);
        $active->promptRefs()->attach($ref->id);

        $response = $this->getJson('/api/tags')->assertOk();
        $slugs = array_column($response->json('data'), 'slug');
        $this->assertSame(['public-tag'], $slugs);
        $this->assertSame(1, $response->json('data.0.usage_count'));

        $this->getJson('/api/tags/public-tag')
            ->assertOk()
            ->assertJsonPath('data.slug', 'public-tag')
            ->assertJsonPath('data.usage_count', 1);

        $this->getJson('/api/tags/hidden-tag')->assertNotFound();
        $this->getJson('/api/tags/gone-tag')->assertNotFound();

        $this->getJson('/api/tags?search=public')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    private function actor(): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $user->assignRole('Super Admin');

        return $user;
    }
}
