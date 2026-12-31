<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prompt_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prompt_id')->constrained('prompts')->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->text('template_content');
            $table->text('negative_prompt')->nullable();
            $table->jsonb('customization_schema')->nullable();
            $table->jsonb('settings')->nullable();
            $table->text('change_notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['prompt_id', 'version_number'], 'prompt_versions_prompt_version_unique');
            // Enables composite foreign keys on prompts to guarantee that a prompt
            // can only point to a version belonging to itself.
            $table->unique(['id', 'prompt_id'], 'prompt_versions_id_prompt_unique');
            $table->index('created_by');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE prompt_versions ADD CONSTRAINT prompt_versions_number_positive_check CHECK (version_number >= 1)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('prompt_versions');
    }
};
