# Shared authentication

Next.js (`web/`) serves all website pages: `/login` (login + signup form),
`/forgot-password`, `/reset-password` and `/profile`. Laravel (`api/`) is the
backend and exposes the JSON API only. Laravel Blade views exist only for
email templates. The session is a Laravel Sanctum cookie session shared by all
roles. Use localhost consistently.

The database is Neon PostgreSQL (`DB_CONNECTION=pgsql`). Preserve that
connection and the existing data.

## Configuration

| Setting | Development value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` in `web/.env.local` | `http://localhost:8000/api` |
| `APP_URL` | `http://localhost:8000` |
| `FRONTEND_URL` | `http://localhost:3000` |
| `SANCTUM_STATEFUL_DOMAINS` | `localhost:3000,localhost:8000` |
| `SESSION_DRIVER` | `database` |
| `EMAIL_VERIFICATION_EXPIRE` | `30` (minutes) |
| `EMAIL_VERIFICATION_RESEND_COOLDOWN` | `60` (seconds) |
| `GOOGLE_CLIENT_ID` | empty until owner configures it |
| `GOOGLE_CLIENT_SECRET` | empty until owner configures it |
| `GOOGLE_REDIRECT_URI` | `http://localhost:8000/api/auth/google/callback` |
| `AUTH_RECENT_TIMEOUT` | `15` (minutes) |

### Brevo SMTP

`api/.env` and `api/.env.example` use these Laravel 12 mail settings:

```env
MAIL_MAILER=smtp
MAIL_SCHEME=null
MAIL_HOST=smtp-relay.brevo.com
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM_ADDRESS=
MAIL_FROM_NAME="1stPrompt"
```

Port 587 with `MAIL_SCHEME=null` negotiates STARTTLS. The SMTP transport
verifies the server certificate (`MAIL_VERIFY_PEER=true` by default).

`MAIL_USERNAME`, `MAIL_PASSWORD` and `MAIL_FROM_ADDRESS` stay empty until the
project owner provides the real values. Never commit `.env` or real
credentials.

Optional branding variable: `MAIL_BRAND_LOGO_URL` must be a public HTTPS URL
in production so email logos do not depend on localhost. When it is empty the
email templates use a text wordmark.

### Remaining manual configuration

To activate real Brevo delivery:

1. Create a Brevo account and verify the sender address or domain.
2. Generate an SMTP key in Brevo and copy the SMTP login.
3. Set `MAIL_USERNAME`, `MAIL_PASSWORD` and `MAIL_FROM_ADDRESS` in `api/.env`.
4. Set `MAIL_BRAND_LOGO_URL` to a public HTTPS logo URL.
5. Set `APP_URL` and `FRONTEND_URL` to the public URLs.
6. Run `php artisan config:clear`, then test registration, resend, reset and
   welcome emails with a real inbox.

Real Brevo delivery is not verified until this is done.

## Authentication flow (Phase 1)

- Registration (`POST /api/auth/register`) creates an active `User` account
  with `email_verified_at = null`. Public registration cannot set roles,
  permissions, verification status or other privileged fields. The customer
  is not logged in. The signup form switches to the login form and shows a
  success toast.
- Verification email: a signed URL is sent with a single-use token. Only the
  SHA-256 hash of the token is stored in `email_verification_tokens`. The link
  expires after `EMAIL_VERIFICATION_EXPIRE` (30) minutes and is bound to the
  user id and current email address.
- Registration binds the pending signup to the original browser session with
  server-side session state.
- Opening the link (GET) never logs in. It validates the signed URL and token,
  stages a short-lived authorization in the server session and redirects to
  `/login?verification=confirm`. In the original signup browser the URL also
  has `auto=1` and the login page shows only a "Verifying your account..."
  spinner while it auto-POSTs to `/api/auth/email/verify/auto`. No second
  button click is needed. The automatic endpoint repeats every check on the
  server: it needs valid staged state, the original signup session binding for
  the same user and email, server-side `auto_confirm` eligibility, and a valid
  unused token. The `auto=1` URL value is only a UI hint and never authorizes
  automatic confirmation. If automatic confirmation is rejected, the login
  page shows the manual confirmation button.
- In another browser or device the same URL has no `auto=1` and the login page
  keeps the manual "Verify My Email" fallback. The button POSTs to the separate
  `/api/auth/email/verify/manual` endpoint, which still needs valid staged
  server-side state from the signed link. A failed automatic attempt never
  consumes the token, so manual confirmation can still complete.
- Both confirmation endpoints consume the token atomically, verify the email,
  log the customer in with the Sanctum web session, regenerate the session id
  and update `last_login_at` / `last_login_ip`. GET alone never consumes the
  token or authenticates, which protects against email scanners and replay.
