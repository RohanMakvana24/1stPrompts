<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PromptVersion extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'prompt_id',
        'version_number',
        'template_content',
        'negative_prompt',
        'customization_schema',
        'settings',
        'change_notes',
        'created_by',
    ];

    /**
     * Sensitive prompt template payloads are hidden by default so public
     * serialization never leaks premium content accidentally. Authorized
     * internal endpoints must call makeVisible() explicitly after checking
     * permissions or entitlements.
     *
     * @var list<string>
     */
    protected $hidden = [
        'template_content',
        'negative_prompt',
        'customization_schema',
        'settings',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'prompt_id' => 'integer',
            'version_number' => 'integer',
            'customization_schema' => 'array',
            'settings' => 'array',
            'created_by' => 'integer',
        ];
    }

    public function prompt(): BelongsTo
    {
        return $this->belongsTo(Prompt::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
