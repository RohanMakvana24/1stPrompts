<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('avatar')->nullable()->after('email');
            $table->boolean('is_active')->default(true)->after('password')->index();
            $table->timestamp('last_login_at')->nullable()->after('is_active');
            $table->string('last_login_ip', 45)->nullable()->after('last_login_at');
            $table->string('google_id')->nullable()->after('last_login_ip');
            $table->string('external_auth_provider')->nullable()->after('google_id');
            $table->string('external_auth_id')->nullable()->after('external_auth_provider');
            $table->string('plan', 20)->default('free')->after('external_auth_id');
            $table->string('business_name')->nullable()->after('plan');
            $table->softDeletes();

            $table->unique('google_id');
            $table->unique(['external_auth_provider', 'external_auth_id'], 'users_external_identity_unique');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique('users_external_identity_unique');
            $table->dropUnique(['google_id']);
            $table->dropIndex(['is_active']);
            $table->dropSoftDeletes();
            $table->dropColumn([
                'avatar',
                'is_active',
                'last_login_at',
                'last_login_ip',
                'google_id',
                'external_auth_provider',
                'external_auth_id',
                'plan',
                'business_name',
            ]);
        });
    }
};
