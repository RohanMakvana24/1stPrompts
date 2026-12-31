<?php

namespace Tests\Feature;

use App\Mail\PasswordChangedMail;
use App\Mail\ResetPasswordMail;
use App\Mail\VerifyEmailMail;
use App\Mail\WelcomeMail;
use App\Models\User;
use App\Services\EmailVerificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use RuntimeException;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
    }

    private function makeUser(array $attributes = [], string $role = 'User'): User
    {
        $user = User::factory()->create(array_merge([
            'is_active' => true,
            'email_verified_at' => now(),
        ], $attributes));
        $user->assignRole($role);

        return $user;
    }

    private function registerAndGetMail(string $email = 'customer@example.com'): array
    {
        Mail::fake();
        $this->postJson('/api/auth/register', [
            'name' => 'Test Customer',
            'email' => $email,
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $mail = Mail::sent(VerifyEmailMail::class)->last();
        $this->assertNotNull($mail);

        return [$mail, User::where('email', strtolower($email))->firstOrFail()];
    }

    private function stageVerification(string $url, bool $auto = false): void
    {
        $this->get($url)->assertRedirect(
            'http://localhost:3000/login?verification=confirm'.($auto ? '&auto=1' : '')
        );
    }

    private function tokenFromUrl(string $url): string
    {
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        return (string) ($query['token'] ?? '');
    }

    public function test_successful_registration_creates_unverified_customer(): void
    {
        [$mail, $user] = $this->registerAndGetMail('New.User@Example.com');

        $this->assertSame('new.user@example.com', $user->email);
        $this->assertNull($user->email_verified_at);
        $this->assertTrue($user->hasRole('User'));
        $this->assertFalse($user->hasRole('Admin'));
        $this->assertTrue(Hash::check('Password123!', $user->password));
        $this->assertStringContainsString('Verify your email — 1stPrompt', $mail->envelope()->subject);
        $this->assertDatabaseHas('activity_log', ['event' => 'registered', 'subject_id' => $user->id]);
        $this->assertDatabaseHas('activity_log', ['event' => 'verification_requested', 'subject_id' => $user->id]);
    }

    public function test_registration_does_not_log_the_customer_in(): void
    {
        Mail::fake();
        $this->postJson('/api/auth/register', [
            'name' => 'No Login',
            'email' => 'nologin@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $this->assertGuest('web');
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_duplicate_email_is_rejected(): void
    {
        $this->makeUser(['email' => 'taken@example.com']);

        $this->postJson('/api/auth/register', [
            'name' => 'Duplicate',
            'email' => 'TAKEN@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);
    }

    public function test_password_confirmation_must_match(): void
    {
        Mail::fake();
        $this->postJson('/api/auth/register', [
            'name' => 'Mismatch',
            'email' => 'mismatch@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Different123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }

    public function test_public_registration_cannot_escalate_privileges(): void
    {
        Mail::fake();
        $fields = ['role', 'roles', 'permissions', 'is_active', 'is_admin', 'plan', 'email_verified', 'email_verified_at'];
        $payload = [
            'name' => 'Escalate',
            'email' => 'escalate@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ];
        foreach ($fields as $field) {
            $payload[$field] = $field === 'is_active' ? false : 'Admin';
        }

        $this->postJson('/api/auth/register', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors($fields);

        $this->assertDatabaseCount('users', 0);
    }

    public function test_verification_email_contains_signed_link_with_hashed_token(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        $this->assertStringContainsString('/api/auth/email/verify/'.$user->id.'/', $mail->url);
        $this->assertStringContainsString('signature=', $mail->url);
        $this->assertStringContainsString('expires=', $mail->url);

        $token = (string) parse_url($mail->url, PHP_URL_QUERY);
        parse_str($token, $query);
        $plain = $query['token'] ?? '';
        $this->assertNotEmpty($plain);

        $this->assertDatabaseMissing('email_verification_tokens', ['token_hash' => $plain]);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'email' => $user->email,
            'token_hash' => hash('sha256', $plain),
        ]);
    }

    public function test_get_on_verification_link_does_not_authenticate(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        // The original signup browser is redirected to the automatic flow.
        $this->stageVerification($mail->url, true);

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);
    }

    public function test_successful_verification_authenticates_customer_and_sends_welcome_once(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->stageVerification($mail->url, true);

        $response = $this->postJson('/api/auth/email/verify/auto');
        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('auto_login', true)
            ->assertJsonPath('message', 'Email verified successfully. Welcome to 1stPrompt!');

        $user->refresh();
        $this->assertNotNull($user->email_verified_at);
        $this->assertNotNull($user->last_login_at);
        $this->assertNotNull($user->last_login_ip);
        $this->assertAuthenticatedAs($user, 'web');

        Mail::assertSent(WelcomeMail::class, 1);
        $this->assertDatabaseHas('activity_log', ['event' => 'email_verified', 'subject_id' => $user->id]);
        $this->assertDatabaseHas('activity_log', ['event' => 'login', 'subject_id' => $user->id]);
        $this->assertDatabaseCount('email_verification_tokens', 0);

        // Replaying the link never authenticates or sends a second welcome.
        $this->postJson('/api/auth/logout')->assertOk();
        $this->assertGuest('web');
        $this->get($mail->url)->assertRedirect('http://localhost:3000/login?verification=already_verified');
        $this->postJson('/api/auth/email/verify/manual')->assertStatus(422);
        $this->postJson('/api/auth/email/verify/auto')->assertStatus(403);
        $this->assertGuest('web');
        Mail::assertSent(WelcomeMail::class, 1);
    }

    public function test_expired_verification_link_redirects_to_login_expired(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);

        $plain = app(EmailVerificationService::class)->issue($user);
        $expiredUrl = URL::temporarySignedRoute('verification.verify', now()->subMinute(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
            'token' => $plain,
        ]);

        $this->get($expiredUrl)->assertRedirect('http://localhost:3000/login?verification=expired');
        $this->assertGuest('web');
    }

    public function test_expired_verification_token_is_rejected(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);
        $plain = app(EmailVerificationService::class)->issue($user);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $user->id,
            'hash' => sha1($user->email),
            'token' => $plain,
        ]);

        $this->stageVerification($url);
        Carbon::setTestNow(now()->addMinutes(31));
        $this->postJson('/api/auth/email/verify/manual')->assertStatus(410);
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        Carbon::setTestNow();
    }

    public function test_tampered_verification_link_is_rejected(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        $tampered = $mail->url.'tampered';
        $this->get($tampered)->assertRedirect('http://localhost:3000/login?verification=invalid');
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);

        $badHash = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $user->id,
            'hash' => sha1('other@example.com'),
            'token' => 'fake',
        ]);
        $this->get($badHash)->assertRedirect('http://localhost:3000/login?verification=invalid');
    }

    public function test_old_verification_link_is_invalidated_on_resend(): void
    {
        [$firstMail, $user] = $this->registerAndGetMail();
        $firstUrl = $firstMail->url;

        Cache::flush();
        Carbon::setTestNow(now()->addSeconds(5));
        $this->postJson('/api/auth/email/resend-verification', ['email' => $user->email])->assertOk();
        $secondMail = Mail::sent(VerifyEmailMail::class)->last();
        $this->assertNotSame($firstUrl, $secondMail->url);

        $this->get($firstUrl)->assertRedirect('http://localhost:3000/login?verification=invalid');
        $this->stageVerification($secondMail->url, true);
        Carbon::setTestNow();
    }

    public function test_resend_enforces_server_cooldown(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        Cache::flush();
        $this->postJson('/api/auth/email/resend-verification', ['email' => $user->email])->assertOk();
        $this->postJson('/api/auth/email/resend-verification', ['email' => $user->email])->assertOk();

        Mail::assertSent(VerifyEmailMail::class, 2); // registration + first resend only
    }

    public function test_resend_does_not_reveal_account_state(): void
    {
        Mail::fake();
        $this->makeUser(['email' => 'verified@example.com']);
        $inactive = $this->makeUser(['email' => 'inactive@example.com', 'email_verified_at' => null, 'is_active' => false]);

        foreach (['verified@example.com', 'inactive@example.com', 'unknown@example.com'] as $email) {
            $this->postJson('/api/auth/email/resend-verification', ['email' => $email])
                ->assertOk()
                ->assertJsonPath('message', 'Verification email sent. Please check your inbox.');
        }

        Mail::assertNothingSent();
        $this->assertNull($inactive->fresh()->email_verified_at);
    }

    public function test_unverified_login_is_prevented(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertForbidden()->assertJsonPath('code', 'EMAIL_NOT_VERIFIED');

        $this->assertGuest('web');
    }

    public function test_verified_customer_can_log_in_and_restore_session(): void
    {
        $user = $this->makeUser();

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk()->assertJsonPath('data.is_admin', false)->assertJsonPath('data.email_verified', true);

        $this->assertAuthenticatedAs($user, 'web');
        $this->getJson('/api/auth/me')->assertOk()->assertJsonPath('data.id', $user->id);
        $this->getJson('/api/profile')->assertOk();
        $this->assertDatabaseHas('activity_log', ['event' => 'login', 'subject_id' => $user->id]);
    }

    public function test_inactive_account_cannot_log_in(): void
    {
        $user = $this->makeUser(['is_active' => false]);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertForbidden()->assertJsonPath('code', 'ACCOUNT_INACTIVE');

        $this->assertGuest('web');
    }

    public function test_wrong_credentials_return_generic_error(): void
    {
        $user = $this->makeUser();

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);

        $this->assertSame(__('auth.failed'), $response->json('errors.email.0'));
        $this->assertGuest('web');
    }

    public function test_admin_login_grants_admin_access_only_when_verified(): void
    {
        $admin = $this->makeUser([], 'Admin');

        $this->postJson('/api/auth/login', [
            'email' => $admin->email,
            'password' => 'password',
        ])->assertOk()->assertJsonPath('data.is_admin', true);

        $this->getJson('/api/admin/dashboard')->assertOk();
    }

    public function test_remember_me_sets_remember_cookie(): void
    {
        $user = $this->makeUser();

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'remember' => true,
        ])->assertOk();

        $response->assertCookie(Auth::guard('web')->getRecallerName());
    }

    public function test_logout_invalidates_session(): void
    {
        $user = $this->makeUser();
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password'])->assertOk();

        $this->postJson('/api/auth/logout')->assertOk();
        $this->assertGuest('web');
        $this->assertDatabaseHas('activity_log', ['event' => 'logout', 'subject_id' => $user->id]);
    }

    public function test_forgot_password_returns_generic_response_and_sends_mail(): void
    {
        Mail::fake();
        $user = $this->makeUser();

        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertJsonPath('message', 'If an account exists for that email, a password reset link has been sent.');

        Mail::assertSent(ResetPasswordMail::class, function (ResetPasswordMail $mail) use ($user) {
            return $mail->hasTo($user->email)
                && str_contains($mail->url, '/reset-password?')
                && str_contains($mail->url, 'token=');
        });

        $this->postJson('/api/auth/forgot-password', ['email' => 'missing@example.com'])
            ->assertOk()
            ->assertJsonPath('message', 'If an account exists for that email, a password reset link has been sent.');
    }

    public function test_password_reset_updates_password_and_notifies_without_logging_in(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);

        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])->assertOk();
        $mail = Mail::sent(ResetPasswordMail::class)->last();
        $oldRemember = $user->remember_token;

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $mail->token,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertOk();

        $user->refresh();
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));
        $this->assertNotSame($oldRemember, $user->remember_token);
        // Resetting a password never bypasses mandatory email verification.
        $this->assertNull($user->email_verified_at);
        $this->assertGuest('web');
        Mail::assertSent(PasswordChangedMail::class, 1);
        $this->assertDatabaseHas('activity_log', ['event' => 'password_reset', 'subject_id' => $user->id]);
    }

    public function test_invalid_and_reused_reset_tokens_are_rejected(): void
    {
        Mail::fake();
        $user = $this->makeUser();
        $token = Password::createToken($user);

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => 'invalid-token',
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertOk();

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'AnotherPassword123!',
            'password_confirmation' => 'AnotherPassword123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);
    }

    public function test_expired_reset_token_is_rejected(): void
    {
        Mail::fake();
        $user = $this->makeUser();
        $token = Password::createToken($user);

        Carbon::setTestNow(now()->addMinutes(61));

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);

        Carbon::setTestNow();
    }

    public function test_mail_delivery_failure_does_not_block_registration(): void
    {
        Mail::shouldReceive('to')->once()->andThrow(new RuntimeException('SMTP unavailable'));

        $this->postJson('/api/auth/register', [
            'name' => 'Mail Failure',
            'email' => 'mailfail@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated()->assertJsonPath('verification_email_sent', false);

        $user = User::where('email', 'mailfail@example.com')->firstOrFail();
        $this->assertNull($user->email_verified_at);
        $this->assertGuest('web');
        // Resend path still exists for the unverified account.
        $this->assertDatabaseHas('email_verification_tokens', ['user_id' => $user->id]);
    }

    public function test_same_browser_signup_binding_enables_one_click_verification(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        $this->get($mail->url)->assertRedirect('http://localhost:3000/login?verification=confirm&auto=1');
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertOk()
            ->assertJsonPath('auto_login', true);

        $this->assertAuthenticatedAs($user->fresh(), 'web');
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_email_scanner_get_cannot_consume_token_or_authenticate(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        // Simulate an email scanner with its own empty session.
        $this->flushSession();

        $this->get($mail->url)->assertRedirect('http://localhost:3000/login?verification=confirm');
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);

        // A confirmation POST without the staged session must fail.
        $this->flushSession();
        $this->postJson('/api/auth/email/verify/manual')->assertStatus(422);
        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_cross_browser_link_uses_manual_fallback_without_auto_confirm(): void
    {
        [$mail, $user] = $this->registerAndGetMail();

        // A different browser has no signup session binding.
        $this->flushSession();
        $this->stageVerification($mail->url);
        $this->assertGuest('web');

        $this->postJson('/api/auth/email/verify/manual')
            ->assertOk()
            ->assertJsonPath('auto_login', true);

        $this->assertAuthenticatedAs($user->fresh(), 'web');
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_cross_browser_automatic_confirmation_is_rejected_without_consuming_token(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->flushSession();
        $this->stageVerification($mail->url);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);

        // The same failed automatic attempt still allows manual confirmation.
        $this->postJson('/api/auth/email/verify/manual')
            ->assertOk()
            ->assertJsonPath('auto_login', true);
        $this->assertAuthenticatedAs($user->fresh(), 'web');
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_auto_query_parameter_cannot_grant_automatic_eligibility(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->flushSession();

        // The server still marks this browser as cross-browser on the GET.
        $this->get($mail->url)->assertRedirect('http://localhost:3000/login?verification=confirm');

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');
        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);
    }

    public function test_missing_signup_binding_rejects_automatic_confirmation(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->stageVerification($mail->url, true);

        // Remove only the signup binding while keeping staged auto eligibility.
        $this->withSession(['verification_signup' => null]);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);
    }

    public function test_server_auto_flag_without_signup_binding_is_rejected(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->flushSession();

        // Simulate a tampered staged state that claims automatic eligibility
        // but has no matching signup session binding.
        $this->withSession([
            'verification_authorization' => [
                'user_id' => $user->id,
                'token_hash' => hash('sha256', $this->tokenFromUrl($mail->url)),
                'auto_confirm' => true,
            ],
        ]);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);

        // Manual fallback still works with the staged token.
        $this->postJson('/api/auth/email/verify/manual')->assertOk();
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_mismatched_signup_user_binding_rejects_automatic_confirmation(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $other = $this->makeUser(['email' => 'other-browser@example.com', 'email_verified_at' => null]);
        $this->stageVerification($mail->url, true);

        $this->withSession([
            'verification_signup' => [
                'user_id' => $other->id,
                'email_hash' => sha1($user->email),
            ],
        ]);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);
    }

    public function test_mismatched_signup_email_binding_rejects_automatic_confirmation(): void
    {
        [$mail, $user] = $this->registerAndGetMail();
        $this->stageVerification($mail->url, true);

        $this->withSession([
            'verification_signup' => [
                'user_id' => $user->id,
                'email_hash' => sha1('different-email@example.com'),
            ],
        ]);

        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $user->id,
            'consumed_at' => null,
        ]);
    }

    public function test_signup_binding_cannot_auto_confirm_another_account(): void
    {
        $this->registerAndGetMail('first-browser@example.com');

        // Account B has its own valid link, but this session belongs to A.
        $userB = $this->makeUser(['email' => 'second-account@example.com', 'email_verified_at' => null]);
        $plain = app(EmailVerificationService::class)->issue($userB);
        $urlB = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $userB->id,
            'hash' => sha1($userB->email),
            'token' => $plain,
        ]);

        $this->get($urlB)->assertRedirect('http://localhost:3000/login?verification=confirm');
        $this->assertGuest('web');
        $this->assertNull($userB->fresh()->email_verified_at);

        // Automatic mode is rejected; the token stays valid for manual flow.
        $this->postJson('/api/auth/email/verify/auto')
            ->assertStatus(403)
            ->assertJsonPath('code', 'AUTO_CONFIRM_NOT_ALLOWED');
        $this->assertDatabaseHas('email_verification_tokens', [
            'user_id' => $userB->id,
            'consumed_at' => null,
        ]);

        $this->postJson('/api/auth/email/verify/manual')->assertOk();
        $this->assertNotNull($userB->fresh()->email_verified_at);
        $this->assertAuthenticatedAs($userB->fresh(), 'web');
    }

    public function test_verification_still_succeeds_when_welcome_mail_fails(): void
    {
        Mail::fake();
        [$mail, $user] = $this->registerAndGetMail();
        $this->stageVerification($mail->url, true);

        Mail::shouldReceive('to')->once()->andThrow(new RuntimeException('SMTP unavailable'));

        $this->postJson('/api/auth/email/verify/auto')->assertOk();
        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertAuthenticatedAs($user->fresh(), 'web');
    }

    public function test_inactive_account_cannot_use_verification_link(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);
        $plain = app(EmailVerificationService::class)->issue($user);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $user->id,
            'hash' => sha1($user->email),
            'token' => $plain,
        ]);

        $user->forceFill(['is_active' => false])->save();
        $this->get($url)->assertRedirect('http://localhost:3000/login?verification=inactive');
        $this->assertGuest('web');
    }

    public function test_verification_link_never_grants_admin_access(): void
    {
        Mail::fake();
        $admin = $this->makeUser(['email_verified_at' => null], 'Admin');
        $plain = app(EmailVerificationService::class)->issue($admin);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $admin->id,
            'hash' => sha1($admin->email),
            'token' => $plain,
        ]);

        // Even in the original signup browser, an administrator is verified
        // but never logged in automatically.
        $this->withSession([
            'verification_signup' => [
                'user_id' => $admin->id,
                'email_hash' => sha1($admin->email),
            ],
        ]);
        $this->stageVerification($url, true);
        $this->postJson('/api/auth/email/verify/auto')
            ->assertOk()
            ->assertJsonPath('auto_login', false);

        $this->assertNotNull($admin->fresh()->email_verified_at);
        $this->assertGuest('web');
        $this->getJson('/api/admin/dashboard')->assertUnauthorized();
    }

    public function test_verification_cannot_switch_from_another_authenticated_user(): void
    {
        Mail::fake();
        $first = $this->makeUser(['email' => 'first@example.com']);
        $second = $this->makeUser(['email' => 'second@example.com', 'email_verified_at' => null]);

        $plain = app(EmailVerificationService::class)->issue($second);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $second->id,
            'hash' => sha1($second->email),
            'token' => $plain,
        ]);

        $this->actingAs($first, 'web');
        $this->get($url)->assertRedirect('http://localhost:3000/login?verification=account_conflict');
        $this->postJson('/api/auth/email/verify/manual')->assertStatus(422);
        $this->postJson('/api/auth/email/verify/auto')->assertStatus(403);
        $this->assertAuthenticatedAs($first, 'web');
        $this->assertNull($second->fresh()->email_verified_at);
    }

    public function test_verification_email_change_invalidates_previous_authorization(): void
    {
        Mail::fake();
        $user = $this->makeUser(['email_verified_at' => null]);
        $plain = app(EmailVerificationService::class)->issue($user);
        $oldUrl = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), [
            'id' => $user->id,
            'hash' => sha1($user->email),
            'token' => $plain,
        ]);

        $user->forceFill(['email' => 'changed@example.com'])->save();
        app(EmailVerificationService::class)->send($user);

        $this->get($oldUrl)->assertRedirect('http://localhost:3000/login?verification=invalid');
    }

    public function test_protected_customer_routes_require_verified_email(): void
    {
        $unverified = $this->makeUser(['email_verified_at' => null]);
        $this->actingAs($unverified, 'web');

        $this->getJson('/api/profile')->assertForbidden();
        $this->putJson('/api/profile', ['name' => 'Blocked', 'email' => $unverified->email])->assertForbidden();
    }

    public function test_verified_customer_can_access_protected_routes(): void
    {
        $verified = $this->makeUser();
        $this->actingAs($verified, 'web');
        $this->getJson('/api/profile')->assertOk();
    }

    public function test_stateful_api_and_confirm_routes_are_wired(): void
    {
        $groups = Route::getMiddlewareGroups();
        $api = $groups['api'] ?? [];
        $this->assertTrue(
            collect($api)->contains(fn ($middleware) => str_contains((string) $middleware, 'EnsureFrontendRequestsAreStateful'))
        );

        $routes = collect(Route::getRoutes())->pluck('uri')->all();
        // The signed GET entry point is in the web group (session available).
        $this->assertContains('api/auth/email/verify/{id}/{hash}', $routes);
        $this->assertContains('api/auth/email/verify/auto', $routes);
        $this->assertContains('api/auth/email/verify/manual', $routes);
        $this->assertContains('api/auth/email/resend-verification', $routes);
        $this->assertContains('sanctum/csrf-cookie', $routes);
    }
}
