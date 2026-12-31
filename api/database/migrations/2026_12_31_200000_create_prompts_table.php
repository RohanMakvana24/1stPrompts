<?php

use App\Enums\PromptAccessType;
use App\Enums\PromptStatus;
use App\Enums\PromptType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prompts', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->text('short_description')->nullable();
            $table->text('description')->nullable();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('prompt_type', 32)->default(PromptType::Standard->value);
            $table->string('access_type', 32)->default(PromptAccessType::Free->value);
            $table->string('status', 32)->default(PromptStatus::Draft->value);
            $table->string('ai_model', 100)->nullable();
            $table->string('aspect_ratio', 32)->nullable();
            $table->string('language', 20)->nullable()->default('en');
            $table->string('difficulty_level', 32)->nullable();
            $table->string('style', 100)->nullable();
            $table->boolean('is_featured')->default(false);
            $table->boolean('is_trending')->default(false);
            $table->boolean('allow_customization')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->unsignedBigInteger('view_count')->default(0);
            $table->unsignedBigInteger('copy_count')->default(0);
            $table->unsignedBigInteger('favorite_count')->default(0);
            $table->string('seo_title')->nullable();
            $table->text('seo_description')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'published_at']);
            $table->index(['category_id', 'status']);
            $table->index(['is_featured', 'sort_order']);
            $table->index(['is_trending', 'sort_order']);
            $table->index(['access_type', 'status']);
            $table->index(['prompt_type', 'status']);
            $table->index('sort_order');
            $table->index('deleted_at');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE prompts ADD CONSTRAINT prompts_status_check CHECK (status IN ('draft', 'published', 'archived'))");
            DB::statement("ALTER TABLE prompts ADD CONSTRAINT prompts_access_type_check CHECK (access_type IN ('free', 'premium'))");
            DB::statement("ALTER TABLE prompts ADD CONSTRAINT prompts_prompt_type_check CHECK (prompt_type IN ('standard', 'customizable'))");
            DB::statement('ALTER TABLE prompts ADD CONSTRAINT prompts_counts_non_negative_check CHECK (view_count >= 0 AND copy_count >= 0 AND favorite_count >= 0)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('prompts');
    }
};
