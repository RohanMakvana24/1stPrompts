<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prompts', function (Blueprint $table) {
            $table->unsignedBigInteger('published_version_id')->nullable()->after('category_id');
            $table->unsignedBigInteger('draft_version_id')->nullable()->after('published_version_id');

            $table->index('published_version_id');
            $table->index('draft_version_id');
        });

        // Composite foreign keys guarantee at the database level that a prompt
        // cannot reference another prompt's published or draft version.
        if (DB::getDriverName() === 'pgsql') {
            DB::statement(
                'ALTER TABLE prompts ADD CONSTRAINT prompts_published_version_fk FOREIGN KEY (published_version_id, id) REFERENCES prompt_versions (id, prompt_id) ON DELETE NO ACTION'
            );
            DB::statement(
                'ALTER TABLE prompts ADD CONSTRAINT prompts_draft_version_fk FOREIGN KEY (draft_version_id, id) REFERENCES prompt_versions (id, prompt_id) ON DELETE NO ACTION'
            );
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE prompts DROP CONSTRAINT IF EXISTS prompts_published_version_fk');
            DB::statement('ALTER TABLE prompts DROP CONSTRAINT IF EXISTS prompts_draft_version_fk');
        }

        Schema::table('prompts', function (Blueprint $table) {
            $table->dropIndex(['published_version_id']);
            $table->dropIndex(['draft_version_id']);
            $table->dropColumn(['published_version_id', 'draft_version_id']);
        });
    }
};
