<?php

namespace App\Support;

use Illuminate\Support\Str;

/**
 * Unicode-safe slug helpers for categories and tags. Supports English and
 * Gujarati names, never returns an ambiguous empty slug, and keeps the
 * generated value lowercase so uniqueness checks are deterministic.
 */
class TaxonomySlug
{
    /**
     * Build a normalized slug from free text, or null when no usable
     * characters remain (callers must then ask for an explicit slug).
     */
    public static function make(string $value): ?string
    {
        $original = trim($value);

        if ($original === '') {
            return null;
        }

        $value = mb_strtolower($original, 'UTF-8');
        $value = preg_replace('/[\s_]+/u', '-', $value) ?? '';
        // Keep unicode letters, combining marks (Gujarati matras, Hindi
        // vowel signs, ...) and digits plus hyphens.
        $value = preg_replace('/[^\p{L}\p{M}\p{N}-]+/u', '-', $value) ?? '';
        $value = preg_replace('/-+/u', '-', $value) ?? '';
        $value = trim($value, '-');

        if ($value !== '') {
            return $value;
        }

        // Invalid UTF-8 fallback: strip to ASCII and retry once.
        $ascii = Str::lower(Str::slug(Str::ascii($original)));

        return $ascii === '' ? null : $ascii;
    }

    /**
     * Normalize a manually supplied slug with the same rules.
     */
    public static function normalize(string $value): string
    {
        return self::make($value) ?? Str::lower(trim($value));
    }

    /**
     * Slugs that would collide with reserved public routes or the virtual
     * "all prompts" filter used by the website.
     */
    public static function isReserved(string $slug): bool
    {
        return in_array(Str::lower(trim($slug)), [
            'all',
            'tree',
            'featured',
            'new',
            'create',
        ], true);
    }
}
