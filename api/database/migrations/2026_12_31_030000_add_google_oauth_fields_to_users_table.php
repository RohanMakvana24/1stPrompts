<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $hasGoogleEmail = Schema::hasColumn('users', 'google_email');
        $hasGoogleAvatar = Schema::hasColumn('users', 'google_avatar_url');
        $hasGoogleConnected = Schema::hasColumn('users', 'google_connected_at');
        $hasPasswordConfigured = Schema::hasColumn('users', 'password_configured');

        Schema::table('users', function (Blueprint $table) use ($hasGoogleEmail, $hasGoogleAvatar, $hasGoogleConnected, $hasPasswordConfigured) {
            if (! $hasGoogleEmail) {
                $table->string('google_email')->nullable()->after('google_id');
            }

            if (! $hasGoogleAvatar) {
                $table->text('google_avatar_url')->nullable()->after('google_email');
            }

            if (! $hasGoogleConnected) {
                $table->timestamp('google_connected_at')->nullable()->after('google_avatar_url');
            }

            if (! $hasPasswordConfigured) {
                // Existing non-OAuth customers keep a usable local password.
                // Existing Google/OAuth rows are conservatively marked false:
                // the database does not prove they have a user-known password.
                $table->boolean('password_configured')->default(true)->after('password');
            }
        });

        // Normalize blank provider IDs to NULL so the unique index allows many
        // customers without a Google identity. The unique index on google_id
        // already exists from the Phase 2 users migration.
        DB::table('users')
            ->where('google_id', '')
            ->update(['google_id' => null]);

        // Move legacy Google avatar URLs out of the uploaded-avatar column so
        // avatar ownership stays clear. Uploaded local paths are untouched.
        DB::table('users')
            ->select(['id', 'avatar'])
            ->whereNotNull('avatar')
            ->orderBy('id')
            ->chunkById(200, function ($users) {
                foreach ($users as $row) {
                    $avatar = (string) $row->avatar;

                    if (! str_starts_with($avatar, 'https://')) {
                        continue;
                    }

                    $host = strtolower((string) parse_url($avatar, PHP_URL_HOST));

                    if ($host === 'googleusercontent.com' || str_ends_with($host, '.googleusercontent.com')) {
                        DB::table('users')
                            ->where('id', $row->id)
                            ->whereNull('google_avatar_url')
                            ->update(['google_avatar_url' => $avatar]);

                        DB::table('users')
                            ->where('id', $row->id)
                            ->update(['avatar' => null]);
                    }
                }
            });

        // Conservative backfill for existing accounts.
        DB::table('users')
            ->where(function ($query) {
                $query->whereNotNull('google_id')
                    ->orWhereNotNull('external_auth_provider');
            })
            ->update(['password_configured' => false]);

        DB::table('users')
            ->whereNotNull('google_id')
            ->update([
                'google_email' => DB::raw('email'),
                'google_connected_at' => DB::raw('COALESCE(updated_at, created_at)'),
            ]);
    }

    public function down(): void
    {
        $columns = array_values(array_filter(
            ['google_email', 'google_avatar_url', 'google_connected_at', 'password_configured'],
            fn (string $column) => Schema::hasColumn('users', $column)
        ));

        if ($columns !== []) {
            Schema::table('users', function (Blueprint $table) use ($columns) {
                $table->dropColumn($columns);
            });
        }
    }
};
