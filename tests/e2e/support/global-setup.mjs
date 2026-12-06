import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { AUTH_DIR, BASE_URL, ROLE_ACCOUNTS, ROOT, authState } from './env.mjs';
import { prepareDatabase } from './prepare-database.mjs';

export default async function globalSetup() {
    if (!fs.existsSync(path.join(ROOT, 'public/build/manifest.json')) && !fs.existsSync(path.join(ROOT, 'public/hot'))) {
        throw new Error('[e2e] Aset frontend belum tersedia. Jalankan `npm run build` terlebih dahulu.');
    }

    prepareDatabase();
    fs.mkdirSync(AUTH_DIR, { recursive: true });

    const browser = await chromium.launch();
    try {
        await Promise.all(Object.entries(ROLE_ACCOUNTS).map(async ([role, email]) => {
            const context = await browser.newContext({ baseURL: BASE_URL });
            const page = await context.newPage();
            await page.goto('/login');
            await page.locator('#email').fill(email);
            await page.locator('#password').fill('password');
            await page.locator('form button[type="submit"]').click();
            await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 });
            await context.storageState({ path: authState(role) });
            await context.close();
        }));
    } finally {
        await browser.close();
    }
}
