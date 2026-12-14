import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DB_PATH, E2E_ENV, FIXTURES_FILE, ROOT, SECURE_STORAGE_ROOT, STORAGE_ROOT } from './env.mjs';
import { resetStorageRoot, verifyStorageRoot } from './storage-guard.mjs';

const run = (args) => execFileSync('php', args, {
    cwd: ROOT,
    env: { ...process.env, ...E2E_ENV },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
});

function assertSafeTarget() {
    const info = JSON.parse(run(['artisan', 'db:show', '--json']));
    const config = info.platform?.config ?? {};
    const resolved = config.database ? path.resolve(config.database) : '';

    if (config.driver !== 'sqlite' || resolved !== DB_PATH || info.platform?.connection !== 'sqlite') {
        throw new Error(
            `[e2e] Menolak menyiapkan database: koneksi default terdeteksi ${config.driver}:${config.database}. ` +
            `Yang diizinkan hanya sqlite:${DB_PATH}.`,
        );
    }
}

/** CP12L: the application (same env as the server) must resolve exactly this run's verified test storage root. */
function assertIsolatedStorage() {
    const expected = verifyStorageRoot(STORAGE_ROOT);
    const resolved = run(['tests/e2e/support/storage-root.php']).trim();
    if (resolved !== expected) {
        throw new Error(`[e2e] Menolak: disk public aplikasi = ${resolved}, seharusnya ${expected}.`);
    }
}

export function prepareDatabase() {
    if (!fs.existsSync(DB_PATH)) {
        fs.writeFileSync(DB_PATH, '');
    }

    assertSafeTarget();
    assertIsolatedStorage();
    resetStorageRoot(STORAGE_ROOT); // only this run's verified test root; development storage is never touched
    resetStorageRoot(SECURE_STORAGE_ROOT);

    run(['artisan', 'migrate:fresh', '--database=sqlite', '--force', '--seed', '--seeder=Database\\Seeders\\E2EBaselineSeeder']);

    fs.mkdirSync(path.dirname(FIXTURES_FILE), { recursive: true });
    fs.writeFileSync(FIXTURES_FILE, run(['tests/e2e/support/fixtures.php']));

    return JSON.parse(fs.readFileSync(FIXTURES_FILE, 'utf8'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const fixtures = prepareDatabase();
    console.log(`[e2e] Database siap: ${DB_PATH}`);
    console.log(`[e2e] Fixtures: ${Object.keys(fixtures).length} entri`);
}
