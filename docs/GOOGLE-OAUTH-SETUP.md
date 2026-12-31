# Google OAuth setup guide

Phase 2 Google OAuth is implemented in Laravel Socialite and the Next.js
website. The code and automated tests use mocked Google responses. Real Google
login works only after the project owner configures the Google Cloud project
and the Laravel environment.

Never commit real Google credentials, `api/.env` or client secrets. Google
secrets stay only in Laravel configuration and must never appear in Next.js,
`NEXT_PUBLIC_*` variables or browser storage.

## 1. Google Cloud project

1. Open https://console.cloud.google.com/ and sign in with the project owner
   account.
2. Create a new project, for example `1stPrompts Auth`, or select an existing
   project.
3. Open **APIs & Services → OAuth consent screen** (also called **Google Auth
   Platform → Branding** in newer consoles).
4. Choose **External** user type for public customer signups. Use **Internal**
   only for a private Workspace organisation.
5. Complete the application branding:
   - App name: `1stPrompt`
   - User support email: the owner's support address
   - App logo: optional; use a square logo on a light background
   - Application home page: `http://localhost:3000` for local development or
     the public website URL in production
   - Privacy policy and terms of service links: public HTTPS URLs in
     production
   - Authorised domains: add the public website domain and backend domain in
     production. `localhost` is for local testing only.
   - Developer contact email: the owner's email
6. Add test users while the app is in **Testing** mode. Add each Google account
   that you will use for manual verification.
7. Save the consent screen configuration.

## 2. Required identity scopes

Request only these basic identity scopes. The application does not request
Gmail, Drive, Calendar or offline access.

- `openid`
- `profile` (display name and profile photo)
- `email` (email address and verification status)

Laravel Socialite's Google provider requests `openid profile email` by default.
The application asks Google to show the account chooser with
`prompt=select_account` and uses `access_type=online`. Access and refresh
tokens are never stored in the database or browser.

If Google asks for scope verification, explain that the app uses the basic
profile and email to create and sign in to customer accounts.

## 3. Web application OAuth client

1. Open **APIs & Services → Credentials**.
2. Click **Create credentials → OAuth client ID**.
3. Choose **Web application**.
4. Set a clear name, for example `1stPrompt Web`.
5. Add **Authorised JavaScript origins**:
   - Local: `http://localhost:3000` (frontend) and optionally
     `http://localhost:8000`
   - Production: the public HTTPS website origin.
6. Add **Authorised redirect URIs**:
   - Local:
     `http://localhost:8000/api/auth/google/callback`
   - Production:
     `https://your-api-domain.example/api/auth/google/callback`
7. Create the client and copy the **Client ID** and **Client secret**.
   The secret is shown once; store it safely.

The redirect URI must match `GOOGLE_REDIRECT_URI` exactly, including scheme,
host, port and path. A mismatch causes `redirect_uri_mismatch`.

## 4. Environment variables

Set these values in `api/.env` on the backend server. Keep the existing Neon
PostgreSQL and Brevo settings unchanged.

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000
```

Local development values:

- Backend URL: `http://localhost:8000`
- Frontend URL: `http://localhost:3000`
- Callback URL: `http://localhost:8000/api/auth/google/callback`

Production values:

- `APP_URL=https://api.your-domain.example`
- `FRONTEND_URL=https://your-domain.example`
- `GOOGLE_REDIRECT_URI=https://api.your-domain.example/api/auth/google/callback`
- Use HTTPS for both sites. The session cookie and Sanctum stateful domain
  configuration must use the production domains.

Leave `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` empty when Google OAuth is
not configured yet. The login page and profile page show a clear message and
normal email/password login continues to work.

Do not put Google values in `web/.env.local` or `NEXT_PUBLIC_*` variables.

### Laravel configuration cache

After changing environment values, clear cached configuration from `api`:

    php artisan config:clear

In production with cached configuration, rebuild it:

    php artisan config:cache

Then reload the PHP-FPM or web server process if needed.

## 5. Database migration

Phase 2 adds one incremental migration:

`api/database/migrations/2026_12_31_030000_add_google_oauth_fields_to_users_table.php`

