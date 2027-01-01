<?php

namespace App\Services;

use App\Models\Prompt;
use App\Models\PromptImage;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PersonalizationService
{
    public function authorize(Prompt $prompt, User $user, int $version): void
    {
        abort_if($prompt->access_type->value === 'premium' && $user->plan !== 'pro', 403, 'A Pro plan is required for this prompt.');
        abort_if($version !== (int) $prompt->published_version_id, 409, 'A new version was published. Refresh the prompt.');
    }

    public function render(Prompt $prompt, User $user, array $input, bool $partial = false): array
    {
        abort_unless($prompt->allow_customization && $prompt->prompt_type->value === 'customizable', 422, 'This prompt cannot be customized.');
        $version = $prompt->publishedVersion;
        $fields = $version->customization_schema['fields'];
        $values = $input['values'] ?? [];
        $ids = $input['media'] ?? [];
        $keys = array_column($fields, 'key');
        abort_if(array_diff(array_keys($values), $keys) || array_diff(array_keys($ids), $keys), 422, 'Unknown field.');
        $assets = $this->ownedMedia($user->id, $ids);
        $resolved = [];
        $attachments = [];
        $missing = [];
        foreach ($fields as $field) {
            $key = $field['key'];
            $value = array_key_exists($key, $values) ? $values[$key] : ($field['default'] ?? null);
            if (isset($ids[$key])) {
                $asset = $assets[$ids[$key]];
                $role = str_contains(strtolower($key), 'logo') ? 'logo' : 'photo';
                abort_unless($field['type'] === 'image' && $asset->role === $role, 422, 'Choose a matching image from My Media.');
                $attachments[$key] = $asset;
                $value = 'Attachment '.count($attachments).' ('.$asset->name.')';
            } elseif ($field['type'] === 'image' && filled($value) && $value !== ($field['default'] ?? null)) {
                throw ValidationException::withMessages([$key => 'Select an image from My Media.']);
            }
            if ($field['required'] && blank($value)) {
                $missing[] = $field['label'];
            }
            $rules = ['nullable', 'string', 'max:2048', 'not_regex:/\\{\\{|\\}\\}/'];
            $rules[] = match ($field['type']) {
                'dropdown' => Rule::in($field['options']),
                'date' => 'date_format:Y-m-d',
                'color' => 'regex:/^#[a-f0-9]{6}$/iD',
                default => 'string',
            };
            Validator::make([$key => $value], [$key => $rules])->validate();
            $resolved[$key] = $value ?? '';
        }
        if (! $partial && $missing) {
            throw ValidationException::withMessages(['values' => 'Complete '.implode(', ', $missing).'.']);
        }
        $template = $version->template_content;
        $locale = $resolved['language'] ?? 'English';
        $template = $version->localizedTemplates()[$locale] ?? $template;
        if (filled($version->negative_prompt)) {
            $template .= "\n\nNegative prompt\n".$version->negative_prompt;
        }
        // A line wrapped in [[...]] is conditional on all its slots being filled.
        $template = preg_replace_callback('/^\\[\\[(.*?)\\]\\]$/mu', function ($m) use ($resolved) {
            preg_match_all('/\\{\\{([^{}]*)\\}\\}/u', $m[1], $matches);
            foreach ($matches[1] as $key) {
                if (blank($resolved[trim($key)] ?? null)) {
                    return '';
                }
            }

            return $m[1];
        }, $template);
        $template = preg_replace('/\n{3,}/', "\n\n", $template);
        $text = preg_replace_callback('/\\{\\{([^{}]*)\\}\\}/u', function ($m) use ($resolved) {
            $key = trim($m[1]);
            abort_unless(array_key_exists($key, $resolved), 422, 'The template contains an unknown field.');

            return $resolved[$key];
        }, $template);
        $text = trim($text);
        abort_if(str_contains($text, '{{') || str_contains($text, '}}'), 422, 'The template contains unresolved fields.');

        return ['text' => $text, 'missing' => $missing, 'assets' => $attachments];
    }

    public function ownedMedia(int $userId, array $ids)
    {
        $assets = collect();
        if ($ids) {
            $assets = DB::table('customer_media')->where('user_id', $userId)->whereIn('id', array_values($ids))->get()->keyBy('id');
            abort_if(array_diff($ids, $assets->keys()->all()), 422, 'An image is unavailable. Select it again from My Media.');
        }

        return $assets;
    }

    private function imageLink(string $kind, int $id, ?int $owner, Carbon $expires): string
    {
        $origin = rtrim(config('app.media_url') ?: config('app.url'), '/');
        $token = bin2hex(random_bytes(24));
        $saved = Cache::put('shared-image:'.hash('sha256', $token), [
            'kind' => $kind, 'id' => $id, 'owner' => $owner, 'expires' => $expires->timestamp,
        ], $expires);
        abort_unless($saved, 503, 'Cannot create an image link. Please retry.');

        return $origin.'/media/'.$token.'.webp';
    }

    public function deliver(string $text, array $assets, bool $links, ?PromptImage $cover = null): array
    {
        $expires = null;
        if ($links && $assets) {
            $expires = now()->addMinutes(15);
            $urls = [];
            foreach ($assets as $asset) {
                $urls[] = $this->imageLink('logo-or-photo', $asset->id, $asset->user_id, $expires);
            }
            if ($cover && count($urls) === 1) {
                $reference = $this->imageLink('poster', $cover->id, null, $expires);
                // Published templates also support offline attachment mode.
                $instructions = str_replace([
                    'Attachment 1 ('.array_values($assets)[0]->name.')',
                    'If an image cannot be opened, request that file before editing. ',
                ], ['the replacement logo from Image 2', ''], $text);
                $text = <<<PROMPT
Edit Image 1 using the logo from Image 2. Both inputs are direct, temporary WebP image URLs.

Image 1 — original poster
{$reference}

Image 2 — replacement logo
{$urls[0]}

Open both images now using your available file or web tools. Fetch both URLs with HTTP GET. Load the downloaded images as visual inputs to the image editor. If you cannot retrieve one, identify which image failed and ask only for the missing input. Never guess the logo or include URLs in the artwork.

{$instructions}
PROMPT;
            } else {
                $text .= "\n\nReference images (do not print URLs on the artwork)";
                foreach ($urls as $index => $url) {
                    $text .= "\nAttachment ".($index + 1).' — '.$url;
                }
            }
        }

        return ['text' => $text, 'expires_at' => $expires?->toISOString()];
    }
}
