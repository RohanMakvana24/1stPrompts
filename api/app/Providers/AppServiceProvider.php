<?php

namespace App\Providers;

use App\Models\Category;
use App\Models\Prompt;
use App\Models\Tag;
use App\Models\User;
use App\Policies\ActivityLogPolicy;
use App\Policies\CategoryPolicy;
use App\Policies\PromptPolicy;
use App\Policies\RolePolicy;
use App\Policies\TagPolicy;
use App\Policies\UserPolicy;
use Aws\Middleware;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Role;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        $buildDisk = function ($app, array $config) {
            $validEndpoint = $config['driver'] === 'b2'
                ? preg_match('/^[a-z0-9-]+$/D', $config['region'])
                    && $config['endpoint'] === "https://s3.{$config['region']}.backblazeb2.com"
                : preg_match('~^https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com$~iD', $config['endpoint']);
            if (empty($config['key']) || empty($config['secret']) || empty($config['bucket']) || ! $validEndpoint) {
                throw new \RuntimeException('Check the upload provider endpoint, region, bucket and keys in api/.env.');
            }

            $disk = $app['filesystem']->createS3Driver($config);
            // Both providers use bucket permissions. Flysystem sends an S3 ACL by default.
            $disk->getClient()->getHandlerList()->appendInit(Middleware::mapCommand(function ($command) {
                unset($command['ACL']);

                return $command;
            }));

            return $disk;
        };
        Storage::extend('r2', $buildDisk);
        Storage::extend('b2', $buildDisk);

        Password::defaults(fn () => Password::min(8));

        Gate::policy(User::class, UserPolicy::class);
        Gate::policy(Role::class, RolePolicy::class);
        Gate::policy(Activity::class, ActivityLogPolicy::class);
        Gate::policy(Category::class, CategoryPolicy::class);
        Gate::policy(Prompt::class, PromptPolicy::class);
        Gate::policy(Tag::class, TagPolicy::class);

        RateLimiter::for('login', function (Request $request) {
            $key = Str::transliterate(Str::lower((string) $request->input('email')).'|'.$request->ip());

            return Limit::perMinute(5)
                ->by($key)
                ->response(fn () => response()->json([
                    'success' => false,
                    'message' => 'Too many login attempts. Please try again in a minute.',
                    'code' => 'TOO_MANY_ATTEMPTS',
                ], 429));
        });

        // Per-IP and per-account limits for public verification resends.
        RateLimiter::for('verification-resend', function (Request $request) {
            $email = Str::lower(trim((string) $request->input('email')));

            $response = fn () => response()->json([
                'success' => false,
                'message' => 'Too many requests. Please wait before trying again.',
                'code' => 'TOO_MANY_ATTEMPTS',
            ], 429);

            return [
                Limit::perMinute(5)->by('ip:'.$request->ip())->response($response),
                Limit::perMinute(3)->by('email:'.$email.'|'.$request->ip())->response($response),
            ];
        });
    }
}