It adds nullable Google identity metadata (`google_email`,
`google_avatar_url`, `google_connected_at`) and `password_configured`. It keeps
existing password hashes, administrators and users. It does not run
`migrate:fresh`, `migrate:refresh`, truncation or destructive resets.

Back up the shared Neon database first. After code review, the project owner
runs from `api`:

    php artisan migrate

Do not run migrations against the shared Neon database from automated tests.
Tests use isolated SQLite in memory. The existing unique `users.google_id`
constraint protects provider identity uniqueness at database level.

## 6. Local manual testing checklist

1. Confirm `api/.env` has the Google client ID, client secret and redirect URI.
2. Run `php artisan config:clear` from `api`.
3. Confirm the redirect URI in Google Cloud matches
   `http://localhost:8000/api/auth/google/callback`.
4. Start the Laravel backend on `http://localhost:8000` and the Next.js
   frontend on `http://localhost:3000`.
5. Open `http://localhost:3000/login` in a fresh browser window.
6. Click **Continue with Google**. Check that:
   - the button shows a loading state and does not accept duplicate clicks;
   - Google shows the account chooser;
   - cancelling returns to the login page with a clear message;
   - a new Google account creates a verified customer, logs in, redirects to
     `/`, and shows the toast "Welcome to 1stPrompt! Your account is ready.";
   - the welcome email is sent once through Brevo.
7. Sign out and sign in with Google again. Check that the same customer ID is
   used and the toast says "Welcome back!".
8. Test an existing verified email/password account with Google:
   - Google login must not silently merge or log in;
   - sign in with the password, confirm the link prompt, and verify both login
     methods work afterwards.
9. Test an existing unverified email/password account: Google login must show
   the verification next step and must not link automatically.
10. Open `/profile`:
    - upload a custom avatar and check it takes priority over the Google photo;
    - connect and disconnect Google;
    - check that a Google-only account cannot disconnect before setting a
      password and shows "Please set a password before disconnecting Google.";
    - set a password as a Google-only customer, then sign in with email and
      password;
    - confirm the confirmation dialog before disconnecting Google.
11. Open `/admin/users` as an admin:
    - check provider badges (Email, Google, Email + Google);
    - filter by each provider;
    - check customer details show provider, Google status, email verification,
      account status, last login and registration date.
12. Test a cancelled login, a wrong redirect URI, missing credentials, an
    inactive account and an admin account. Confirm errors are friendly and
    never show raw Laravel, SQL or Google API responses.
13. Check keyboard navigation on the Google and profile buttons and verify
    the browser Back button restores the login button state.
14. Test on mobile width: login, profile, admin customer listing and the
    disconnect dialog.

There is no real Google login verification until these browser checks pass
with real owner credentials.

## 7. Troubleshooting

- **`redirect_uri_mismatch`**: the URI in Google Cloud must exactly match
  `GOOGLE_REDIRECT_URI`, including `http`/`https`, port and trailing path.
- **Google sign-in is not available**: `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` or `GOOGLE_REDIRECT_URI` is empty, or Laravel cached
  old configuration. Set the values and run `php artisan config:clear`.
- **Invalid or expired Google sign-in session**: the OAuth state or intent
  expired (10 minutes) or the session cookie was lost. Try again from the
  login page. Check `SESSION_DOMAIN`, `SANCTUM_STATEFUL_DOMAINS` and HTTPS
  cookies in production.
- **Google email is not verified**: use a Google account with a verified
  email address. Unverified Google identities are rejected by design.
- **Account conflict or provider already linked**: the Google identity is
  already linked to another customer, or the email belongs to an existing
  account. Sign in with the existing password to confirm linking, or use the
  correct Google account. The app never moves a provider identity silently.
- **Administrator blocked**: Google OAuth is for customer accounts only.
  Administrators use their existing password login.
- **Deactivated account**: an inactive account cannot sign in or link Google.
  Contact the administrator. The app never reactivates accounts.
- **Missing signup email / Brevo issues**: Brevo SMTP is separate from Google
  OAuth. See [Authentication](AUTHENTICATION.md) for Brevo settings.
- **Database errors after deployment**: run the incremental migration after a
  backup. Do not use `migrate:fresh` on the shared database.
- **Session cookie not set behind a proxy**: configure trusted proxies and
  HTTPS, and keep `SESSION_SECURE_COOKIE=true` in production.
