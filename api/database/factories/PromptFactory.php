<?php

namespace Database\Factories;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use App\Models\Prompt;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Prompt>
 */
class PromptFactory extends Factory
{
    protected $model = Prompt::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $title = $this->faker->unique()->sentence(4);

        return [
            'title' => $title,
            'slug' => Str::slug($title).'-'.$this->faker->unique()->numberBetween(100, 999999),
            'short_description' => $this->faker->sentence(10),
            'description' => $this->faker->paragraph(),
            'category_id' => null,
            'prompt_type' => PromptType::Standard,
            'access_type' => PromptAccessType::Free,
            'status' => PromptStatus::Draft,
            'ai_model' => 'nano-banana-pro',
            'aspect_ratio' => '4:5',
            'language' => 'en',
            'difficulty_level' => 'beginner',
            'style' => 'modern-clean',
            'is_featured' => false,
            'is_trending' => false,
            'allow_customization' => false,
            'sort_order' => 0,
            'seo_title' => null,
            'seo_description' => null,
            'published_at' => null,
            'created_by' => null,
            'updated_by' => null,
        ];
    }

    public function published(): static
    {
        return $this->state(fn () => [
            'status' => PromptStatus::Published,
            'published_at' => now()->subMinute(),
        ]);
    }

    public function archived(): static
    {
        return $this->state(fn () => [
            'status' => PromptStatus::Archived,
        ]);
    }

    public function premium(): static
    {
        return $this->state(fn () => [
            'access_type' => PromptAccessType::Premium,
        ]);
    }

    public function customizable(): static
    {
        return $this->state(fn () => [
            'prompt_type' => PromptType::Customizable,
            'allow_customization' => true,
        ]);
    }

    public function featured(): static
    {
        return $this->state(fn () => [
            'is_featured' => true,
        ]);
    }

    public function trending(): static
    {
        return $this->state(fn () => [
            'is_trending' => true,
        ]);
    }
}
