<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('personalization_drafts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('prompt_id')->constrained()->cascadeOnDelete();
            $table->foreignId('prompt_version_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->json('inputs');
            $table->integer('revision')->default(1);
            $table->timestampsTz();
            $table->index(['user_id', 'prompt_id']);
        });
        Schema::table('catalog_copies', function (Blueprint $table) {
            $table->uuid('request_key')->nullable();
            $table->string('input_hash', 64)->nullable();
            $table->json('media_ids')->nullable();
            $table->unique(['user_id', 'request_key']);
        });
    }

    public function down(): void
    {
        Schema::table('catalog_copies', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'request_key']);
            $table->dropColumn(['request_key', 'input_hash', 'media_ids']);
        });
        Schema::dropIfExists('personalization_drafts');
    }
};
