<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class PromptImage extends Model
{
    use HasFactory;

    /**
     * `disk`/`path` hold the (optimized) preview asset; `original_*`
     * and `thumbnail_*` hold the private original and the thumbnail.
     * Only relative paths are stored — never client-supplied names.
     *
     * @var list<string>
     */
    protected $fillable = [
        'prompt_id',
        'prompt_version_id',
        'disk',
        'path',
        'original_disk',
        'original_path',
        'thumbnail_disk',
        'thumbnail_path',
        'original_filename',
        'mime_type',
        'file_size',
        'width',
        'height',
        'preview_width',
        'preview_height',
        'alt_text',
        'is_primary',
        'sort_order',
        'processing_status',
        'visibility',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'disk' => 'local',
        'is_primary' => false,
        'sort_order' => 0,
        'processing_status' => 'ready',
        'visibility' => 'draft',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'prompt_id' => 'integer',
            'prompt_version_id' => 'integer',
            'file_size' => 'integer',
            'width' => 'integer',
            'height' => 'integer',
            'preview_width' => 'integer',
            'preview_height' => 'integer',
            'is_primary' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function prompt(): BelongsTo
    {
        return $this->belongsTo(Prompt::class);
    }

    public function promptVersion(): BelongsTo
    {
        return $this->belongsTo(PromptVersion::class, 'prompt_version_id');
    }

    public function scopeDraft(Builder $query): Builder
    {
        return $query->where('visibility', 'draft');
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('visibility', 'published');
    }

    public function scopeReady(Builder $query): Builder
    {
        return $query->where('processing_status', 'ready');
    }

    /**
     * Public preview assets are served straight from the preview
     * disk; private (draft/original-location) assets are served only
     * through the admin endpoint or a time-gated catalog route. Raw paths and
     * disk names are never exposed.
     */
    public function previewUrl(bool $admin = false): ?string
    {
        if ($this->path === null || $this->path === '') {
            return null;
        }

        if ($this->disk === (string) config('prompt-images.preview_disk', 'public')) {
            return Storage::disk($this->disk)->url($this->path);
        }

        if ($this->visibility === 'published' && ! $admin) {
            return route('catalog.prompt-image', [$this->id, 'preview']);
        }

        return route('admin.prompts.images.preview', [$this->prompt_id, $this->id]);
    }

    public function thumbnailUrl(bool $admin = false): ?string
    {
        if ($this->thumbnail_path === null || $this->thumbnail_path === '') {
            return $this->previewUrl($admin);
        }

        if ($this->thumbnail_disk === (string) config('prompt-images.preview_disk', 'public')) {
            return Storage::disk($this->thumbnail_disk)->url($this->thumbnail_path);
        }

        if ($this->visibility === 'published' && ! $admin) {
            return route('catalog.prompt-image', [$this->id, 'thumbnail']);
        }

        return route('admin.prompts.images.thumbnail', [$this->prompt_id, $this->id]);
    }
}
