<?php

namespace App\Models;

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use InvalidArgumentException;

class Prompt extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'title',
        'slug',
        'short_description',
        'description',
        'category_id',
        'published_version_id',
        'draft_version_id',
        'prompt_type',
        'access_type',
        'status',
        'ai_model',
        'aspect_ratio',
        'language',
        'difficulty_level',
        'style',
        'is_featured',
        'is_trending',
        'allow_customization',
        'sort_order',
        'seo_title',
        'seo_description',
        'published_at',
        'created_by',
        'updated_by',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'prompt_type' => PromptType::Standard->value,
        'access_type' => PromptAccessType::Free->value,
        'status' => PromptStatus::Draft->value,
        'language' => 'en',
        'is_featured' => false,
        'is_trending' => false,
        'allow_customization' => false,
        'sort_order' => 0,
        'view_count' => 0,
        'copy_count' => 0,
        'favorite_count' => 0,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category_id' => 'integer',
            'published_version_id' => 'integer',
            'draft_version_id' => 'integer',
            'prompt_type' => PromptType::class,
            'access_type' => PromptAccessType::class,
            'status' => PromptStatus::class,
            'is_featured' => 'boolean',
            'is_trending' => 'boolean',
            'allow_customization' => 'boolean',
            'sort_order' => 'integer',
            'view_count' => 'integer',
            'copy_count' => 'integer',
            'favorite_count' => 'integer',
            'published_at' => 'datetime',
            'created_by' => 'integer',
            'updated_by' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Prompt $prompt): void {
            foreach (['published_version_id', 'draft_version_id'] as $column) {
                $versionId = $prompt->getAttribute($column);

                if ($versionId === null) {
                    continue;
                }

                if (! $prompt->exists) {
                    throw new InvalidArgumentException("Cannot assign {$column} before the prompt is saved.");
                }

                $ownerPromptId = PromptVersion::query()
                    ->whereKey($versionId)
                    ->value('prompt_id');

                if ($ownerPromptId === null || (int) $ownerPromptId !== (int) $prompt->id) {
                    throw new InvalidArgumentException("The selected {$column} does not belong to this prompt.");
                }
            }
        });
    }

    /** Include in-place draft edits and pivot changes even when timestamps coincide. */
    public function editToken(): string
    {
        $attributes = $this->getRawOriginal();
        unset($attributes['view_count'], $attributes['copy_count'], $attributes['favorite_count']);
        ksort($attributes);
        $snapshot = [$attributes, $this->draftVersion?->getRawOriginal(), $this->tags->modelKeys()];
        sort($snapshot[2]);

        return hash_hmac('sha256', serialize($snapshot), config('app.key'));
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'prompt_tag')->withTimestamps();
    }

    public function images(): HasMany
    {
        return $this->hasMany(PromptImage::class)->orderBy('sort_order')->orderBy('id');
    }

    public function primaryImage(): HasOne
    {
        return $this->hasOne(PromptImage::class)->where('is_primary', true);
    }

    /** Draft (editable) image set; see PromptImageService. */
    public function draftImages(): HasMany
    {
        return $this->hasMany(PromptImage::class)
            ->where('visibility', 'draft')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    /** All published image rows, including historical version sets. */
    public function publishedImages(): HasMany
    {
        return $this->hasMany(PromptImage::class)
            ->where('visibility', 'published')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function draftPrimaryImage(): HasOne
    {
        return $this->hasOne(PromptImage::class)
            ->where('visibility', 'draft')
            ->where('is_primary', true);
    }

    /** Primary image of the currently published version's image set. */
    public function publishedPrimaryImage(): HasOne
    {
        return $this->hasOne(PromptImage::class, 'prompt_version_id', 'published_version_id')
            ->where('visibility', 'published')
            ->where('is_primary', true);
    }

    public function versions(): HasMany
    {
        return $this->hasMany(PromptVersion::class)->orderByDesc('version_number');
    }

    public function publishedVersion(): BelongsTo
    {
        return $this->belongsTo(PromptVersion::class, 'published_version_id');
    }

    public function draftVersion(): BelongsTo
    {
        return $this->belongsTo(PromptVersion::class, 'draft_version_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function isPremium(): bool
    {
        return $this->access_type === PromptAccessType::Premium;
    }

    public function isDraft(): bool
    {
        return $this->status === PromptStatus::Draft;
    }

    public function isPublished(): bool
    {
        return $this->status === PromptStatus::Published;
    }

    public function isArchived(): bool
    {
        return $this->status === PromptStatus::Archived;
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', PromptStatus::Published->value);
    }

    public function scopeDraft(Builder $query): Builder
    {
        return $query->where('status', PromptStatus::Draft->value);
    }

    public function scopeArchived(Builder $query): Builder
    {
        return $query->where('status', PromptStatus::Archived->value);
    }

    public function scopeFeatured(Builder $query): Builder
    {
        return $query->where('is_featured', true);
    }

    public function scopeTrending(Builder $query): Builder
    {
        return $query->where('is_trending', true);
    }

    public function scopeFree(Builder $query): Builder
    {
        return $query->where('access_type', PromptAccessType::Free->value);
    }

    public function scopePremium(Builder $query): Builder
    {
        return $query->where('access_type', PromptAccessType::Premium->value);
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('id');
    }

    /**
     * Publicly visible prompts must be:
     * - not soft deleted (enforced by SoftDeletes)
     * - status = published
     * - linked to an existing published version
     * - published_at <= now()
     * - assigned to an active category whose entire ancestor chain is active and not soft deleted
     */
    public function scopeVisibleToPublic(Builder $query): Builder
    {
        $visibleCategoryIds = Category::filterVisible(Category::active()->get())
            ->pluck('id')
            ->all();

        if ($visibleCategoryIds === []) {
            return $query->whereRaw('1 = 0');
        }

        return $query
            ->published()
            ->whereNotNull('published_version_id')
            ->whereHas('publishedVersion')
            ->whereNotNull('published_at')
            ->where('published_at', '<=', now())
            ->whereIn('category_id', $visibleCategoryIds);
    }
}
