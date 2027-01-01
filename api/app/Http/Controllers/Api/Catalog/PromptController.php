<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Http\Controllers\Controller;
use App\Models\Prompt;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

class PromptController extends Controller
{
    private function catalog(): Builder
    {
        return Prompt::query()->visibleToPublic()->with([
            'category:id,name,slug',
            'tags' => fn ($query) => $query->active()->select('tags.id', 'slug'),
            'publishedVersion.publicCover',
        ]);
    }

    public function index(): JsonResponse
    {
        $page = $this->catalog()->orderByDesc('published_at')->orderByDesc('id')->simplePaginate(50);

        return response()->json([
            'data' => $page->getCollection()->map(fn ($prompt) => $this->card($prompt)),
            'has_more' => $page->hasMorePages(),
        ])->header('Cache-Control', 'no-store');
    }

    public function show(string $slug): JsonResponse
    {
        $prompt = $this->catalog()->where('slug', $slug)->firstOrFail();
        $user = request()->user('sanctum');
        $data = $this->card($prompt);
        $allowed = ! $data['is_premium'] || ($user && $user->is_active && $user->email_verified_at && $user->plan === 'pro');
        if ($allowed) {
            $data['prompt_text'] = $prompt->publishedVersion->template_content;
            $data['negative_prompt'] = $prompt->publishedVersion->negative_prompt;
            $data['localized_templates'] = $prompt->publishedVersion->localizedTemplates();
            $data['fields'] = $data['customizable'] ? ($prompt->publishedVersion->customization_schema['fields'] ?? []) : [];
        }

        return response()->json([
            'data' => $data,
        ])->header('Cache-Control', 'no-store');
    }

    private function card(Prompt $prompt): array
    {
        $version = $prompt->publishedVersion;
        $card = $version->settings['legacy_card'] ?? [];
        $premium = $prompt->access_type->value === 'premium';

        return [
            'id' => (string) $prompt->id,
            'slug' => $prompt->slug,
            'version' => (int) $prompt->published_version_id,
            'customizable' => $prompt->allow_customization && $prompt->prompt_type->value === 'customizable',
            'title' => $prompt->title,
            'description' => $prompt->description ?? $prompt->short_description ?? '',
            'category' => $prompt->category->name,
            'category_slug' => $prompt->category->slug,
            'tag_slugs' => $prompt->tags->pluck('slug')->values(),
            'style' => $prompt->style ?? '',
            'aspect_ratio' => $prompt->aspect_ratio ?? '1:1',
            'ai_model' => $prompt->ai_model,
            'is_premium' => $premium,
            'is_trending' => (bool) $prompt->is_trending,
            'copy_count' => (int) $prompt->copy_count,
            'prompt_text' => $premium ? '' : $version->template_content,
            'image_url' => $version->publicCover?->previewUrl() ?? '',
            'frame_bg' => $card['frame_bg'] ?? '#F4F4F5',
            'overlay_variant' => $card['overlay_variant'] ?? 'custom-photo',
            'overlay_headline' => $card['overlay_headline'] ?? '',
            'overlay_eyebrow' => $card['overlay_eyebrow'] ?? '',
            'overlay_subline' => $card['overlay_subline'] ?? '',
            'overlay_cta' => $card['overlay_cta'] ?? '',
            'created_at' => $prompt->created_at->toISOString(),
        ];
    }
}
