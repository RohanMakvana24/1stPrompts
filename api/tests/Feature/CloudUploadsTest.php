<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CloudUploadsTest extends TestCase
{
    use RefreshDatabase;

    public static function providers(): array
    {
        return [['b2'], ['r2']];
    }

    #[DataProvider('providers')]
    public function test_only_public_variants_have_an_anonymous_route(string $provider): void
    {
        $disk = Storage::fake('public');
        $disk->put('avatars/a.jpg', 'avatar');
        $this->get('/api/uploads/public/avatars/a.jpg')->assertNotFound();
        config(["filesystems.{$provider}_enabled" => true]);
        foreach (['avatars/a.jpg', 'categories/a.png', 'uploads/prompts/1/previews/a.webp', 'uploads/prompts/1/thumbnails/a.webp'] as $path) {
            $disk->put($path, 'image');
            $this->assertSame('image', $this->get('/api/uploads/public/'.$path)->assertOk()->streamedContent());
        }
        foreach (['uploads/prompts/1/drafts/previews/a.webp', 'uploads/prompts/1/originals/a.png', 'media/a/download.webp', 'avatars/a.svg'] as $path) {
            $disk->put($path, 'private');
            $this->get('/api/uploads/public/'.$path)->assertNotFound();
        }
        $this->get('/api/uploads/media/a/download.webp')->assertNotFound();
    }

    #[DataProvider('providers')]
    public function test_cutover_copies_once_without_replacing_conflicts(string $provider): void
    {
        $source = Storage::fake('source_public');
        $target = Storage::fake($provider.'_public');
        User::factory()->create(['avatar' => 'avatars/test.jpg']);
        $this->artisan("uploads:$provider")->assertFailed();
        $source->put('avatars/test.jpg', 'original');
        $this->artisan("uploads:$provider")->assertSuccessful();
        $target->assertMissing('avatars/test.jpg');
        $this->artisan("uploads:$provider --apply")->assertSuccessful();
        $this->assertSame('original', $target->get('avatars/test.jpg'));
        $this->artisan("uploads:$provider --apply")->expectsOutputToContain('copied: 0')->assertSuccessful();
        $target->put('avatars/test.jpg', 'other');
        $this->artisan("uploads:$provider --apply")->assertFailed();
        $this->assertSame('other', $target->get('avatars/test.jpg'));
        $this->assertSame('original', $source->get('avatars/test.jpg'));
    }

    #[DataProvider('providers')]
    public function test_cloud_url_and_prefixes_use_separate_private_roots(string $provider): void
    {
        foreach (['public' => 'public', 'local' => 'private', 'media' => 'media'] as $disk => $prefix) {
            $settings = config("filesystems.disks.{$provider}_".$disk);
            $this->assertSame('private', $settings['visibility']);
            $this->assertSame($prefix, $settings['root']);
            $settings['region'] = $provider === 'b2' ? 'us-east-005' : 'auto';
            $settings['endpoint'] = $provider === 'b2' ? 'https://s3.us-east-005.backblazeb2.com' : 'https://'.str_repeat('a', 32).'.r2.cloudflarestorage.com';
            $settings['key'] = $settings['secret'] = 'test';
            $settings['bucket'] = 'test-bucket';
            $storage = Storage::build($settings);
            if ($disk === 'public') {
                $this->assertStringEndsWith('/api/uploads/public/avatars/a.jpg', $storage->url('avatars/a.jpg'));
            }
        }
    }
}
