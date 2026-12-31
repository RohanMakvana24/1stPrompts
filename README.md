# 1stPrompts

[Set up a laptop with Neon](docs/LAPTOP-SETUP.md) · [Phase 4.5 bugs and Phase 4.6 plan](docs/PHASE-4-HANDOFF.md)

See [Authentication](docs/AUTHENTICATION.md) and [Admin panel](docs/ADMIN-PANEL.md)
for Phase 2 setup, local database selection and testing.

1stPrompts is an AI social media prompt marketplace for small business owners. This repository is a monorepo with a Next.js frontend and a Laravel API backend.

## Project structure

```text
1stPrompts/
├── web/        # Next.js 15 frontend (existing application)
├── api/        # Laravel 12 API-first backend with Sanctum
├── docs/       # Product documentation (including BRAND-MEDIA-PLAN.md)
├── .gitignore
└── README.md
```

Future backend work belongs in Laravel (`api/`). Next.js (`web/`) remains the frontend. Prompt personalization, My Media and brand profile features are planned in `docs/BRAND-MEDIA-PLAN.md` and are not implemented yet.

## Requirements

- Node.js 20+ and npm
- PHP 8.2+ with extensions: `ctype`, `curl`, `dom`, `fileinfo`, `mbstring`, `openssl`, `pdo_mysql`, `tokenizer`, `xml`, `zip`
- Composer 2
- MySQL or MariaDB (local XAMPP/MySQL works)

On Windows with XAMPP, PHP is at `C:\xampp\php\php.exe`, MySQL is at `C:\xampp\mysql\bin\mysql.exe` and Composer can be run with `php C:\xampp\php\composer.phar`.

## Frontend setup (`web/`)

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Set these values in `web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

The Supabase values are optional. The existing app uses local fallback data when they are empty. Do not commit `.env.local` or real credentials.

The frontend runs at http://localhost:3000. Production build:

```bash
cd web
npm run build
npm start
```

The reusable API client is at `web/lib/api.ts`. It reads `NEXT_PUBLIC_API_URL` and exports `api`, `apiRequest`, `ApiError` and `getApiHealth`.

## Backend setup (`api/`)

```bash
cd api
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve
```

Laravel is configured as API-first with Sanctum and CORS for `FRONTEND_URL`. Update `api/.env` with your local values:

```env
APP_NAME=1stPrompts
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=1stprompts
DB_USERNAME=root
DB_PASSWORD=
```

`api/.env.example` uses safe placeholder values and is safe to commit. Never commit `api/.env`.

## Database setup (MySQL)

Start your local MySQL server (for XAMPP, start MySQL from the XAMPP Control Panel or run):

```bash
C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
```

Create the database if it does not exist:

```sql
CREATE DATABASE IF NOT EXISTS `1stprompts`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Then run the Laravel migrations from `api/`:

```bash
php artisan migrate
php artisan migrate:status
```

This does not modify or remove any other existing database.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API and database health check |

Successful response:

```json
{
  "success": true,
  "message": "1stPrompts API is running",
  "database": "connected"
}
```

## Development commands

Run both applications independently in two terminals:

Frontend:

```bash
cd web
npm run dev
```

Backend:

```bash
cd api
php artisan serve
```

The backend serves http://localhost:8000 and the frontend serves http://localhost:3000.

## Git rules

- Keep the `.git` directory at the project root. Do not create a nested Git repository in `web/` or `api/`.
- Commit `web/.env.example` and `api/.env.example`; never commit `.env`, `.env.local`, keys or database credentials.
- Root `.gitignore` covers both applications (`node_modules`, `.next`, `vendor`, logs, environment files and build output).
