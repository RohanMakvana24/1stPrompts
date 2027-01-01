<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tag extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'slug',
        'description',
        'is_active',
        'sort_order',
        'created_by',
        'updated_by',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'is_active' => true,
        'sort_order' => 0,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /**
     * Prompt references that use this tag (Phase 4 compatibility mapping).
     */
    public function catalogPrompts(): BelongsToMany
    {
        return config('catalog.use_managed_prompts') ? $this->prompts() : $this->promptRefs();
    }

    public function publicCatalogPrompts(): BelongsToMany
    {
        $relation = $this->catalogPrompts();
        if (config('catalog.use_managed_prompts')) {
            $relation->where('prompts.status', 'published')->where('prompts.published_at', '<=', now());
        }

        return $relation;
    }

    public function promptRefs(): BelongsToMany
    {
        return $this->belongsToMany(CatalogPromptRef::class, 'catalog_prompt_tags')->withTimestamps();
    }

    public function prompts(): BelongsToMany
    {
        return $this->belongsToMany(Prompt::class, 'prompt_tag')->withTimestamps();
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('id');
    }
}
