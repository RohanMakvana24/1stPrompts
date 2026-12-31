<?php

namespace Tests\Support;

use Illuminate\Http\RedirectResponse;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Contracts\User;
use RuntimeException;
use Throwable;

class FakeGoogleProvider implements Provider
{
    /** @var array<string, mixed> */
    public array $withParameters = [];

    public int $redirectCalls = 0;

    public int $userCalls = 0;

    public function __construct(
        private readonly ?User $user = null,
        private readonly ?Throwable $exception = null,
    ) {}

    public function with(array $parameters): self
    {
        $this->withParameters = $parameters;

        return $this;
    }

    public function redirect(): RedirectResponse
    {
        $this->redirectCalls++;

        return redirect()->away('https://accounts.google.com/o/oauth2/auth?state=fake-state&client_id=test-client');
    }

    public function user(): User
    {
        $this->userCalls++;

        if ($this->exception) {
            throw $this->exception;
        }

        if (! $this->user) {
            throw new RuntimeException('No fake Google user configured.');
        }

        return $this->user;
    }
}
