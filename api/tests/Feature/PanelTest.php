<?php

namespace Tests\Feature;

use App\Mail\ResetPasswordMail;
use App\Mail\VerifyEmailMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class PanelTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->withHeader('Origin', 'http://localhost:3000');
    }

    private function actor($role)
    {
        $user = User::factory()->create(['is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    public function test_registration()
    {
        Mail::fake();
        $body = ['name' => 'Alice', 'email' => 'alice@example.com', 'password' => 'MyTesting123!', 'password_confirmation' => 'MyTesting123!'];
        $this->postJson('/api/auth/register', $body + ['role' => 'Admin'])->assertUnprocessable();
        $this->postJson('/api/auth/register', $body)->assertSuccessful()->assertJsonPath('data.is_admin', false);
        // Registration never authenticates the customer.
        $this->getJson('/api/auth/me')->assertUnauthorized();
        $this->assertGuest('web');
        Mail::assertSent(VerifyEmailMail::class);
    }

    public function test_login()
    {
        $user = $this->actor('Admin');
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password'])->assertOk()->assertJsonPath('data.is_admin', true);
        $this->getJson('/api/admin/dashboard')->assertOk();
        $this->getJson('/api/admin/administrators')->assertForbidden();
    }

    public function test_editor()
    {
        $this->actingAs($this->actor('Editor'));
        $this->getJson('/api/admin/dashboard')->assertOk();
        $this->getJson('/api/admin/users')->assertForbidden();
        $this->getJson('/api/admin/roles')->assertForbidden();
    }

    public function test_panel()
    {
        $admin = $this->actor('Super Admin');
        $this->actingAs($admin);
        foreach (['dashboard', 'users', 'administrators', 'roles', 'permissions', 'activity-logs'] as $route) {
            $this->getJson('/api/admin/'.$route)->assertOk();
        }
        $this->assertFalse($this->deleteJson('/api/admin/administrators/'.$admin->id)->isSuccessful());
        $body = ['name' => 'Bob', 'email' => 'bob@example.com', 'password' => 'MyTesting123!', 'password_confirmation' => 'MyTesting123!'];
        $this->postJson('/api/admin/administrators', $body + ['role' => 'Editor'])->assertSuccessful();
        $this->postJson('/api/admin/users', array_replace($body, ['email' => 'customer@example.com']))->assertSuccessful();
        $this->postJson('/api/admin/roles', ['name' => 'Designer', 'permissions' => ['admin.access', 'dashboard.view']])->assertSuccessful();
        $this->assertDatabaseHas('users', ['email' => 'bob@example.com']);
        $this->assertDatabaseHas('activity_log', ['causer_id' => $admin->id]);
    }

    public function test_recovery()
    {
        Mail::fake();
        $user = $this->actor('User');
        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])->assertOk();
        $mail = Mail::sent(ResetPasswordMail::class)->first();
        $this->postJson('/api/auth/reset-password', ['email' => $user->email, 'token' => $mail->token, 'password' => 'RandomTestPass!314', 'password_confirmation' => 'RandomTestPass!314'])->assertOk();
        $this->assertTrue(Hash::check('RandomTestPass!314', $user->fresh()->password));
    }

    public function test_access_and_status()
    {
        $this->getJson('/api/admin/dashboard')->assertUnauthorized();
        $admin = $this->actor('Super Admin');
        $this->actingAs($admin);
        $this->patchJson('/api/admin/administrators/'.$admin->id.'/status', ['is_active' => false])->assertUnprocessable();
        $user = $this->actor('User');
        $this->patchJson('/api/admin/users/'.$user->id.'/status', ['is_active' => false])->assertSuccessful();
        $this->actingAs($user->fresh())->getJson('/api/auth/me')->assertForbidden();
    }

    public function test_profile_and_permissions()
    {
        $admin = $this->actor('Admin');
        $this->actingAs($admin);
        $body = ['name' => 'Sam', 'email' => $admin->email];
        $this->putJson('/api/profile', $body + ['role' => 'Super Admin'])->assertUnprocessable();
        $this->putJson('/api/profile', $body)->assertOk();
        $this->postJson('/api/admin/roles', ['name' => 'Example', 'permissions' => []])->assertForbidden();
        $this->getJson('/api/admin/users')->assertOk();
    }

    public function test_customer_import()
    {
        $file = tempnam(sys_get_temp_dir(), 'customer');
        try {
            file_put_contents($file, json_encode([['id' => (string) Str::uuid(), 'name' => 'Sam', 'email' => 'sam@example.org', 'email_confirmed_at' => '2024-04-05', 'is_active' => true, 'plan' => 'pro', 'role' => 'Super Admin']]));
            $this->artisan('customers:import', ['file' => $file])->assertSuccessful();
            $this->assertDatabaseCount('users', 0);
            foreach ([1, 2] as $i) {
                $this->artisan('customers:import', ['file' => $file, '--apply' => true])->assertSuccessful();
            }
            $this->assertDatabaseCount('users', 1);
            $this->assertFalse(User::first()->isAdministrator());
        } finally {
            unlink($file);
        }
    }

    public function test_wrong_password()
    {
        $user = $this->actor('Editor');
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'incorrect-password'])->assertUnprocessable();
        $this->assertGuest();
    }
}
