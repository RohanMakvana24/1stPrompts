<?php

namespace Tests\Feature;

use App\Mail\PasswordChangedMail;
use App\Mail\VerifyEmailMail;
use App\Mail\WelcomeMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Laravel\Socialite\Contracts\Factory as SocialiteFactory;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use RuntimeException;
use Tests\Support\FakeGoogleProvider;
use Tests\TestCase;

class GoogleOAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');

        config([
            'services.google.client_id' => 'test-client',
            'services.google.client_secret' => 'test-secret',
            'services.google.redirect' => 'http://localhost:8000/api/auth/google/callback',
        ]);
    }

    private function makeUser(array $attributes = [], string $role = 'User'): User
    {
        $user = User::factory()->create(array_merge([
            'is_active' => true,
            'email_verified_at' => now(),
            'password_configured' => true,
        ], $attributes));
        $user->assignRole($role);

        return $user;
    }

    private function makeGoogleOnlyUser(array $attributes = []): User
    {
        return $this->makeUser(array_merge([
            'google_id' => 'google-existing-1',
            'google_email' => 'google.only@example.com',
            'google_avatar_url' => 'https://lh3.googleusercontent.com/a/existing.png',
            'google_connected_at' => now(),
            'password_configured' => false,
        ], $attributes));
    }

    private function googleUser(array $overrides = []): SocialiteUser
    {
        $attributes = array_merge([
            'id' => 'google-new-1',
            'name' => 'Google Customer',
            'email' => 'google.customer@example.com',
            'avatar' => 'https://lh3.googleusercontent.com/a/new-avatar.png',
            'email_verified' => true,
        ], $overrides);

        return SocialiteUser::fake($attributes);
    }

    private function mockGoogle(?SocialiteUser $user = null, ?\Throwable $exception = null): FakeGoogleProvider
    {
        $provider = new FakeGoogleProvider($user, $exception);
        $factory = Mockery::mock(SocialiteFactory::class);
        $factory->shouldReceive('driver')->with('google')->andReturn($provider);
        $this->app->instance(SocialiteFactory::class, $factory);
        Socialite::clearResolvedInstances();

        return $provider;
    }

    private function withIntent(string $type = 'login', ?User $user = null, ?int $startedAt = null): static
    {
        return $this->withSession([
            'google_oauth_intent' => [
                'type' => $type,
                'user_id' => $user?->getKey(),
                'started_at' => $startedAt ?? now()->timestamp,
                'nonce' => 'test-nonce',
            ],
        ]);
    }

    private function callbackUrl(): string
    {
        return '/api/auth/google/callback?state=test-state&code=test-code';
    }

    private function recentSession(): array
    {
        return ['auth_recent_at' => now()->timestamp];
    }

    public function test_google_redirect_uses_stateful_socialite_and_minimal_scopes(): void
    {
        config([
            'services.google.client_id' => 'real-test-client',
            'services.google.client_secret' => 'real-test-secret',
            'services.google.redirect' => 'http://localhost:8000/api/auth/google/callback',
        ]);
        Socialite::clearResolvedInstances();

        $response = $this->get('/api/auth/google/redirect');
        $location = (string) $response->headers->get('Location');

        $response->assertRedirect();
        $this->assertStringContainsString('accounts.google.com', $location);
        $this->assertStringContainsString('client_id=real-test-client', $location);
        $this->assertStringContainsString('redirect_uri=', $location);
        $this->assertStringContainsString('prompt=select_account', $location);
        $this->assertStringContainsString('state=', $location);
        $this->assertStringContainsString('email', $location);
        $this->assertStringContainsString('profile', $location);
        $this->assertStringContainsString('openid', $location);
        $this->assertStringNotContainsString('access_type=offline', $location);
    }

    public function test_new_google_customer_registration_creates_verified_customer_and_sends_welcome_once(): void
    {
        Mail::fake();
        $provider = $this->mockGoogle($this->googleUser());

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/?oauth=google_registered');
        $user = User::where('email', 'google.customer@example.com')->firstOrFail();

        $this->assertSame('Google Customer', $user->name);
        $this->assertSame('google-new-1', $user->google_id);
        $this->assertSame('google.customer@example.com', $user->google_email);
        $this->assertSame('https://lh3.googleusercontent.com/a/new-avatar.png', $user->google_avatar_url);
        $this->assertNotNull($user->google_connected_at);
        $this->assertNotNull($user->email_verified_at);
        $this->assertTrue($user->is_active);
        $this->assertSame('free', $user->plan);
        $this->assertFalse($user->password_configured);
        $this->assertSame(['User'], $user->getRoleNames()->all());
        $this->assertFalse($user->isAdministrator());
        $this->assertNotNull($user->last_login_at);
        $this->assertNotNull($user->last_login_ip);
        $this->assertSame(1, $provider->userCalls);
        $this->assertAuthenticatedAs($user, 'web');

        Mail::assertSent(WelcomeMail::class, 1);
        Mail::assertNotSent(VerifyEmailMail::class);
        $this->assertDatabaseHas('activity_log', ['event' => 'registered', 'subject_id' => $user->id]);
        $this->assertDatabaseHas('activity_log', ['event' => 'login', 'subject_id' => $user->id]);

        // OAuth credentials never appear in the public account payload.
        $me = $this->getJson('/api/auth/me')->assertOk()->json('data');
        $this->assertArrayNotHasKey('google_id', $me);
        $this->assertArrayNotHasKey('password', $me);
        $this->assertTrue($me['google_linked']);
        $this->assertSame('google', $me['auth_provider']);
        $this->assertFalse($me['password_configured']);
    }

    public function test_returning_google_customer_login_preserves_profile_and_does_not_resend_welcome(): void
    {
        Mail::fake();
        $user = $this->makeGoogleOnlyUser([
            'name' => 'Edited Local Name',
            'email' => 'returning@example.com',
            'avatar' => 'avatars/uploaded-local.png',
            'google_avatar_url' => 'https://lh3.googleusercontent.com/a/old.png',
            'business_name' => 'Local Business',
            'plan' => 'pro',
            'welcome_email_sent_at' => now()->subDay(),
            'last_login_at' => now()->subDays(5),
        ]);

        $this->mockGoogle($this->googleUser([
            'id' => 'google-existing-1',
            'name' => 'Google New Name',
            'email' => 'returning@example.com',
            'avatar' => 'https://lh3.googleusercontent.com/a/refreshed.png',
        ]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/?oauth=google_login');
        $user->refresh();

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertSame('Edited Local Name', $user->name);
        $this->assertSame('avatars/uploaded-local.png', $user->avatar);
        $this->assertSame('Local Business', $user->business_name);
        $this->assertSame('pro', $user->plan);
        $this->assertSame('https://lh3.googleusercontent.com/a/refreshed.png', $user->google_avatar_url);
        $this->assertSame(['User'], $user->getRoleNames()->all());
        $this->assertTrue($user->last_login_at->greaterThan(now()->subMinute()));
        Mail::assertNothingSent();
        $this->assertDatabaseHas('activity_log', ['event' => 'login', 'subject_id' => $user->id]);
    }

    public function test_unverified_google_email_is_rejected(): void
    {
        Mail::fake();
        $this->mockGoogle($this->googleUser(['email_verified' => false]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=google_email_unverified');
        $this->assertGuest('web');
        $this->assertDatabaseMissing('users', ['email' => 'google.customer@example.com']);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_auth_failed']);
    }

    public function test_missing_google_identity_is_rejected(): void
    {
        Mail::fake();
        $this->mockGoogle($this->googleUser(['id' => '', 'email' => '']));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=missing_identity');
        $this->assertGuest('web');
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_auth_failed']);
    }

    public function test_existing_verified_password_account_requires_password_confirmation_before_linking(): void
    {
        Mail::fake();
        $existing = $this->makeUser([
            'email' => 'existing@example.com',
            'name' => 'Existing Customer',
            'avatar' => 'avatars/existing.png',
            'plan' => 'pro',
        ]);

        $this->mockGoogle($this->googleUser([
            'id' => 'google-link-1',
            'email' => 'existing@example.com',
            'name' => 'Google Name',
        ]));

        $callback = $this->withIntent('login')->get($this->callbackUrl());
        $callback->assertRedirect('http://localhost:3000/login?oauth=link_required');

        $this->assertGuest('web');
        $existing->refresh();
        $this->assertNull($existing->google_id);
        $this->assertSame($existing->id, $existing->id);

        // Password login reveals the pending link only to the matching account.
        $login = $this->postJson('/api/auth/login', [
            'email' => $existing->email,
            'password' => 'password',
        ])->assertOk();
        $login->assertJsonPath('google_link_pending.email', 'existing@example.com');
        $this->assertAuthenticatedAs($existing, 'web');

        $this->postJson('/api/auth/google/link/confirm')
            ->assertOk()
            ->assertJsonPath('message', 'Google account connected.');

        $existing->refresh();
        $this->assertSame('google-link-1', $existing->google_id);
        $this->assertSame('Existing Customer', $existing->name);
        $this->assertSame('avatars/existing.png', $existing->avatar);
        $this->assertSame('pro', $existing->plan);
        $this->assertTrue($existing->password_configured);
        $this->assertDatabaseHas('activity_log', [
            'event' => 'google_connected',
            'subject_id' => $existing->id,
        ]);

        // Both password and Google login now work for the same account.
        $this->postJson('/api/auth/logout')->assertOk();
        $this->mockGoogle($this->googleUser(['id' => 'google-link-1', 'email' => 'existing@example.com']));
        $this->withIntent('login')->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/?oauth=google_login');
        $this->assertAuthenticatedAs($existing, 'web');

        $this->postJson('/api/auth/logout')->assertOk();
        $this->postJson('/api/auth/login', [
            'email' => $existing->email,
            'password' => 'password',
        ])->assertOk();
        $this->assertAuthenticatedAs($existing, 'web');
    }

    public function test_unverified_local_password_account_is_not_linked_or_authenticated(): void
    {
        Mail::fake();
        $existing = $this->makeUser([
            'email' => 'unverified.local@example.com',
            'email_verified_at' => null,
        ]);
        $this->mockGoogle($this->googleUser([
            'id' => 'google-unverified-local',
            'email' => 'unverified.local@example.com',
        ]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=account_unverified');
        $this->assertGuest('web');
        $this->assertNull($existing->fresh()->google_id);
        $this->assertNull($existing->fresh()->email_verified_at);
    }

    public function test_link_confirmation_requires_recent_authentication_and_matching_pending_state(): void
    {
        $user = $this->makeUser(['email' => 'pending@example.com']);
        $other = $this->makeUser(['email' => 'other@example.com']);

        $pending = [
            'user_id' => $user->id,
            'google_id' => 'google-pending-1',
            'google_email' => 'pending@example.com',
            'google_avatar_url' => null,
            'expires_at' => now()->addMinutes(10)->timestamp,
        ];

        // Stale session cannot confirm linking.
        $this->actingAs($user, 'web')
            ->withSession([
                'google_link_pending' => $pending,
                'auth_recent_at' => now()->subMinutes(30)->timestamp,
            ])
            ->postJson('/api/auth/google/link/confirm')
            ->assertForbidden()
            ->assertJsonPath('code', 'REAUTH_REQUIRED');
        $this->assertNull($user->fresh()->google_id);

        // Pending state bound to another account is ignored.
        $this->actingAs($user, 'web')
            ->withSession([
                'google_link_pending' => array_merge($pending, ['user_id' => $other->id]),
                'auth_recent_at' => now()->timestamp,
            ])
            ->postJson('/api/auth/google/link/confirm')
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INVALID_LINK_REQUEST');
        $this->assertNull($user->fresh()->google_id);

        // Expired pending state is rejected.
        $this->actingAs($user, 'web')
            ->withSession([
                'google_link_pending' => array_merge($pending, ['expires_at' => now()->subMinute()->timestamp]),
                'auth_recent_at' => now()->timestamp,
            ])
            ->postJson('/api/auth/google/link/confirm')
            ->assertUnprocessable();
        $this->assertNull($user->fresh()->google_id);
    }

    public function test_google_identity_linked_to_another_account_is_rejected(): void
    {
        $owner = $this->makeGoogleOnlyUser(['email' => 'owner@example.com']);
        $customer = $this->makeUser(['email' => 'customer@example.com']);

        $this->mockGoogle($this->googleUser([
            'id' => 'google-existing-1',
            'email' => 'customer@example.com',
        ]));

        $this->actingAs($customer, 'web')
            ->withSession(array_merge($this->recentSession(), [
                'google_oauth_intent' => [
                    'type' => 'connect',
                    'user_id' => $customer->id,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ]))
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth_error=provider_already_linked');

        $this->assertNull($customer->fresh()->google_id);
        $this->assertSame('google-existing-1', $owner->fresh()->google_id);
        $this->assertDatabaseHas('activity_log', ['event' => 'provider_conflict']);

        // Pending link confirm also refuses an identity owned elsewhere.
        $this->actingAs($customer, 'web')
            ->withSession(array_merge($this->recentSession(), [
                'google_link_pending' => [
                    'user_id' => $customer->id,
                    'google_id' => 'google-existing-1',
                    'google_email' => 'customer@example.com',
                    'google_avatar_url' => null,
                    'expires_at' => now()->addMinutes(10)->timestamp,
                ],
            ]))
            ->postJson('/api/auth/google/link/confirm')
            ->assertStatus(409)
            ->assertJsonPath('code', 'PROVIDER_ALREADY_LINKED');
        $this->assertNull($customer->fresh()->google_id);
    }

    public function test_inactive_account_google_login_is_rejected(): void
    {
        $user = $this->makeGoogleOnlyUser(['is_active' => false]);
        $this->mockGoogle($this->googleUser([
            'id' => 'google-existing-1',
            'email' => $user->email,
        ]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=account_inactive');
        $this->assertGuest('web');
        $this->assertFalse($user->fresh()->is_active);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_auth_failed']);
    }

    public function test_deleted_account_google_login_is_rejected_without_reactivation(): void
    {
        $user = $this->makeGoogleOnlyUser(['email' => 'deleted@example.com']);
        $user->delete();

        $this->mockGoogle($this->googleUser([
            'id' => 'google-existing-1',
            'email' => 'deleted@example.com',
        ]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=account_deleted');
        $this->assertGuest('web');
        $this->assertSoftDeleted('users', ['id' => $user->id]);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_administrator_google_login_and_linking_are_rejected_password_login_still_works(): void
    {
        Mail::fake();
        $admin = $this->makeUser([
            'email' => 'admin@example.com',
            'name' => 'Administrator',
        ], 'Admin');

        $this->mockGoogle($this->googleUser([
            'id' => 'google-admin-1',
            'email' => 'admin@example.com',
        ]));

        $response = $this->withIntent('login')->get($this->callbackUrl());

        $response->assertRedirect('http://localhost:3000/login?oauth_error=google_admin_not_allowed');
        $this->assertGuest('web');
        $this->assertNull($admin->fresh()->google_id);
        $this->assertTrue($admin->isAdministrator());

        // Administrators cannot start a Google linking flow either.
        $this->actingAs($admin, 'web')
            ->withSession($this->recentSession())
            ->get('/api/auth/google/connect')
            ->assertRedirect('http://localhost:3000/profile?oauth_error=customer_only');
        $this->assertNull($admin->fresh()->google_id);

        // Administrator password login still works.
        $this->postJson('/api/auth/login', [
            'email' => 'admin@example.com',
            'password' => 'password',
        ])->assertOk()->assertJsonPath('data.is_admin', true);
        $this->assertAuthenticatedAs($admin->fresh(), 'web');
    }

    public function test_google_registration_assigns_only_customer_role(): void
    {
        Mail::fake();
        $this->mockGoogle($this->googleUser());
        $this->withIntent('login')->get($this->callbackUrl())->assertRedirect();

        $user = User::where('email', 'google.customer@example.com')->firstOrFail();
        $this->assertSame(['User'], $user->getRoleNames()->all());
        $this->assertFalse($user->isAdministrator());
        $this->assertFalse($user->checkPermissionTo('admin.access'));
    }

    public function test_successful_google_login_regenerates_session(): void
    {
        Mail::fake();
        $this->startSession();
        $oldSessionId = session()->getId();

        $this->mockGoogle($this->googleUser());
        $this->withIntent('login')->get($this->callbackUrl())->assertRedirect();

        $this->assertAuthenticated('web');
        $this->assertNotSame($oldSessionId, session()->getId());
    }

    public function test_invalid_and_expired_oauth_state_is_rejected(): void
    {
        $this->mockGoogle($this->googleUser());

        // Missing intent.
        $this->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/login?oauth_error=invalid_state');
        $this->assertGuest('web');

        // Expired intent.
        $this->withIntent('login', null, now()->subMinutes(11)->timestamp)
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/login?oauth_error=invalid_state');
        $this->assertGuest('web');

        // Socialite state mismatch exception.
        $this->mockGoogle(null, new InvalidStateException);
        $this->withIntent('login')
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/login?oauth_error=invalid_state');

        $this->assertGuest('web');
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_auth_failed']);
    }

    public function test_cancelled_google_authentication_is_handled_cleanly(): void
    {
        $this->mockGoogle($this->googleUser());

        $response = $this->withIntent('login')
            ->get('/api/auth/google/callback?error=access_denied&state=test-state');

        $response->assertRedirect('http://localhost:3000/login?oauth_error=google_cancelled');
        $this->assertGuest('web');
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_auth_failed']);
        // The intent is consumed once and cannot be replayed.
        $this->withSession(['google_oauth_intent' => null])
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/login?oauth_error=invalid_state');
    }

    public function test_missing_google_credentials_are_handled_without_breaking_normal_login(): void
    {
        config([
            'services.google.client_id' => '',
            'services.google.client_secret' => '',
        ]);

        $this->get('/api/auth/google/redirect')
            ->assertRedirect('http://localhost:3000/login?oauth_error=google_not_configured');

        $this->withIntent('login')
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/login?oauth_error=google_not_configured');

        $this->get('/api/auth/google/connect')
            ->assertRedirect('http://localhost:3000/profile?oauth_error=google_not_configured');

        $user = $this->makeUser();
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_duplicate_callback_is_rejected_and_never_duplicates_accounts_or_emails(): void
    {
        Mail::fake();
        $this->mockGoogle($this->googleUser());

        $this->withIntent('login')->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/?oauth=google_registered');

        $user = User::where('email', 'google.customer@example.com')->firstOrFail();
        $this->assertDatabaseCount('users', 1);
        Mail::assertSent(WelcomeMail::class, 1);

        // The one-time intent was consumed, so a repeated callback fails.
        $response = $this->get($this->callbackUrl());
        $response->assertRedirect('http://localhost:3000/profile?oauth_error=invalid_state');

        $this->assertDatabaseCount('users', 1);
        $this->assertAuthenticatedAs($user, 'web');
        Mail::assertSent(WelcomeMail::class, 1);
    }

    public function test_welcome_email_is_sent_only_once_and_failure_does_not_break_login(): void
    {
        Mail::fake();
        $this->mockGoogle($this->googleUser());

        $this->withIntent('login')->get($this->callbackUrl())->assertRedirect();
        Mail::assertSent(WelcomeMail::class, 1);

        $this->postJson('/api/auth/logout')->assertOk();
        $this->withIntent('login')->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/?oauth=google_login');
        Mail::assertSent(WelcomeMail::class, 1);

        // A welcome delivery failure never blocks a new Google registration.
        $this->postJson('/api/auth/logout')->assertOk();
        Mail::shouldReceive('to')->once()->andThrow(new RuntimeException('SMTP unavailable'));

        $this->mockGoogle($this->googleUser([
            'id' => 'google-mail-fail',
            'email' => 'mailfail.google@example.com',
        ]));
        $this->withIntent('login')->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/?oauth=google_registered');

        $created = User::where('email', 'mailfail.google@example.com')->firstOrFail();
        $this->assertAuthenticatedAs($created, 'web');
        $this->assertNotNull($created->email_verified_at);
    }

    public function test_connect_flow_requires_recent_authentication_and_links_preserving_data(): void
    {
        $user = $this->makeUser([
            'email' => 'connect@example.com',
            'name' => 'Connect Customer',
            'avatar' => 'avatars/connect.png',
            'plan' => 'pro',
        ]);

        // Not signed in.
        $this->get('/api/auth/google/connect')
            ->assertRedirect('http://localhost:3000/login?oauth_error=not_signed_in');

        // Stale authentication.
        $this->actingAs($user, 'web')
            ->withSession(['auth_recent_at' => now()->subMinutes(30)->timestamp])
            ->get('/api/auth/google/connect')
            ->assertRedirect('http://localhost:3000/profile?oauth_error=reauth_required');

        // Recent authentication starts the dedicated connect intent.
        $provider = $this->mockGoogle($this->googleUser([
            'id' => 'google-connect-1',
            'email' => 'connect@example.com',
        ]));
        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->get('/api/auth/google/connect')
            ->assertRedirect();
        $this->assertSame(['prompt' => 'select_account', 'access_type' => 'online'], $provider->withParameters);

        // Callback completes linking and preserves the customer's data.
        $this->mockGoogle($this->googleUser([
            'id' => 'google-connect-1',
            'email' => 'connect@example.com',
            'name' => 'Google Name',
        ]));
        $this->actingAs($user, 'web')
            ->withSession(array_merge($this->recentSession(), [
                'google_oauth_intent' => [
                    'type' => 'connect',
                    'user_id' => $user->id,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ]))
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth=google_connected');

        $user->refresh();
        $this->assertSame('google-connect-1', $user->google_id);
        $this->assertSame('Connect Customer', $user->name);
        $this->assertSame('avatars/connect.png', $user->avatar);
        $this->assertSame('pro', $user->plan);
        $this->assertTrue($user->password_configured);
        $this->assertDatabaseHas('activity_log', ['event' => 'google_connected', 'subject_id' => $user->id]);
    }

    public function test_customer_already_signed_in_cannot_be_switched_by_google_redirect_or_callback(): void
    {
        $user = $this->makeUser(['email' => 'signedin@example.com']);
        $other = $this->makeUser(['email' => 'other@example.com']);

        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->get('/api/auth/google/redirect')
            ->assertRedirect('http://localhost:3000/profile?oauth_error=already_signed_in');
        $this->assertAuthenticatedAs($user, 'web');

        // A connect intent bound to another user is rejected.
        $this->actingAs($user, 'web')
            ->withSession(array_merge($this->recentSession(), [
                'google_oauth_intent' => [
                    'type' => 'connect',
                    'user_id' => $other->id,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ]))
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth_error=account_mismatch');

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertNull($user->fresh()->google_id);
        $this->assertNull($other->fresh()->google_id);

        // Even an in-flight normal login intent cannot switch the account.
        $this->mockGoogle($this->googleUser([
            'id' => 'google-switch-attempt',
            'email' => 'switch@example.com',
        ]));
        $this->actingAs($user, 'web')
            ->withSession(array_merge($this->recentSession(), [
                'google_oauth_intent' => [
                    'type' => 'login',
                    'user_id' => null,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ]))
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth_error=already_signed_in');
        $this->assertAuthenticatedAs($user, 'web');
        $this->assertDatabaseMissing('users', ['email' => 'switch@example.com']);
    }

    public function test_google_only_customer_can_set_password_with_validation_mail_and_activity_log(): void
    {
        Mail::fake();
        $user = $this->makeGoogleOnlyUser([
            'email' => 'google.only@example.com',
            'password' => Hash::make('unusable-random-'.str_repeat('x', 40)),
        ]);

        // Validation rules are enforced on the server.
        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/profile/password/set', [
                'password' => 'short',
                'password_confirmation' => 'short',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/profile/password/set', [
                'password' => 'NewPassword123!',
                'password_confirmation' => 'Mismatch123!',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        // Missing recent authentication blocks the change.
        $this->actingAs($user, 'web')
            ->withSession(['auth_recent_at' => now()->subMinutes(30)->timestamp])
            ->postJson('/api/profile/password/set', [
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])
            ->assertForbidden()
            ->assertJsonPath('code', 'REAUTH_REQUIRED');

        // Recent authentication allows password setup.
        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/profile/password/set', [
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])
            ->assertOk()
            ->assertJsonPath('data.password_configured', true)
            ->assertJsonPath('data.auth_provider', 'email_google');

        $user->refresh();
        $this->assertTrue($user->password_configured);
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));
        $this->assertSame('google-existing-1', $user->google_id);
        Mail::assertSent(PasswordChangedMail::class, 1);
        $this->assertDatabaseHas('activity_log', [
            'event' => 'password_configured',
            'subject_id' => $user->id,
        ]);

        // Setting a password again is rejected.
        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/profile/password/set', [
                'password' => 'AnotherPassword123!',
                'password_confirmation' => 'AnotherPassword123!',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'PASSWORD_ALREADY_CONFIGURED');

        // Both login methods now work.
        $this->postJson('/api/auth/logout')->assertOk();
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'NewPassword123!',
        ])->assertOk();
        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_google_disconnection_preserves_uploaded_avatar_and_logs_event(): void
    {
        $user = $this->makeUser([
            'email' => 'disconnect@example.com',
            'google_id' => 'google-disconnect-1',
            'google_email' => 'disconnect@example.com',
            'google_avatar_url' => 'https://lh3.googleusercontent.com/a/disconnect.png',
            'google_connected_at' => now(),
            'avatar' => 'avatars/uploaded.png',
            'password_configured' => true,
        ]);

        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/auth/google/disconnect')
            ->assertOk()
            ->assertJsonPath('data.google_linked', false)
            ->assertJsonPath('data.auth_provider', 'email');

        $user->refresh();
        $this->assertNull($user->google_id);
        $this->assertNull($user->google_email);
        $this->assertNull($user->google_avatar_url);
        $this->assertNull($user->google_connected_at);
        $this->assertSame('avatars/uploaded.png', $user->avatar);
        $this->assertStringContainsString('avatars/uploaded.png', (string) $user->displayAvatarUrl());
        $this->assertDatabaseHas('activity_log', [
            'event' => 'google_disconnected',
            'subject_id' => $user->id,
        ]);
    }

    public function test_google_only_customer_must_set_password_before_disconnecting_google(): void
    {
        $user = $this->makeGoogleOnlyUser([
            'email' => 'last.method@example.com',
            'password' => Hash::make(str_repeat('x', 60)),
        ]);

        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/auth/google/disconnect')
            ->assertStatus(422)
            ->assertJsonPath('code', 'LAST_LOGIN_METHOD')
            ->assertJsonPath('message', 'Please set a password before disconnecting Google.');

        $this->assertSame('google-existing-1', $user->fresh()->google_id);

        $this->actingAs($user, 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/profile/password/set', [
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])->assertOk();

        $this->actingAs($user->fresh(), 'web')
            ->withSession($this->recentSession())
            ->postJson('/api/auth/google/disconnect')
            ->assertOk();

        $this->assertNull($user->fresh()->google_id);
    }

    public function test_sensitive_password_change_reauth_and_google_reauth_flow(): void
    {
        $user = $this->makeGoogleOnlyUser(['email' => 'reauth@example.com']);

        // Google reauth requires the same linked Google identity.
        $this->mockGoogle($this->googleUser([
            'id' => 'different-google-id',
            'email' => 'reauth@example.com',
        ]));
        $this->actingAs($user, 'web')
            ->withSession([
                'google_oauth_intent' => [
                    'type' => 'reauth',
                    'user_id' => $user->id,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ])
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth_error=google_identity_mismatch');
        $this->assertAuthenticatedAs($user, 'web');

        // Matching Google identity refreshes recent authentication.
        $this->mockGoogle($this->googleUser([
            'id' => 'google-existing-1',
            'email' => 'google.only@example.com',
        ]));
        $this->actingAs($user, 'web')
            ->withSession([
                'google_oauth_intent' => [
                    'type' => 'reauth',
                    'user_id' => $user->id,
                    'started_at' => now()->timestamp,
                    'nonce' => 'n',
                ],
            ])
            ->get($this->callbackUrl())
            ->assertRedirect('http://localhost:3000/profile?oauth=google_verified');

        $this->actingAs($user->fresh(), 'web')
            ->postJson('/api/profile/password/set', [
                'password' => 'NewPassword123!',
                'password_confirmation' => 'NewPassword123!',
            ])->assertOk();

        $user->refresh();

        // Password reauthentication works for password accounts.
        $this->actingAs($user, 'web')
            ->withSession(['auth_recent_at' => now()->subMinutes(30)->timestamp])
            ->postJson('/api/auth/reauth', ['password' => 'wrong-password'])
            ->assertUnprocessable();
        $this->actingAs($user, 'web')
            ->withSession(['auth_recent_at' => now()->subMinutes(30)->timestamp])
            ->postJson('/api/auth/reauth', ['password' => 'NewPassword123!'])
            ->assertOk();
    }

    public function test_profile_provider_status_and_avatar_priority(): void
    {
        Storage::fake('public');

        $user = $this->makeGoogleOnlyUser([
            'email' => 'avatar@example.com',
            'google_avatar_url' => 'https://lh3.googleusercontent.com/a/google-avatar.png',
            'avatar' => null,
        ]);

        $profile = $this->actingAs($user, 'web')
            ->getJson('/api/profile')
            ->assertOk()
            ->json('data');

        $this->assertTrue($profile['google_linked']);
        $this->assertSame('google', $profile['auth_provider']);
        $this->assertSame('Google', $profile['auth_provider_label']);
        $this->assertFalse($profile['password_configured']);
        $this->assertSame('google.only@example.com', $profile['google_email']);
        $this->assertSame('https://lh3.googleusercontent.com/a/google-avatar.png', $profile['avatar_url']);
        $this->assertArrayNotHasKey('google_id', $profile);

        // Manually uploaded avatar takes priority over the Google photo.
        $user->forceFill(['avatar' => 'avatars/custom.png'])->save();
        $withUpload = $this->actingAs($user->fresh(), 'web')
            ->getJson('/api/auth/me')
            ->assertOk()
            ->json('data');
        $this->assertStringContainsString('/storage/avatars/custom.png', $withUpload['avatar_url']);
        $this->assertStringNotContainsString('googleusercontent.com', $withUpload['avatar_url']);

        // Unsafe or non-Google avatar hosts are never stored.
        Mail::fake();
        $this->mockGoogle($this->googleUser([
            'id' => 'google-unsafe-avatar',
            'email' => 'unsafe.avatar@example.com',
            'avatar' => 'https://evil.example/photo.png',
        ]));
        $this->app['auth']->guard('web')->logout();
        $this->withIntent('login')->get($this->callbackUrl())->assertRedirect();
        $created = User::where('email', 'unsafe.avatar@example.com')->firstOrFail();
        $this->assertNull($created->google_avatar_url);
        $this->assertNull($created->displayAvatarUrl());
    }

    public function test_admin_customer_listing_exposes_provider_visibility_and_filtering(): void
    {
        $admin = $this->makeUser(['email' => 'admin-list@example.com'], 'Admin');
        $emailUser = $this->makeUser(['email' => 'email-only@example.com']);
        $googleUser = $this->makeGoogleOnlyUser(['email' => 'google-only@example.com']);
        $linked = $this->makeUser([
            'email' => 'both@example.com',
            'google_id' => 'google-both-1',
            'google_email' => 'both@example.com',
            'password_configured' => true,
        ]);

        $all = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users')
            ->assertOk()
            ->json('data');

        $this->assertCount(3, $all);
        $record = collect($all)->firstWhere('email', 'both@example.com');
        $this->assertSame('email_google', $record['auth_provider']);
        $this->assertSame('Email + Google', $record['auth_provider_label']);
        $this->assertTrue($record['google_linked']);
        $this->assertArrayHasKey('email_verified', $record);
        $this->assertArrayHasKey('is_active', $record);
        $this->assertArrayHasKey('last_login_at', $record);
        $this->assertArrayHasKey('created_at', $record);
        $this->assertArrayNotHasKey('google_id', $record);
        $this->assertArrayNotHasKey('password', $record);

        $emailOnly = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users?provider=email')
            ->assertOk()
            ->json('data');
        $this->assertSame(['email-only@example.com'], array_column($emailOnly, 'email'));

        $googleOnly = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users?provider=google')
            ->assertOk()
            ->json('data');
        $this->assertSame(['google-only@example.com'], array_column($googleOnly, 'email'));

        $both = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users?provider=email_google')
            ->assertOk()
            ->json('data');
        $this->assertSame(['both@example.com'], array_column($both, 'email'));

        $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users?provider=unknown')
            ->assertUnprocessable();

        $detail = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users/'.$linked->id)
            ->assertOk()
            ->json('data');
        $this->assertSame('email_google', $detail['auth_provider']);
        $this->assertTrue($detail['google_linked']);
        $this->assertArrayNotHasKey('google_id', $detail);

        // Admin detail for a Google-only customer still reports Google provider.
        $googleDetail = $this->actingAs($admin, 'web')
            ->getJson('/api/admin/users/'.$googleUser->id)
            ->assertOk()
            ->json('data');
        $this->assertSame('Google', $googleDetail['auth_provider_label']);
        $this->assertSame($emailUser->id, $emailUser->fresh()->id);
    }
}
