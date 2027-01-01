<?php

use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\Auth\GoogleAuthController;
use App\Http\Controllers\Api\SharedImageController;
use Illuminate\Support\Facades\Route;

Route::get('/media/{token}.webp', SharedImageController::class)
    ->where('token', '[a-f0-9]{48}')
    ->withoutMiddleware('web')
    ->middleware('throttle:120,1');

Route::get('/', function () {
    return view('welcome');
});

/*
|--------------------------------------------------------------------------
| Email verification link (signed URL)
|--------------------------------------------------------------------------
|
| Lives in the web middleware group so the GET request can persist the short
| lived confirmation state in the server session. It never logs the user in.
|
*/

Route::get('/api/auth/email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])
    ->name('verification.verify');

/*
|--------------------------------------------------------------------------
| Google Sign-In (Socialite)
|--------------------------------------------------------------------------
|
| These routes live in the web middleware group so Socialite can persist the
| OAuth "state" value in the session between the redirect and the callback.
|
*/

Route::prefix('api/auth/google')->middleware('throttle:30,1')->group(function () {
    Route::get('/redirect', [GoogleAuthController::class, 'redirect'])->name('auth.google.redirect');
    Route::get('/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');
    Route::get('/connect', [GoogleAuthController::class, 'connect'])->name('auth.google.connect');
    Route::get('/reauth', [GoogleAuthController::class, 'reauth'])->name('auth.google.reauth');
});
