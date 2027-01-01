<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerMediaTest extends TestCase
{
    use RefreshDatabase;

    public function test_private_library_and_brand_lifecycle(): void
    {
        Storage::fake('media');
        $this->withHeader('Origin', 'http://localhost:3000');
        $this->getJson('/api/media')->assertUnauthorized();
        $owner = User::factory()->create();
        $this->actingAs($owner);
        $this->postJson('/api/media', ['role' => 'logo', 'file' => UploadedFile::fake()->create('x.png', 1, 'image/png')])->assertUnprocessable();
        $logo = $this->postJson('/api/media', ['role' => 'logo', 'file' => UploadedFile::fake()->image('mark.png', 500, 100)])->assertCreated()->json('id');
        $photo = $this->postJson('/api/media', ['role' => 'photo', 'file' => UploadedFile::fake()->image('cake.jpg')])->assertCreated()->json('id');
        $brand = ['name' => 'બેકરી', 'cta' => 'Order now', 'primary_color' => '#000000', 'secondary_color' => '#ffffff', 'logo_id' => $logo];
        $this->putJson('/api/brand', array_replace($brand, ['logo_id' => $photo]))->assertUnprocessable();
        $this->putJson('/api/brand', $brand)->assertNoContent();
        $this->putJson('/api/media/order', ['ids' => [$photo, $logo]])->assertNoContent();
        $this->getJson('/api/media')->assertJsonPath('items.0.id', $photo)->assertJsonPath('brand.logo_id', $logo)->assertJsonPath('brand.name', 'બેકરી');
        $thumb = $this->getJson("/api/media/$logo/thumbnail")->assertOk()->streamedContent();
        $this->assertSame(320, getimagesizefromstring($thumb)[0]);
        $this->getJson("/api/media/$logo/download")->assertOk()->assertDownload();
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/media')->assertExactJson(['items' => [], 'brand' => null]);
        foreach (['thumbnail', 'download'] as $variant) {
            $this->getJson("/api/media/$logo/$variant")->assertNotFound();
        }
        $this->deleteJson("/api/media/$logo")->assertNotFound();
        $this->putJson('/api/brand', $brand)->assertUnprocessable();
        $this->putJson('/api/media/order', ['ids' => [$logo]])->assertStatus(409);
        $this->actingAs($owner);
        $this->deleteJson("/api/media/$logo")->assertNoContent();
        $this->getJson('/api/media')->assertJsonPath('brand.logo_id', null);
        $this->getJson("/api/media/$logo/download")->assertNotFound();
        $this->assertCount(2, Storage::disk('media')->allFiles());
    }
}
