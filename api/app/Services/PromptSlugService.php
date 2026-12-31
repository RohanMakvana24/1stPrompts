<?php

namespace App\Services;

use App\Models\Prompt;
use App\Support\TaxonomySlug;
use Illuminate\Support\Str;

class PromptSlugService
{
    /**
     * Generate a unique, Unicode-safe slug for a prompt.
     * Checks soft-deleted prompts too so restoring a prompt never collides.
     */
    public function generateUnique(string $source, ?int $ignoreId = null): string
    {
        $base = TaxonomySlug::make($source);

        if ($base === null || TaxonomySlug::isReserved($base)) {
            $base = 'prompt-'.Str::lower(Str::random(6));
        }

        $base = mb_substr($base, 0, 230, 'UTF-8');
        $candidate = $base;
        $counter = 2;

        while ($this->exists($candidate, $ignoreId)) {
            $suffix = '-'.$counter;
            $candidate = mb_substr($base, 0, 255 - mb_strlen($suffix, 'UTF-8'), 'UTF-8').$suffix;
            $counter++;
        }

        return $candidate;
    }

    /**
     * Normalize a user-supplied slug and ensure it is safe.
     */
    public function normalize(string $slug): string
    {
        return TaxonomySlug::normalize($slug);
    }

    public function exists(string $slug, ?int $ignoreId = null): bool
    {
        return Prompt::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists();
    }
}
