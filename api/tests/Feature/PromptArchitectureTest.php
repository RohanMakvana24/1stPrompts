<?php

namespace Tests\Feature;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use App\Models\CatalogPromptRef;
use App\Models\Category;
use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\PromptVersion;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use InvalidArgumentException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PromptArchitectureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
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

    public function test_prompt_defaults_and_unique_slug_constraint(): void
    {
        $prompt = Prompt::factory()->create(['slug' => 'unique-festival-poster']);

        $this->assertSame(PromptStatus::Draft, $prompt->status);
        $this->assertSame(PromptAccessType::Free, $prompt->access_type);
        $this->assertSame(PromptType::Standard, $prompt->prompt_type);
        $this->assertFalse($prompt->is_featured);
        $this->assertFalse($prompt->is_trending);
        $this->assertFalse($prompt->allow_customization);
        $this->assertSame(0, $prompt->view_count);
        $this->assertSame(0, $prompt->copy_count);
        $this->assertSame(0, $prompt->favorite_count);

        $this->expectException(QueryException::class);
        Prompt::factory()->create(['slug' => 'unique-festival-poster']);
    }

    public function test_category_and_tag_relationships_and_duplicate_pivot_prevention(): void
    {
        $parent = $this->category(['name' => 'Food', 'slug' => 'food']);
        $child = $this->category(['name' => 'Pizza', 'slug' => 'pizza', 'parent_id' => $parent->id]);
        $tagA = $this->tag(['name' => 'Festive', 'slug' => 'festive']);
        $tagB = $this->tag(['name' => 'Offer', 'slug' => 'offer']);

        $prompt = Prompt::factory()->create(['category_id' => $child->id]);
        $prompt->tags()->attach([$tagA->id, $tagB->id]);

        $this->assertTrue($prompt->category->is($child));
        $this->assertTrue($child->prompts->contains($prompt));
        $this->assertCount(2, $prompt->tags);
        $this->assertTrue($tagA->prompts->contains($prompt));

        $this->expectException(QueryException::class);
        DB::table('prompt_tag')->insert([
            'prompt_id' => $prompt->id,
            'tag_id' => $tagA->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_multiple_preview_images_and_single_primary_enforcement(): void
    {
        $prompt = Prompt::factory()->create();
        $first = PromptImage::factory()->primary()->create([
            'prompt_id' => $prompt->id,
            'sort_order' => 1,
        ]);
        $second = PromptImage::factory()->create([
            'prompt_id' => $prompt->id,
            'sort_order' => 2,
        ]);

        $this->assertCount(2, $prompt->images);
        $this->assertTrue($prompt->primaryImage->is($first));
        $this->assertSame('local', $first->disk);
        $this->assertStringStartsWith('prompts/', $second->path);

        $this->expectException(QueryException::class);
        PromptImage::factory()->primary()->create(['prompt_id' => $prompt->id]);
    }

    public function test_version_creation_uniqueness_and_draft_published_isolation(): void
    {
        $author = $this->actor('Admin');
        $prompt = Prompt::factory()->published()->create([
            'created_by' => $author->id,
            'updated_by' => $author->id,
        ]);

        $v1 = PromptVersion::factory()->create([
            'prompt_id' => $prompt->id,
            'version_number' => 1,
            'template_content' => 'Published v1 template',
            'created_by' => $author->id,
        ]);

        $v2 = PromptVersion::factory()->withCustomizationSchema()->create([
            'prompt_id' => $prompt->id,
            'version_number' => 2,
            'created_by' => $author->id,
        ]);

        $prompt->update([
            'published_version_id' => $v1->id,
            'draft_version_id' => $v2->id,
        ]);

        $prompt->refresh();

        $this->assertSame('Published v1 template', $prompt->publishedVersion->template_content);
        $this->assertStringContainsString('{{business_name}}', $prompt->draftVersion->template_content);
        $this->assertSame('business_name', $prompt->draftVersion->customization_schema['fields'][0]['key']);
        $this->assertTrue($prompt->publishedVersion->creator->is($author));
        $this->assertCount(2, $prompt->versions);

        // Modifying the draft version leaves the published version untouched.
        $v2->update(['template_content' => 'Updated draft v2 template']);
        $this->assertSame('Published v1 template', $prompt->fresh()->publishedVersion->template_content);

        // Duplicate version number per prompt must fail.
        $this->expectException(QueryException::class);
        PromptVersion::factory()->create([
            'prompt_id' => $prompt->id,
            'version_number' => 1,
        ]);
    }

    public function test_cross_prompt_version_reference_is_prevented(): void
    {
        $promptA = Prompt::factory()->create();
        $promptB = Prompt::factory()->create();

        $versionB = PromptVersion::factory()->create([
            'prompt_id' => $promptB->id,
            'version_number' => 1,
        ]);

        $this->expectException(InvalidArgumentException::class);
        $promptA->update(['published_version_id' => $versionB->id]);
    }

    public function test_cross_prompt_draft_version_reference_is_prevented(): void
    {
        $promptA = Prompt::factory()->create();
        $promptB = Prompt::factory()->create();

        $versionB = PromptVersion::factory()->create([
            'prompt_id' => $promptB->id,
            'version_number' => 1,
        ]);

        $this->expectException(InvalidArgumentException::class);
        $promptA->update(['draft_version_id' => $versionB->id]);
    }

    public function test_soft_delete_and_restore(): void
    {
        $prompt = Prompt::factory()->create();
        $prompt->delete();

        $this->assertSoftDeleted($prompt);
        $this->assertNull(Prompt::find($prompt->id));
        $this->assertNotNull(Prompt::withTrashed()->find($prompt->id));

        $prompt->restore();
        $this->assertNotNull(Prompt::find($prompt->id));
    }

    public function test_query_scopes_and_public_visibility_rules(): void
    {
        $activeParent = $this->category(['name' => 'Active Parent', 'is_active' => true]);
        $activeChild = $this->category(['name' => 'Active Child', 'parent_id' => $activeParent->id, 'is_active' => true]);

        $inactiveParent = $this->category(['name' => 'Inactive Parent', 'is_active' => false]);
        $childOfInactive = $this->category(['name' => 'Hidden Child', 'parent_id' => $inactiveParent->id, 'is_active' => true]);

        $deletedParent = $this->category(['name' => 'Deleted Parent', 'is_active' => true]);
        $childOfDeleted = $this->category(['name' => 'Orphan Child', 'parent_id' => $deletedParent->id, 'is_active' => true]);
        $deletedParent->delete();

        $visible = Prompt::factory()->published()->featured()->create([
            'category_id' => $activeChild->id,
            'sort_order' => 2,
            'published_at' => now()->subHour(),
        ]);
        $visibleVersion = PromptVersion::factory()->create(['prompt_id' => $visible->id, 'version_number' => 1]);
        $visible->update(['published_version_id' => $visibleVersion->id]);

        $scheduled = Prompt::factory()->published()->trending()->premium()->create([
            'category_id' => $activeChild->id,
            'sort_order' => 1,
            'published_at' => now()->addDay(),
        ]);
        $scheduledVersion = PromptVersion::factory()->create(['prompt_id' => $scheduled->id, 'version_number' => 1]);
        $scheduled->update(['published_version_id' => $scheduledVersion->id]);

        $noVersion = Prompt::factory()->published()->create([
            'category_id' => $activeChild->id,
            'published_at' => now()->subHour(),
        ]);

        $hiddenByInactiveParent = Prompt::factory()->published()->create([
            'category_id' => $childOfInactive->id,
            'published_at' => now()->subHour(),
        ]);
        $hiddenParentVer = PromptVersion::factory()->create(['prompt_id' => $hiddenByInactiveParent->id, 'version_number' => 1]);
        $hiddenByInactiveParent->update(['published_version_id' => $hiddenParentVer->id]);

        $hiddenByDeletedParent = Prompt::factory()->published()->create([
            'category_id' => $childOfDeleted->id,
            'published_at' => now()->subHour(),
        ]);
        $hiddenDeletedVer = PromptVersion::factory()->create(['prompt_id' => $hiddenByDeletedParent->id, 'version_number' => 1]);
        $hiddenByDeletedParent->update(['published_version_id' => $hiddenDeletedVer->id]);

        $draft = Prompt::factory()->create(['category_id' => $activeChild->id]);
        $archived = Prompt::factory()->archived()->create(['category_id' => $activeChild->id]);

        $this->assertSame([$visible->id], Prompt::visibleToPublic()->pluck('id')->all());
        $this->assertSame(1, Prompt::draft()->count());
        $this->assertSame(1, Prompt::archived()->count());
        $this->assertSame(5, Prompt::published()->count());
        $this->assertSame([$visible->id], Prompt::featured()->pluck('id')->all());
        $this->assertSame([$scheduled->id], Prompt::trending()->pluck('id')->all());
        $this->assertSame([$scheduled->id], Prompt::premium()->pluck('id')->all());
        $this->assertSame(6, Prompt::free()->count());
        $this->assertSame($scheduled->id, Prompt::ordered()->whereIn('id', [$visible->id, $scheduled->id])->first()->id);
        $this->assertNotNull($noVersion->id);
        $this->assertNotNull($draft->id);
        $this->assertNotNull($archived->id);

        $this->getJson('/api/catalog/prompts')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', $visible->slug);
        foreach ([$draft, $archived, $scheduled, $hiddenByInactiveParent, $hiddenByDeletedParent, $noVersion] as $hidden) {
            $this->getJson('/api/catalog/prompts/'.$hidden->slug)->assertNotFound();
        }
        $visible->update(['access_type' => 'premium']);
        $this->getJson('/api/catalog/prompts/'.$visible->slug)->assertOk()
            ->assertJsonPath('data.prompt_text', '');
        $visible->delete();
        $this->getJson('/api/catalog/prompts/'.$visible->slug)->assertNotFound();
        $this->getJson('/api/catalog/prompts')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_customer_customization_favorites_history_and_entitlements(): void
    {
        $prompt = Prompt::factory()->published()->create([
            'category_id' => $this->category(['is_active' => true])->id,
            'published_at' => now()->subHour(), 'access_type' => 'free',
            'prompt_type' => 'customizable', 'allow_customization' => true,
        ]);
        $v = PromptVersion::factory()->create([
            'prompt_id' => $prompt->id, 'version_number' => 1,
            'template_content' => 'Greeting for {{salon_name}}', 'negative_prompt' => 'Avoid covering {{salon_name}}.',
            'customization_schema' => ['fields' => [
                ['key' => 'salon_name', 'type' => 'text', 'label' => 'Salon', 'required' => true],
            ]],
        ]);
        $prompt->update(['published_version_id' => $v->id]);
        $detail = '/api/catalog/prompts/'.$prompt->slug;
        $copy = '/api/catalog/copies/'.$prompt->id;
        $favorite = '/api/catalog/favorites/'.$prompt->id;
        $payload = ['version' => $v->id, 'values' => ['salon_name' => 'Saffron Salon']];
        $this->getJson($detail)->assertOk()->assertJsonPath('data.fields.0.key', 'salon_name');
        $this->postJson($copy, $payload)->assertUnauthorized();
        $user = User::factory()->create(['is_active' => true, 'plan' => 'free']);
        $this->actingAs($user);
        $this->putJson($favorite)->assertNoContent();
        $this->putJson($favorite)->assertNoContent();
        $this->getJson('/api/catalog/activity')->assertJsonCount(1, 'favorites');
        $this->postJson($copy, ['version' => $v->id])->assertUnprocessable();
        $this->postJson($copy, ['version' => $v->id + 1])->assertConflict();
        $this->postJson($copy, $payload)->assertOk()->assertJsonPath('text', "Greeting for Saffron Salon\n\nNegative prompt\nAvoid covering Saffron Salon.");
        $entry = $this->getJson('/api/catalog/activity')->assertJsonCount(1, 'history')->json('history.0.id');
        $this->postJson($copy, ['version' => $v->id, 'history_id' => $entry])->assertOk()
            ->assertJsonPath('text', "Greeting for Saffron Salon\n\nNegative prompt\nAvoid covering Saffron Salon.")->assertJsonPath('remaining', 0);
        $this->postJson($copy, $payload)->assertStatus(429);
        $prompt->update(['access_type' => 'premium']);
        $this->getJson($detail)->assertJsonPath('data.prompt_text', '');
        $this->postJson($copy, $payload)->assertForbidden();
        $this->getJson('/api/catalog/activity')->assertJsonCount(0, 'history');
        $other = User::factory()->create(['plan' => 'pro', 'is_active' => true]);
        $this->actingAs($other);
        $this->getJson($detail)->assertOk()->assertJsonPath('data.prompt_text', 'Greeting for {{salon_name}}');
        $this->getJson('/api/catalog/activity')->assertJsonCount(0, 'favorites')->assertJsonCount(0, 'history');
        $this->postJson($copy, ['version' => $v->id, 'history_id' => $entry])->assertNotFound();
        $this->postJson($copy, $payload)->assertOk()->assertJsonPath('text', "Greeting for Saffron Salon\n\nNegative prompt\nAvoid covering Saffron Salon.");
        $next = PromptVersion::factory()->create([
            'prompt_id' => $prompt->id, 'version_number' => 2, 'template_content' => 'Updated published artwork',
        ]);
        $prompt->update(['draft_version_id' => $next->id]);
        $this->getJson($detail)->assertJsonPath('data.version', $v->id);
        $prompt->update(['published_version_id' => $next->id, 'prompt_type' => 'standard', 'allow_customization' => false]);
        $this->getJson($detail)->assertJsonPath('data.prompt_text', 'Updated published artwork');
        $this->postJson($copy, ['version' => $next->id])->assertOk()->assertJsonPath('text', 'Updated published artwork');
        $prompt->delete();
        $this->postJson($copy, $payload)->assertNotFound();
    }

    public function test_premium_template_content_is_hidden_in_default_serialization(): void
    {
        $prompt = Prompt::factory()->published()->premium()->create();
        $version = PromptVersion::factory()->withCustomizationSchema()->create([
            'prompt_id' => $prompt->id,
            'version_number' => 1,
            'template_content' => 'SECRET_PREMIUM_TEMPLATE_TEXT',
            'negative_prompt' => 'SECRET_NEGATIVE',
        ]);
        $prompt->update(['published_version_id' => $version->id]);

        $payload = $prompt->fresh()->load('publishedVersion')->toArray();

        $this->assertArrayNotHasKey('template_content', $payload['published_version']);
        $this->assertArrayNotHasKey('negative_prompt', $payload['published_version']);
        $this->assertArrayNotHasKey('customization_schema', $payload['published_version']);
        $this->assertArrayNotHasKey('settings', $payload['published_version']);
        $this->assertStringNotContainsString('SECRET_PREMIUM_TEMPLATE_TEXT', json_encode($payload));
    }

    public function test_role_permissions_and_editor_restrictions(): void
    {
        $superAdmin = $this->actor('Super Admin');
        $admin = $this->actor('Admin');
        $editor = $this->actor('Editor');
        $customer = $this->actor('User');

        $draftPrompt = Prompt::factory()->create();
        $publishedPrompt = Prompt::factory()->published()->create();
        $publishedVersion = PromptVersion::factory()->create([
            'prompt_id' => $publishedPrompt->id,
            'version_number' => 1,
        ]);
        $publishedPrompt->update(['published_version_id' => $publishedVersion->id]);

        $premiumDraft = Prompt::factory()->premium()->create();
        $premiumDraftVersion = PromptVersion::factory()->create([
            'prompt_id' => $premiumDraft->id,
            'version_number' => 1,
        ]);
        $freeDraftVersion = PromptVersion::factory()->create([
            'prompt_id' => $draftPrompt->id,
            'version_number' => 1,
        ]);

        // Super Admin and Admin have full prompt control.
        foreach ([$superAdmin, $admin] as $user) {
            $this->assertTrue(Gate::forUser($user)->allows('viewAny', Prompt::class));
            $this->assertTrue(Gate::forUser($user)->allows('create', Prompt::class));
            $this->assertTrue(Gate::forUser($user)->allows('update', $publishedPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('publish', $draftPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('archive', $publishedPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('delete', $publishedPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('restore', $publishedPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('manageAccess', $draftPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('manageImages', $publishedPrompt));
            $this->assertTrue(Gate::forUser($user)->allows('viewVersions', [$publishedPrompt, $publishedVersion]));
            $this->assertTrue(Gate::forUser($user)->allows('restoreVersions', $publishedPrompt));
        }

        // Editor restrictions.
        $this->assertTrue(Gate::forUser($editor)->allows('viewAny', Prompt::class));
        $this->assertTrue(Gate::forUser($editor)->allows('create', Prompt::class));
        $this->assertTrue(Gate::forUser($editor)->allows('update', $draftPrompt));
        $this->assertTrue(Gate::forUser($editor)->allows('duplicate', $draftPrompt));
        $this->assertTrue(Gate::forUser($editor)->allows('manageImages', $draftPrompt));
        $this->assertTrue(Gate::forUser($editor)->allows('viewVersions', [$draftPrompt, $freeDraftVersion]));

        $this->assertFalse(Gate::forUser($editor)->allows('update', $publishedPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('manageImages', $publishedPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('publish', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('archive', $publishedPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('delete', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('restore', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('reorder', Prompt::class));
        $this->assertFalse(Gate::forUser($editor)->allows('manageFeatured', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('manageTrending', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('manageAccess', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('restoreVersions', $draftPrompt));
        $this->assertFalse(Gate::forUser($editor)->allows('viewVersions', [$publishedPrompt, $publishedVersion]));
        $this->assertFalse(Gate::forUser($editor)->allows('viewVersions', [$premiumDraft, $premiumDraftVersion]));

        // Customer has zero admin prompt permissions.
        $this->assertFalse(Gate::forUser($customer)->allows('viewAny', Prompt::class));
        $this->assertFalse(Gate::forUser($customer)->allows('create', Prompt::class));
        $this->assertFalse(Gate::forUser($customer)->allows('view', $draftPrompt));
    }

    public function test_permission_sync_is_idempotent_and_preserves_custom_grants(): void
    {
        $editor = Role::findByName('Editor', 'web');
        $customPerm = Permission::findOrCreate('reports.view', 'web');
        $editor->givePermissionTo($customPerm);

        $beforeCount = Permission::where('guard_name', 'web')->count();

        Artisan::call('rbac:sync', ['--dry-run' => true]);
        Artisan::call('rbac:sync');
        Artisan::call('rbac:sync');

        $this->assertSame($beforeCount, Permission::where('guard_name', 'web')->count());
        $this->assertTrue($editor->fresh()->hasPermissionTo('reports.view'));
        $this->assertFalse($editor->fresh()->hasPermissionTo('prompts.publish'));
        $this->assertFalse($editor->fresh()->hasPermissionTo('prompts.delete'));
    }

    public function test_phase_3_catalog_prompt_refs_remain_compatible(): void
    {
        $category = $this->category(['name' => 'Jewellery', 'slug' => 'jewellery-compat']);
        $tag = $this->tag(['name' => 'Gold', 'slug' => 'gold-compat']);

        $ref = CatalogPromptRef::create([
            'external_id' => 'prm-compat-001',
            'slug' => 'royal-gold-compat-ad',
            'title' => 'Royal Gold Ad',
            'category_id' => $category->id,
        ]);
        $ref->tags()->attach($tag->id);

        $prompt = Prompt::factory()->create([
            'slug' => 'royal-gold-real-ad',
            'category_id' => $category->id,
        ]);
        $prompt->tags()->attach($tag->id);

        $this->assertCount(1, $category->promptRefs);
        $this->assertCount(1, $category->prompts);
        $this->assertCount(1, $tag->promptRefs);
        $this->assertCount(1, $tag->prompts);
    }
}
