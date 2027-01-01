<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('path')->unique();
            $table->string('role');
            $table->string('name');
            $table->integer('position');
            $table->index(['user_id', 'position']);
        });
        Schema::create('brand_profiles', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('name')->nullable();
            $table->string('cta')->nullable();
            $table->string('primary_color', 7);
            $table->string('secondary_color', 7);
            $table->foreignId('logo_id')->nullable()->constrained('customer_media')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('brand_profiles');
        Schema::dropIfExists('customer_media');
    }
};
