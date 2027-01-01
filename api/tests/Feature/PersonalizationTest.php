<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Prompt;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class PersonalizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_logo_only_poster_has_one_input_and_two_references(): void
    {
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
        foreach (['local', 'public', 'media'] as $disk) {
            Storage::fake($disk);
        }
        Category::firstOrCreate(['slug' => 'restaurant'], ['name' => 'Restaurant', 'is_active' => true]);
        $admin = User::factory()->create(['is_active' => true])->assignRole('Super Admin');
        $this->artisan('catalog:install-pizza', ['actor' => $admin->email, '--logo-only' => true])->assertSuccessful();
        $p = Prompt::visibleToPublic()->where('slug', 'pizza-hut-offer')->firstOrFail();
        $this->assertCount(1, $p->publishedVersion->customization_schema['fields']);
        $this->actingAs(User::factory()->create());
        $copy = '/api/catalog/copies/'.$p->id;
        $data = ['version' => $p->published_version_id, 'share_links' => true, 'consent' => true];
        $this->postJson($copy, $data)->assertUnprocessable();
        $logo = $this->postJson('/api/media', ['role' => 'logo', 'file' => UploadedFile::fake()->image('logo.png')])->assertCreated()->json('id');
        $text = $this->postJson($copy, $data + ['media' => ['brand_logo' => $logo]])->assertOk()->json('text');
        $this->assertStringContainsString("Image 1 — original poster\n", $text);
        $this->assertStringNotContainsString('X-Amz-', $text);
        $this->assertStringContainsString("Image 2 — replacement logo\n", $text);
        $this->assertStringContainsString('HTTP GET', $text);
        $this->assertStringNotContainsString('Attachment 1', $text);
        $this->assertStringNotContainsString('request that file before editing', $text);
        preg_match_all('~^https?://\S+$~m', $text, $links);
        $this->assertCount(2, $links[0]);
        foreach ($links[0] as $link) {
            $this->assertMatchesRegularExpression('~/media/[a-f0-9]{48}\.webp$~', $link);
            $this->call('HEAD', $link)->assertOk()->assertHeader('Content-Type', 'image/webp');
            $this->get($link)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        }
        $payload = ['version' => $p->published_version_id, 'media' => ['brand_logo' => $logo]];
        config(['app.unlimited_local_copies' => true]);
        $this->postJson($copy, $payload)->assertOk()->assertJsonPath('remaining', 0);
        $this->postJson($copy, $payload)->assertStatus(429);
        config(['app.env' => 'local']);
        $this->postJson($copy, $payload)->assertOk()->assertJsonPath('remaining', null);
        $this->getJson('/api/catalog/activity')->assertOk()->assertJsonPath('remaining', null);
        config(['app.env' => 'testing']);
        $this->travel(15)->minutes();
        foreach ($links[0] as $link) {
            $this->get($link)->assertNotFound();
        }
        $this->assertStringNotContainsString('signature=', DB::table('catalog_copies')->value('rendered_text'));
    }

    public function test_pizza_drafts_links_and_retry(): void
    {
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
        foreach (['local', 'public', 'media'] as $disk) {
            Storage::fake($disk);
        }
        Category::firstOrCreate(['slug' => 'restaurant'], ['name' => 'Restaurant', 'is_active' => true]);
        $admin = User::factory()->create(['is_active' => true])->assignRole('Super Admin');
        $this->artisan('catalog:install-pizza', ['actor' => $admin->email])->assertSuccessful();
        $p = Prompt::visibleToPublic()->where('slug', 'pizza-offer')->firstOrFail();
        $base = '/api/personalizations/'.$p->id;
        $copy = '/api/catalog/copies/'.$p->id;
        $user = User::factory()->create(['plan' => 'free']);
        $this->actingAs($user);
        $logo = $this->postJson('/api/media', ['role' => 'logo', 'file' => UploadedFile::fake()->image('logo.png')])->assertCreated()->json('id');
        $photo = $this->postJson('/api/media', ['role' => 'photo', 'file' => UploadedFile::fake()->image('photo.jpg')])->assertCreated()->json('id');
        $data = ['version' => $p->published_version_id, 'values' => ['business_name' => 'Rohan Pizza', 'offer' => 'Buy 1 Get 1 Free', 'language' => 'Gujarati', 'cta' => 'Order Now'], 'media' => ['brand_logo' => $logo, 'product_photo' => $photo]];
        $text = $this->postJson("$base/preview", $data)->assertOk()->json('text');
        $this->assertStringContainsString('ઓફર — Buy 1 Get 1 Free', $text);
        $this->assertStringContainsString('Attachment 2', $text);
        $this->assertStringNotContainsString('[[', $text);
        $this->assertStringNotContainsString('સંપર્ક', $text);
        $draft = $this->postJson("$base/drafts", $data + ['name' => 'Lunch'])->assertOk()->json('id');
        $this->getJson("$base/drafts")->assertJsonPath('0.inputs.media.brand_logo', $logo);
        $save = $data + ['name' => 'Lunch deal', 'draft_id' => $draft, 'revision' => 1];
        $this->postJson("$base/drafts", $save)->assertOk();
        $this->postJson("$base/drafts", $save)->assertConflict();
        $this->actingAs(User::factory()->create());
        $this->getJson("$base/drafts")->assertExactJson([]);
        $this->postJson("$base/drafts", $save)->assertUnprocessable();
        $this->postJson("$base/preview", $data)->assertUnprocessable();
        $this->postJson($copy, $data)->assertUnprocessable();
        $this->actingAs($user);
        $this->postJson($copy, $data + ['share_links' => true])->assertUnprocessable();
        $this->postJson($copy, $data + ['share_links' => 1, 'consent' => false])->assertUnprocessable();
        $this->postJson($copy, array_replace($data, ['version' => $data['version'] + 1]))->assertConflict();
        $this->postJson($copy, array_replace($data, ['values' => ['business_name' => 'Rohan Pizza']]))->assertUnprocessable();
        $this->postJson($copy, array_replace($data, ['media' => ['brand_logo' => $photo]]))->assertUnprocessable();
        $this->assertDatabaseCount('catalog_copies', 0);
        $payload = $data + ['request_key' => (string) Str::uuid()];
        $this->postJson($copy, $payload)->assertOk()->assertJsonPath('text', $text)->assertJsonPath('expires_at', null);
        $payload += ['share_links' => true, 'consent' => true];
        $linked = $this->postJson($copy, $payload)->assertOk()->json('text');
        preg_match_all('~https?://[^\\s]+~', $linked, $matches);
        $this->assertCount(2, $matches[0]);
        $url = $matches[0][0];
        $this->assertSame($text, DB::table('catalog_copies')->value('rendered_text'));
        $this->get($url)->assertOk();
        $this->get($url.'bad')->assertNotFound();
        $this->travel(16)->minutes();
        $this->get($url)->assertNotFound();
        $fresh = $this->postJson($copy, $payload)->assertOk()->json('text');
        $this->assertNotSame($linked, $fresh);
        $this->assertDatabaseCount('catalog_copies', 1);
        $this->assertSame(1, $p->fresh()->copy_count);
        $payload['values']['language'] = 'English';
        $this->postJson($copy, $payload)->assertConflict();
        $this->assertStringContainsString('Offer — Buy 1 Get 1 Free', $this->postJson("$base/preview", $payload)->assertOk()->json('text'));
        preg_match('~https?://[^\\s]+~', $fresh, $url);
        $this->deleteJson('/api/media/'.$logo)->assertNoContent();
        $this->get($url[0])->assertNotFound();
        $this->postJson($copy, $data)->assertUnprocessable();
        $this->deleteJson("$base/drafts/$draft?revision=2")->assertNoContent();
    }
}
