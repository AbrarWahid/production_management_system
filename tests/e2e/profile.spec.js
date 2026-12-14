import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E_ENV, ROOT } from './support/env.mjs';
import { storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const user = (email, password) => JSON.parse(execFileSync('php', ['tests/e2e/support/record-state.php', 'user', email, ...(password ? [password] : [])], { cwd: ROOT, env: { ...process.env, ...E2E_ENV }, encoding: 'utf8' }));

function trackWrites(p) {
    const writes = [];
    p.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push(`${req.method()} ${new URL(req.url()).pathname}`));
    return writes;
}

for (const [role, email] of [['customer', 'customer@polman.com'], ['staff_finance', 'staff.finance@polman.com']]) {
    test.describe(`profile ${role}`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 1440, height: 900 } });

        test('axe WCAG 2.2 AA, satu h1, tiga section bernomor berlabel', async ({ page }) => {
            await page.goto('/profile', { waitUntil: 'networkidle' });
            const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
            await expect(page.locator('main h1')).toHaveText('Profil Saya');
            for (const name of ['Informasi Profil', 'Ubah Password', 'Hapus Akun']) await expect(page.getByRole('region', { name })).toBeVisible();
        });

        test('password lama salah: error terhubung, fokus ke field, password tidak berubah', async ({ page }) => {
            await page.goto('/profile', { waitUntil: 'networkidle' });
            const existing = await page.evaluate(() => document.querySelector('#email')?.value);
            await page.getByLabel('Password Saat Ini').fill('salah-sekali');
            await page.getByLabel('Password Baru', { exact: true }).fill('PasswordBaru-123');
            await page.getByLabel('Konfirmasi Password Baru').fill('PasswordBaru-123');
            await page.getByRole('button', { name: 'Simpan Password' }).click();
            await expect(page.locator('#current_password-error')).toBeVisible();
            await expect(page.getByLabel('Password Saat Ini')).toHaveAttribute('aria-invalid', 'true');
            await expect(page.getByLabel('Password Saat Ini')).toBeFocused();
            await expect(page.getByRole('status').filter({ hasText: /^Tersimpan\.$/ })).toHaveCount(0);
            expect(existing).toBe(email);
            expect(user(email, 'password').password_is).toBe(true);
        });

        test('hapus akun: dialog bisa dibatalkan (Escape) tanpa request, fokus kembali; password salah ditolak', async ({ page }) => {
            await page.goto('/profile', { waitUntil: 'networkidle' });
            const writes = trackWrites(page);
            const trigger = page.getByRole('button', { name: 'Hapus Akun' });
            await trigger.focus();
            await page.keyboard.press('Enter');
            const dialog = page.getByRole('alertdialog', { name: 'Yakin ingin menghapus akun Anda?' });
            await expect(dialog.getByLabel('Password')).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();
            await expect(trigger).toBeFocused();
            expect(writes).toEqual([]);

            await trigger.click();
            await dialog.getByLabel('Password').fill('bukan-password');
            await dialog.getByRole('button', { name: 'Hapus Akun' }).click();
            await expect(dialog.locator('#delete_password-error')).toBeVisible();
            await expect(dialog.getByLabel('Password')).toBeFocused();
            expect(user(email).email).toBe(email);
        });
    });
}

for (const width of WIDTHS) {
    test.describe(`profile @ ${width}`, () => {
        test.use({ storageState: storageFor('customer'), viewport: { width, height: 900 } });

        test(`profile @ ${width}px: tanpa overflow, tombol tidak terpotong`, async ({ page }) => {
            await page.goto('/profile', { waitUntil: 'networkidle' });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
            const cut = await page.evaluate(() => [...document.querySelectorAll('main button')].filter((el) => {
                const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.height < 40);
            }).map((el) => el.textContent.trim()));
            expect(cut).toEqual([]);
        });
    });
}
