# Next.js administration

The panel uses web/app/admin and AppProvider. The Laravel API uses Sanctum,
Socialite, Spatie Permission and Activitylog. See composer.lock and package-lock.json
for pinned versions. Users have status, profile, last login and external identity
fields. Roles and activity events use separate tables.

## Local setup

Phase 2 requires MySQL Server for development and production. The temporary
MariaDB instance on port 3307 remains a pending migration. See the
[project roadmap](ROADMAP.md) before changing the database connection.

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
profile changes, registration and logout in a separate browser session.
Verify Google and outbound email with configured provider credentials before launch.
