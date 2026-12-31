<?php

namespace Database\Factories;

use App\Models\Prompt;
use App\Models\PromptImage;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PromptImage>
 */
class PromptImageFactory extends Factory
{
    protected $model = PromptImage::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'prompt_id' => Prompt::factory(),
            'disk' => 'local',
            'path' => 'prompts/'.$this->faker->uuid().'.webp',
            'original_filename' => 'preview.webp',
            'mime_type' => 'image/webp',
            'file_size' => 245760,
            'width' => 1080,
            'height' => 1350,
            'alt_text' => 'Prompt preview image',
            'is_primary' => false,
            'sort_order' => 0,
        ];
    }

    public function primary(): static
    {
        return $this->state(fn () => [
            'is_primary' => true,
        ]);
    }
}
