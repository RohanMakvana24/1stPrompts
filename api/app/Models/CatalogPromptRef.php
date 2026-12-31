<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Compatibility mapping for prompt records that still live outside Laravel
 * until Phase 4. Stores only the identifiers needed for genuine prompt
 * counts and for protecting categories/tags that prompts still reference.
 */
class CatalogPromptRef extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'external_id',
        'slug',
        'title',
        'category_id',
    ];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'catalog_prompt_tags')->withTimestamps();
    }
}