- Expired or invalid links redirect to `/login?verification=expired` or
  `/login?verification=invalid` with an error toast and the resend option.
- The welcome email is sent once, only after the first successful
  verification (`users.welcome_email_sent_at`). A verification link never
  grants administrator access; administrator accounts are verified but not
  logged in by the link.
- Resend is available on the login form (`POST
  /api/auth/email/resend-verification`) without a session. It invalidates old
  tokens, enforces the 60-second cooldown on the server (cache) and on the
  frontend (localStorage), and applies per-IP and per-account rate limits. The
  response is generic so it does not reveal whether an email exists.
- Login (`POST /api/auth/login`) blocks unverified (`EMAIL_NOT_VERIFIED`) and
  inactive (`ACCOUNT_INACTIVE`) accounts. Wrong credentials return one generic
  message. Verified staff are redirected to `/admin`, verified customers to
  `/`. Protected customer routes (`/api/profile*`) and admin routes also
  enforce email verification on the backend.
- Password recovery (`POST /api/auth/forgot-password`) always returns the same
  generic response. Reset tokens use Laravel's expiring broker (60 minutes).
  `POST /api/auth/reset-password` hashes the new password, invalidates other
  sessions/remember tokens, sends a "password changed" email and never marks
  the email as verified or logs the customer in.
- Activity logging records registration, verification requested, email
  verified, login, logout, password reset and password changed. Passwords,
  tokens, cookies and SMTP credentials are never logged.
- Mail delivery failures are reported but never roll back a successful
  registration, verification or password change.

## Google OAuth authentication (Phase 2)

Google OAuth uses Laravel Socialite's stateful authorization code flow and
only the `openid profile email` scopes. Credentials stay in `api/.env` and
`config/services.php` and are never exposed to Next.js or the browser. When
Google credentials are missing, the UI shows a clear message and normal
email/password login continues to work. See the
[Google OAuth setup guide](GOOGLE-OAUTH-SETUP.md) for Google Cloud setup and
manual browser testing.

### Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/auth/google/redirect` | Start customer login/signup with Google |
| GET | `/api/auth/google/callback` | Handle Google callback for login, connect or reauth |
| GET | `/api/auth/google/connect` | Start linking Google for the signed-in customer |
| GET | `/api/auth/google/reauth` | Reauthenticate a Google-linked customer |
| POST | `/api/auth/google/link/confirm` | Confirm pending Google link after password login |
| POST | `/api/auth/google/link/cancel` | Cancel a pending Google link |
| POST | `/api/auth/google/disconnect` | Disconnect Google (requires a local password) |
| POST | `/api/auth/reauth` | Confirm identity with the current password |
| POST | `/api/profile/password/set` | Set a first password for a Google-only customer |

### Login and registration

- The Google button on `/login` (login and signup tabs) redirects to
  `/api/auth/google/redirect`. The route stores a short-lived server-side
  intent and lets Socialite store and validate OAuth `state`. Account selection
  is requested with `prompt=select_account`.
- A valid Google identity needs a stable provider ID, a valid email address and
  a Google-verified email (`email_verified === true`). Missing identities and
  unverified Google emails are rejected.
- A new Google customer gets: Google display name, normalized email,
  `google_id`, `google_email`, validated Google profile photo URL,
  `google_connected_at`, `email_verified_at` (Google already verified it),
  `is_active = true`, `plan = free`, role `User`, `last_login_at/IP`, and a
  random unusable password hash with `password_configured = false`. Google
  registration never grants admin access and never sends a second Brevo
  verification email. The welcome email is sent once through the existing
  `welcome_email_sent_at` claim; delivery failures never break login.
- A returning Google customer is resolved by the stable Google provider ID.
  Name, uploaded avatar, plan, roles, business details and account ID are
  preserved. Google photo/email metadata and last login are updated. The
  session ID is regenerated, recent authentication is recorded and the login
  is written to the activity log. No duplicate account or second welcome email
  is created.
- Signup/login with Google redirects to the frontend homepage with a fixed
  `oauth=google_registered` or `oauth=google_login` flag. The frontend shows
  the success toast and removes the query flag. Tokens and provider IDs never
  appear in redirect URLs, localStorage or sessionStorage.
- Inactive, deleted and administrator accounts are blocked from Google login
  and linking. Administrators keep their existing password login.

### Secure account linking

- Existing email/password accounts are never merged by email alone. If Google
  login matches a verified local customer email, Laravel stores a short-lived
  server-side pending link bound to that customer ID and redirects to the
  login page. The customer must sign in with the password; only then can the
  frontend show the link confirmation and call
  `/api/auth/google/link/confirm` (CSRF-protected, recent-authentication
  required). The original customer ID, plan, data and password are preserved.
