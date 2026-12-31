# Next.js administration

The panel uses web/app/admin and AppProvider. The Laravel API uses Sanctum,
Socialite, Spatie Permission and Activitylog. See composer.lock and package-lock.json
for pinned versions. Users have status, profile, last login, email verification
fields and external identity fields. Roles and activity events use separate tables.

Customer management shows the effective avatar (uploaded avatar, then Google
photo, then initials), name, email, Active / Inactive status, a Verified /
Unverified badge with the verification date, authentication provider badge,
Google connected status, registration date and last login date. Provider
badges are Email, Google and Email + Google, derived from trusted backend
fields (`google_id` and `password_configured`). The customer listing has a
provider filter for All providers, Email, Google and Email + Google. Customer
details show authentication provider, Google connected status, email
verification, account status, registration date and last login. Provider IDs,
passwords, hashes, tokens and Google secrets are never returned by admin APIs.

Authentication events (registration, verification requested, email verified,
login, logout, password reset, password changed, Google registration/login,
Google connect/disconnect/reauth, local password configured, Google failures
and provider conflicts) are written to the existing activity log without
secrets. Phase 2 documentation: [Google OAuth setup](GOOGLE-OAUTH-SETUP.md).

## Local setup

The application uses Neon PostgreSQL (`DB_CONNECTION=pgsql`). Preserve the
current connection and data. See the [project roadmap](ROADMAP.md) before
changing the database connection.

Once MySQL is configured and existing data is backed up, run from api

    composer install
    php artisan migrate --seed
    php artisan storage:link
    php artisan admin:create
    php artisan serve

Create the storage link only once. Use the hidden password prompt.
In another terminal run npm ci and npm run dev from web. Open
http://localhost:3000/login and use the administrator account.

| Role | Default modules |
| --- | --- |
| Super Admin | All modules including staff and role management |
| Admin | Overview, customers, activity logs and profile |
| Editor | Overview and profile |
| User | Public site and customer profile |

For new modules add permissions to api/config/rbac.php, run the permissions
seeder and grant new permissions to existing roles. Add protected API routes,
model policies, a Next.js page and a permission-aware navigation entry.
Grant admin.access and dashboard.view to roles that need the overview.

Run php artisan test from api with the isolated SQLite configuration.
Run npm run build from web. Check login, refresh, authorization, status,
profile changes, registration, verification, Google connect/disconnect and
logout in a separate browser session. See [Authentication](AUTHENTICATION.md)
for the auth flows and [Google OAuth setup](GOOGLE-OAUTH-SETUP.md) for Google
Cloud, environment and browser testing steps.

## Categories and tags

See [Categories and tags](CATEGORIES-TAGS.md) for admin controls, permissions, data import and cover storage.
