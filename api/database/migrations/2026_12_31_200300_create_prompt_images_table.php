<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prompt_images', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prompt_id')->constrained('prompts')->cascadeOnDelete();
            $table->string('disk', 64)->default('local');
            $table->string('path');
            $table->string('original_filename')->nullable();
            $table->string('mime_type', 128)->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->string('alt_text')->nullable();
            $table->boolean('is_primary')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['prompt_id', 'sort_order']);
            $table->index(['prompt_id', 'is_primary']);
        });

        // Database-level guarantee: at most one primary preview image per prompt.
        DB::statement(
            'CREATE UNIQUE INDEX prompt_images_one_primary_per_prompt ON prompt_images (prompt_id) WHERE is_primary = true'
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('prompt_images');
    }
};
