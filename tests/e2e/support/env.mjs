import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { e2eStorageRoot, verifyStorageRoot } from './storage-guard.mjs';

export const ROOT = path.resolve(import.meta.dirname, '../../..');
export const CACHE_DIR = path.join(ROOT, 'tests/e2e/.cache');
export const AUTH_DIR = path.join(CACHE_DIR, 'auth');
export const FIXTURES_FILE = path.join(CACHE_DIR, 'fixtures.json');
export const DB_PATH = path.join(ROOT, 'database/e2e.sqlite');
export const PORT = Number(process.env.E2E_PORT || 8010);
export const BASE_URL = `http://127.0.0.1:${PORT}`;
// CP12L: isolated public-disk root for this run (verified; throws before the server starts if unsafe).
export const STORAGE_ROOT = verifyStorageRoot(e2eStorageRoot(PORT), { create: true });
// Phase 11 (B-1): isolated root for the private `secure` disk, verified by the same fail-closed guard.
export const SECURE_STORAGE_ROOT = verifyStorageRoot(`${e2eStorageRoot(PORT)}-secure`, { create: true });

function appKey() {
    const file = path.join(CACHE_DIR, 'app-key');
    if (fs.existsSync(file)) {
        return fs.readFileSync(file, 'utf8').trim();
    }
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const key = `base64:${crypto.randomBytes(32).toString('base64')}`;
    fs.writeFileSync(file, key);
    return key;
}

/**
 * Real environment variables take precedence over any .env file in Laravel,
 * so the E2E server and artisan commands are pinned to the throwaway SQLite
 * database regardless of what the developer's .env contains.
 */
export const E2E_ENV = {
    APP_ENV: 'e2e',
    APP_KEY: appKey(),
    APP_DEBUG: 'true',
    APP_URL: BASE_URL,
    DB_CONNECTION: 'sqlite',
    DB_DATABASE: DB_PATH,
    DB_URL: '',
    SESSION_DRIVER: 'cookie',
    CACHE_STORE: 'array',
    QUEUE_CONNECTION: 'sync',
    MAIL_MAILER: 'array',
    BROADCAST_CONNECTION: 'log',
    LOG_CHANNEL: 'stderr',
    PHP_CLI_SERVER_WORKERS: '4',
    PHP_INI_SCAN_DIR: `:${path.join(ROOT, '.php')}`,
    FILESYSTEM_PUBLIC_ROOT: STORAGE_ROOT,
    FILESYSTEM_SECURE_ROOT: SECURE_STORAGE_ROOT,
};

export const ROLE_ACCOUNTS = {
    customer: 'customer@polman.com',
    staff_dpb: 'staff.dpb@polman.com',
    ketua_dpb: 'ketua.dpb@polman.com',
    staff_ppc: 'staff.ppc@polman.com',
    ketua_ppc: 'ketua.ppc@polman.com',
    staff_logistik: 'staff.logistik@polman.com',
    ketua_logistik: 'ketua.logistik@polman.com',
    staff_finance: 'staff.finance@polman.com',
    ketua_finance: 'ketua.finance@polman.com',
    customer_unverified: 'belum.verifikasi@polman.test',
};

export const authState = (role) => path.join(AUTH_DIR, `${role}.json`);
