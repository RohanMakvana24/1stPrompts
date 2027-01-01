<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalog_prompt_refs', function (Blueprint $table) {
            $table->foreignId('prompt_id')->nullable()->unique()->constrained('prompts')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('catalog_prompt_refs', function (Blueprint $table) {
            $table->dropForeign(['prompt_id']);
            $table->dropUnique(['prompt_id']);
            $table->dropColumn('prompt_id');
        });
    }
};
