<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Compatibility mapping for prompt records that still live outside
        // Laravel (Supabase / static catalog) until Phase 4 introduces the
        // real prompts table. Only references needed for genuine prompt
        // counts and delete protection are stored - never prompt content.
        Schema::create('catalog_prompt_refs', function (Blueprint $table) {
            $table->id();
            $table->string('external_id')->nullable()->unique();
            $table->string('slug');
            $table->string('title')->nullable();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->timestamps();

            $table->unique('slug');
            $table->index('category_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_prompt_refs');
    }
};
