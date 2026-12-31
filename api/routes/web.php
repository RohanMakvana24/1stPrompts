<?php

use App\Http\Controllers\Api\Auth\AuthController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

/*
|--------------------------------------------------------------------------
| Google Sign-In (Socialite)
|--------------------------------------------------------------------------
|
| These routes live in the web middleware group so Socialite can persist the
| OAuth "state" value in the session between the redirect and the callback.
|
*/

Route::prefix('api/auth/google')->group(function () {
    Route::get('/redirect', [AuthController::class, 'googleRedirect'])->name('auth.google.redirect');
    Route::get('/callback', [AuthController::class, 'googleCallback'])->name('auth.google.callback');
});
