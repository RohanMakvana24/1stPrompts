# Shared authentication

Next.js serves /login, /forgot-password, /reset-password and /profile.
Laravel Sanctum manages the session for all roles. Use localhost consistently.

| Setting | Development value |
| --- | --- |
| NEXT_PUBLIC_API_URL in web/.env.local | http://localhost:8000/api |
| APP_URL | http://localhost:8000 |
| FRONTEND_URL | http://localhost:3000 |
| SANCTUM_STATEFUL_DOMAINS | localhost:3000,localhost:8000 |
| SESSION_DRIVER | database |
| MAIL_MAILER | log for local testing only |

Use HTTPS, secure cookies and a real mail transport in production. Local mail
logs contain private recovery links. Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
and GOOGLE_REDIRECT_URI in api/.env. Register http://localhost:8000/api/auth/google/callback
with Google for development. Run php artisan config:clear after changing configuration.

The client requests /sanctum/csrf-cookie before writes and sends credentials
and the XSRF header. GET /api/auth/me restores the current account. Registration
creates a User. Login sends staff to /admin and customers to /. POST /api/auth/logout
ends the shared session. Run php artisan route:list --path=api for the full API.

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
