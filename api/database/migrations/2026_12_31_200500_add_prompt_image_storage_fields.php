<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4.3 (prompt image uploads): additive storage metadata for
 * prompt_images. The Phase 4.1 table and migration are unchanged;
 * existing rows default to visibility=draft / processing_status=ready
 * so legacy records keep working.
 *
 * The single-primary partial unique index from Phase 4.1 is replaced
 * by one primary per (prompt, version, visibility) group: draft and
 * published sets can each hold a primary, and historical published
 * sets keep the primary they were published with. Legacy rows with a
 * null version share the COALESCE(..., 0) group, preserving the
 * original one-primary-per-prompt guarantee for them.
 *
 * Do not apply this migration to the shared Neon database as part of
 * Phase 4.3 development; run it deliberately after a backup:
 *   php artisan migrate --path=database/migrations/2026_12_31_200500_add_prompt_image_storage_fields.php
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prompt_images', function (Blueprint $table) {
            $table->foreignId('prompt_version_id')->nullable()->after('prompt_id')
                ->constrained('prompt_versions')->cascadeOnDelete();
            $table->string('original_disk', 64)->nullable();
            $table->string('original_path')->nullable();
            $table->string('thumbnail_disk', 64)->nullable();
            $table->string('thumbnail_path')->nullable();
            $table->unsignedInteger('preview_width')->nullable();
            $table->unsignedInteger('preview_height')->nullable();
            $table->string('processing_status', 32)->default('ready');
            $table->string('visibility', 32)->default('draft');

            $table->index('prompt_version_id');
            $table->index(['prompt_id', 'visibility', 'sort_order']);
        });

        DB::statement('DROP INDEX IF EXISTS prompt_images_one_primary_per_prompt');
        DB::statement(
            'CREATE UNIQUE INDEX prompt_images_one_primary_per_group '
            .'ON prompt_images (prompt_id, COALESCE(prompt_version_id, 0), visibility) '
            .'WHERE is_primary = true'
        );

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE prompt_images ADD CONSTRAINT prompt_images_visibility_check CHECK (visibility IN ('draft', 'published'))");
            DB::statement("ALTER TABLE prompt_images ADD CONSTRAINT prompt_images_processing_status_check CHECK (processing_status IN ('pending', 'processing', 'ready', 'failed'))");
        }
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS prompt_images_one_primary_per_group');

        Schema::table('prompt_images', function (Blueprint $table) {
            $table->dropForeign(['prompt_version_id']);
            $table->dropIndex(['prompt_version_id']);
            $table->dropIndex(['prompt_id', 'visibility', 'sort_order']);
            $table->dropColumn([
                'prompt_version_id',
                'original_disk',
                'original_path',
                'thumbnail_disk',
                'thumbnail_path',
                'preview_width',
                'preview_height',
                'processing_status',
                'visibility',
            ]);
        });

        DB::statement(
            'CREATE UNIQUE INDEX prompt_images_one_primary_per_prompt '
            .'ON prompt_images (prompt_id) WHERE is_primary = true'
        );
    }
};
