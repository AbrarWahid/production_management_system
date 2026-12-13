# Installation

These instructions are derived from the current repository configuration; a clean installation has not yet been verified.

## Requirements

PHP compatible with composer.lock (the root manifest declares ^8.3), Composer 2, required PHP extensions and a PDO driver, Git, and Node.js compatible with Vite 8 (22.12+ or a compatible newer LTS as a starting point) with npm.

## Local setup

```bash
git clone https://github.com/AbrarWahid/production_management_system.git
cd production_management_system
composer install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite
php artisan migrate
npm ci
npm run dev
```

Do not overwrite an existing .env or database. The repository requires access while private. SQLite is the configured default; for another database create an empty database and configure DB_CONNECTION, DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME and DB_PASSWORD before migrating. Never commit credentials.

Review RoleSeeder before running php artisan db:seed locally; replace predictable development credentials and never seed production. Use synthetic data.

Open http://127.0.0.1:8000 or the terminal's URL. If the npm PHP wrapper is incompatible, run php artisan serve and npx vite separately. Do not start composer run dev and npm run dev together, because the scripts overlap. Start a queue worker separately if needed.

## Verification

```bash
composer check-platform-reqs
php artisan route:list
php artisan test
./vendor/bin/pint --test
npm run build
```

Use an isolated test database. Inspect phpunit.xml and configuration first. Check storage access controls before creating a public storage link.
