<?php

namespace Database\Factories;

use App\Models\Prompt;
use App\Models\PromptVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PromptVersion>
 */
class PromptVersionFactory extends Factory
{
    protected $model = PromptVersion::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'prompt_id' => Prompt::factory(),
            'version_number' => 1,
            'template_content' => 'Create a clean commercial social media poster with strong hierarchy and studio lighting.',
            'negative_prompt' => 'blurry text, watermark, distorted logo',
            'customization_schema' => null,
            'settings' => [
                'quality' => 'high',
            ],
            'change_notes' => 'Initial version.',
            'created_by' => null,
        ];
    }

    public function withCustomizationSchema(): static
    {
        return $this->state(fn () => [
            'template_content' => 'Create a premium festival poster for {{business_name}}. Use the uploaded brand logo {{business_logo}}. Use brand color {{brand_color}}.',
            'customization_schema' => [
                'fields' => [
                    [
                        'key' => 'business_name',
                        'type' => 'text',
                        'label' => 'Business name',
                        'required' => true,
                    ],
                    [
                        'key' => 'business_logo',
                        'type' => 'image',
                        'label' => 'Business logo',
                        'required' => true,
                    ],
                    [
                        'key' => 'brand_color',
                        'type' => 'color',
                        'label' => 'Brand color',
                        'required' => false,
                    ],
                ],
            ],
        ]);
    }
}
