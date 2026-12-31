# 1stPrompts laptop setup

આ guide Ubuntu/Linux laptop અને હાલના shared Neon development database માટે છે. આ PC પર PHP 8.3, Composer 2, Node.js 24 અને npm વપરાય છે. Laravel `api/`માં છે અને Next.js `web/`માં છે.

## 1. જૂના PC પરથી શું લઈ જવું

| વસ્તુ | Laptopમાં ક્યાં રાખવી |
|---|---|
| હાલની Laravel configuration | `api/.env` |
| Next.js local configuration | `web/.env.local` |
| Category covers | `api/storage/app/public/categories/` |
| Prompt previews અને thumbnails | `api/storage/app/public/uploads/prompts/` |
| Private originals અને draft images | `api/storage/app/private/uploads/prompts/` |

**હા, હાલની સાચી `api/.env` laptop પર એ જ જગ્યાએ paste કરી શકાય.** Private transfer માટે encrypted drive અથવા password manager વાપરો. Git, chat કે shared folderમાં secrets મૂકશો નહીં. જૂના PC પર `web/.env.local` ન હોય તો નીચેની એક settingથી બનાવી શકાય. Rootની `.env.local` એકલી મૂકવાથી આ બે apps configure નહીં થાય.

Neon બંને PCs પર database share કરે છે. Upload કરેલી files local disk પર રહે છે. ઉપરના જે folders હોય તેની અંદરની files relative paths સાથે copy કરો. પહેલેથી રહેલી નવી files overwrite ન કરો. `api/public/storage` symlink ફરી બનાવવાની છે. `vendor`, `node_modules`, `.next`, caches, logs કે `token.txt` copy કરવાની જરૂર નથી. બંને PC પર નવા uploads થતા હોય તો એક media host નક્કી કરો અથવા shared storage ગોઠવો.

## 2. Tools તપાસો

Ubuntu 24.04 પર PHP extensions માટે આ packages ઉપયોગી છે. અન્ય Linux versionsમાં PHP package names બદલાઈ શકે.

```bash
sudo apt update
sudo apt install git unzip php8.3-cli php8.3-pgsql php8.3-gd php8.3-mbstring php8.3-xml php8.3-curl php8.3-zip php8.3-sqlite3
```

Composer 2 અને Node.js 24 સાથે npm install કરેલા હોવા જોઈએ. Node version manager હોય તો `nvm install 24` અને `nvm use 24` ચલાવો.

```bash
git --version
php -v
composer --version
node -v
npm -v
php -m | grep -Ei 'pdo_pgsql|gd|exif|fileinfo|mbstring'
```

Shared Neon વાપરવા local PostgreSQL server કે MySQL install કરવાની જરૂર નથી.

## 3. GitHub પરથી code લો

```bash
git clone https://github.com/RohanMakvana24/1stPrompts.git
cd 1stPrompts
```

Private repository માટે તમારા GitHub accountથી authenticate કરો. Token clone URLમાં ન લખો. પહેલેથી clone કર્યું હોય તો repo rootમાં `git status` અને પછી `git pull --ff-only origin main` ચલાવો. Local edits હોય તો પહેલાં સાચવી લો.

## 4. Environment files

હવે જૂની `api/.env` paste કરો. નવી ફાઇલનું નામ `.env.txt` ન થઈ જાય એ તપાસો. હાલની shared environment માટે એ જ `APP_KEY` રાખો. `php artisan key:generate` ફરી ન ચલાવો.

`api/.env`માં નીચેની local settings ચકાસો. આ માત્ર reference છે. Existing file આખી આ snippetથી બદલી ન નાખશો.

```dotenv
APP_ENV=local
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000
SANCTUM_STATEFUL_DOMAINS=localhost:3000,localhost:8000,127.0.0.1:3000,127.0.0.1:8000
SESSION_DOMAIN=null
DB_CONNECTION=pgsql
DB_SSLMODE=require
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
```

હાલની Neon connection, Brevo SMTP અને Google OAuth values જાળવો. `DB_URL` ભરેલું હોય તો એમાં પણ સાચો database અને હાલનો password હોવો જોઈએ. `api/.env.example`ના MySQL defaults shared Neon માટે યોગ્ય નથી. Brevoમાં IP restriction ચાલુ હોય તો laptopના networkનો outbound IP authorize કરો.

`web/.env.local` માટે નીચેની setting પૂરતી છે.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000/api
```

Database password, Laravel APP_KEY, Google secret કે SMTP key frontendમાં મૂકશો નહીં. આ setupમાં legacy Supabase variables ખાલી રાખો.

```bash
chmod 600 api/.env web/.env.local
git check-ignore api/.env web/.env.local
```

બંને paths ignore થયેલા દેખાવા જોઈએ.

## 5. Terminal 1 — Laravel API

Repo rootમાંથી ચલાવો.

```bash
cd api
composer install
composer check-platform-reqs
php artisan config:clear
php artisan storage:link
php artisan migrate:status
php artisan serve
```

Valid storage link પહેલેથી હોય તો `storage:link` skip કરો. API health માટે [localhost:8000/api/health](http://localhost:8000/api/health) ખોલો. Laravel dev server projectની upload limits આપમેળે load કરે છે.

**Shared Neon પર laptop setup માટે migration, seed, permission sync કે import ફરી ચલાવવાના નથી.** Pending migration દેખાય તો correct Neon branch તપાસો. `migrate:fresh`, `db:wipe` અને automated tests shared database પર ન ચલાવો.

## 6. Terminal 2 — Next.js

બીજા terminalમાં repo root ખોલીને ચલાવો.

```bash
cd web
npm ci
npm run dev
```

- [Website](http://localhost:3000)
- [Login](http://localhost:3000/login)
- [Admin prompts](http://localhost:3000/admin/prompts)

હાલનું admin account જ વાપરો. Credentials Gitમાં નથી. Login માટે browserમાં સતત `localhost` વાપરો. `127.0.0.1` સાથે mix કરવાથી cookiesમાં સમસ્યા આવી શકે. Google callback Google Consoleમાં પણ match થવો જોઈએ.

Database queue વાપરતા jobs માટે જરૂર હોય ત્યારે અલગ terminalમાં `cd api` અને `php artisan queue:work` ચલાવો. Shared queue પર બીજો worker લગાડતાં પહેલાં ચકાસો કે કયા jobs process થશે.

## 7. રોજ કામ ચાલુ કરતી વખતે

એક PC પરથી changes commit અને push કરો. બીજા PC પર pull કર્યા પછી lockfiles બદલાઈ હોય તો સંબંધિત install command ફરી ચલાવો. `.env` બદલ્યા પછી Laravel config clear કરો અને બંને dev servers restart કરો. દરરોજ સામાન્ય રીતે `api/`માં `php artisan serve` અને `web/`માં `npm run dev` પૂરતા છે.

### Troubleshooting

- **Database connection error** — `pdo_pgsql`, internet, Neon host, SSL અને `DB_URL` તપાસો.
- **Images missing** — media folders, storage link અને `APP_URL` તપાસો. Private folder public સાથે link ન કરો.
- **419 / login loop** — બંને ports, stateful domains અને API URL તપાસો. જૂની localhost cookies સાફ કરીને ફરી login કરો.
- **Editorમાં categories/tags 422** — [Phase 4 handoff](PHASE-4-HANDOFF.md) જુઓ. આ known code issue છે. Database reset કરશો નહીં.