- Existing unverified local accounts are not linked or authenticated. The
  customer gets a next step to sign in with the password and verify the email
  first.
- A Google identity already linked to another account is rejected with a
  provider-conflict error and is never moved automatically.
- Signed-in customers link Google only through the separate connect intent,
  bound in the server-side session to the initiating customer and requiring
  recent authentication. A signed-in customer cannot be silently switched by
  the normal login flow.
- `users.google_id` is unique, and concurrent callbacks resolve through the
  unique constraints inside database transactions without duplicate accounts.

### Profile, connected accounts and recent authentication

- The Next.js `/profile` page has a Connected Accounts / Login & Security
  section showing Google connection status and connected email, email
  verification status, password status, and Connect/Disconnect/Set Password/
  Change Password actions with loading and error states.
- Sensitive actions require recent authentication (default 15 minutes): set
  password, change password, link/confirm link and disconnect. A stale session
  gets `REAUTH_REQUIRED` and can confirm with the current password or Google
  reauthentication (same linked Google identity only).
- Set Password uses Laravel validation and hashing, rotates credentials,
  invalidates other sessions/tokens, regenerates the current session, sends the
  branded password-changed email and logs `password_configured`.
- Disconnect requires confirmation in the UI. A Google-only customer without a
  local password gets HTTP 422 `LAST_LOGIN_METHOD` with
  "Please set a password before disconnecting Google." The customer is never
  left without a usable login method.
- Email/password registration, verification, login, resend, recovery, reset,
  remember me, admin login and role checks remain unchanged from Phase 1.

### Activity logging and security

Activity log events now include `google_auth_failed`, `provider_conflict`,
`google_connected`, `google_disconnected`, `google_reauth` and
`password_configured` in addition to the Phase 1 events. Google access tokens,
refresh tokens, authorization codes, client secrets, passwords, session IDs,
verification tokens and provider IDs are never logged or exposed by admin
APIs. Admin customer APIs expose only provider classification
(`email`, `google`, `email_google`), connected status and verification fields.

## Email templates

Branded Blade templates with plain-text fallbacks live in
`api/resources/views/emails/`:

- `layout.blade.php` – shared responsive layout
- `verify-email.blade.php` / `verify-email-text.blade.php`
- `welcome.blade.php` / `welcome-text.blade.php`
- `reset-password.blade.php` / `reset-password-text.blade.php`
- `password-changed.blade.php` / `password-changed-text.blade.php`

Mailables live in `api/app/Mail/`. Mail is sent synchronously, so no queue
worker is required. If mailables are changed to queued later, run
`php artisan queue:work` (the default `QUEUE_CONNECTION` is `database`).

## Local testing

- Automated tests use isolated SQLite in memory and `MAIL_MAILER=array`
  (`api/phpunit.xml`), with `Mail::fake()`. No Brevo credentials are needed.
- For manual local testing without Brevo credentials, set
  `MAIL_MAILER=log` in `api/.env` (links are written to `storage/logs/laravel.log`)
  or use a local mail catcher. Missing SMTP credentials do not crash the app.
- Run `php artisan test` from `api`.
- Run `npx tsc --noEmit` and `npm run build` from `web`.

The client requests `/sanctum/csrf-cookie` before writes and sends credentials
and the XSRF header. GET `/api/auth/me` restores the current account. POST
`/api/auth/logout` ends the shared session. Run `php artisan route:list --path=api`
for the full API.

Google OAuth is implemented in Phase 2. Configure `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` in `api/.env`, run
`php artisan config:clear`, and follow the
[Google OAuth setup guide](GOOGLE-OAUTH-SETUP.md). The owner must apply the
incremental Google fields migration after a Neon backup and test real login in
a browser; automated tests use mocked Google identities.

## Legacy Supabase customers

No live export was present. Back up both databases and import before opening
public signups. Each item in the trusted JSON array must contain id (Supabase UUID),
email, email_confirmed_at, name, plan (free or pro) and is_active (boolean).
Use only confirmed identities. Keep this file outside the repository and web root.
Exclude passwords and tokens. Run from api, starting with the dry run.

    php artisan customers:import /private/customers.json
    php artisan customers:import /private/customers.json --apply

The importer rolls back conflicts, skips matching identities and grants only
User access. Imported customers use password recovery. The legacy UUID is
retained. Favourites, copy logs and billing records remain at their source.
A Laravel session does not authorize Supabase RLS or its copy RPC. Before live
cutover migrate those records or implement a verified server integration.
Check subscription entitlements separately. Without Supabase configuration
the sample catalog uses browser-local history and favourites.
