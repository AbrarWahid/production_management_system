import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ROLE_ACCOUNTS } from './support/env.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const AUTH_PAGES = ['/login', '/register', '/forgot-password'];

async function openRfq(page, service = 'Produksi Rekayasa') {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: new RegExp(`Ajukan ${service}`) }).click();
    const dialog = page.getByRole('dialog', { name: 'Detail Kebutuhan' });
    await expect(dialog).toBeVisible();
    // CP13B.1: "visible" fires while the 500 ms entrance is still running (measured opacity 0.06 on the select value);
    // axe colour-contrast must see the settled dialog, not a frame of the fade.
    await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)));
    return dialog;
}

test.describe('RFQ dialog', () => {
    test('stepper lengkap: payload multipart, file terlampir, validasi server tampil tanpa menulis data', async ({ page }) => {
        const dialog = await openRfq(page);
        await dialog.getByPlaceholder('Masukkan Nama Barang').fill('Bushing Uji');
        await dialog.getByPlaceholder('Masukkan Jumlah Unit').fill('4');
        await dialog.getByPlaceholder('Masukkan Estimasi Berat').fill('2');
        await dialog.getByRole('button', { name: /Pilih Tanggal/ }).click();
        await page.getByRole('gridcell').filter({ hasText: /^28$/ }).first().click();
        await expect(dialog.locator('#rfq-target-value')).toHaveText(/^28 (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}$/);
        await dialog.getByRole('combobox').click();
        await page.getByRole('option', { name: 'Transfer Bank' }).click();
        await expect(dialog.getByRole('combobox')).toHaveText('Transfer Bank');
        await dialog.locator('input[type="file"]').setInputFiles({ name: 'gambar-kerja.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
        await dialog.getByRole('button', { name: 'Lanjutkan ke Data Diri' }).click();

        const account = page.getByRole('dialog', { name: 'Buat Akun' });
        await expect(account).toBeVisible();
        await expect(account.getByLabel(/Nama Lengkap/)).toBeFocused();
        await account.getByLabel(/Nama Lengkap/).fill('Staf Internal');
        await account.getByLabel(/Alamat Email/).fill(ROLE_ACCOUNTS.staff_dpb);
        await account.getByLabel(/No. Telp/).fill('08123456789');
        await account.getByLabel(/^Password/).fill('password-e2e-123');
        await account.getByLabel(/Konfirmasi Password/).fill('password-e2e-123');

        await page.evaluate(() => {
            const send = XMLHttpRequest.prototype.send;
            XMLHttpRequest.prototype.send = function (body) {
                if (body instanceof FormData) {
                    window.__rfqPayload = [...body.entries()].map(([key, value]) => [key, value instanceof File ? `file:${value.name}` : String(value)]);
                }
                return send.call(this, body);
            };
        });
        const requestPromise = page.waitForRequest((req) => req.url().endsWith('/public-inquiry') && req.method() === 'POST');
        await account.getByRole('button', { name: 'Buat Akun & Kirim Pengajuan' }).click();
        await requestPromise;
        const payload = Object.fromEntries(await page.evaluate(() => window.__rfqPayload));
        expect(payload).toMatchObject({
            request_type: 'Produksi Rekayasa',
            'details[nama_barang]': 'Bushing Uji',
            'details[jumlah]': '4',
            'details[terms_of_payment]': 'Transfer',
            'details[target_delivery]': expect.stringMatching(/^\d{4}-\d{2}-28$/),
            email: ROLE_ACCOUNTS.staff_dpb,
            attachment: 'file:gambar-kerja.pdf',
        });
        expect(Object.keys(payload)).toEqual(expect.arrayContaining(['name', 'phone', 'password', 'password_confirmation', 'details[target_delivery]', 'details[descriptions][0][judul]']));

        await expect(account.getByText('Email ini digunakan oleh staf internal.')).toBeVisible();
        await expect(page).toHaveURL(/\/$/);
    });

    test('dialog: fokus terkunci, Escape menutup, fokus kembali, scroll terkunci, lolos axe', async ({ page }) => {
        const dialog = await openRfq(page, 'Konsultasi');
        expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
        const results = await new AxeBuilder({ page }).withTags(WCAG).include('[role="dialog"]').analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), { timeout: 2000 }).toBe(true);
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('button', { name: /Ajukan Konsultasi/ })).toBeFocused();
    });

    test('mobile 390: dialog tidak terpotong dan tombol aksi terlihat', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 700 });
        const dialog = await openRfq(page);
        const box = await dialog.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(700);
        await expect(dialog.getByRole('button', { name: 'Lanjutkan ke Data Diri' })).toBeInViewport();
    });
});

test.describe('landing', () => {
    for (const width of WIDTHS) {
        test(`@ ${width}px: tanpa overflow, headline & CTA hero terlihat penuh`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/', { waitUntil: 'networkidle' });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
            const h1 = await page.locator('#hero-title').boundingBox();
            expect(h1.x).toBeGreaterThanOrEqual(0);
            expect(h1.x + h1.width).toBeLessThanOrEqual(width);
            await expect(page.getByRole('link', { name: 'Ajukan Layanan' }).first()).toBeInViewport();
        });
    }

    test('intro hero hanya sekali per sesi dan tidak diputar ulang saat kembali (back)', async ({ page }) => {
        await page.goto('/', { waitUntil: 'networkidle' });
        await page.getByRole('link', { name: 'Masuk' }).first().click();
        await page.waitForURL(/\/login$/);
        await page.goBack();
        const transform = await page.evaluate(() => getComputedStyle(document.querySelector('#hero-title span span')).transform);
        expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(transform);
    });

    test('halaman lolos axe WCAG 2.2 AA', async ({ page }) => {
        await page.goto('/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => { window.scrollTo(0, document.body.scrollHeight); await new Promise((r) => setTimeout(r, 1200)); window.scrollTo(0, 0); });
        await page.waitForTimeout(600);
        const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
});

test.describe('autentikasi', () => {
    for (const path of AUTH_PAGES) {
        test(`${path}: lolos axe, label terlihat, tanpa overflow @ 390`, async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.goto(path, { waitUntil: 'networkidle' });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
            const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
            for (const input of await page.locator('input:not([type=hidden]):not([type=checkbox])').all()) {
                const id = await input.getAttribute('id');
                await expect(page.locator(`label[for="${id}"]`)).toBeVisible();
            }
        });
    }

    test('login gagal: error terhubung ke field (aria-describedby) dan diumumkan', async ({ page }) => {
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.getByLabel('Alamat Email').fill(ROLE_ACCOUNTS.staff_dpb);
        await page.getByLabel('Kata Sandi').fill('salah-sekali');
        await page.getByRole('button', { name: 'Masuk ke Akun' }).click();
        const error = page.locator('#email-error');
        await expect(error).toBeVisible();
        await expect(error).toHaveAttribute('role', 'alert');
        await expect(page.getByLabel('Alamat Email')).toHaveAttribute('aria-describedby', 'email-error');
        await expect(page.getByLabel('Alamat Email')).toHaveAttribute('aria-invalid', 'true');
        await expect(page.getByLabel('Kata Sandi')).toHaveValue('');
    });

    test('login berhasil lalu keluar (alur sesi tetap sama)', async ({ page }) => {
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.getByLabel('Alamat Email').fill(ROLE_ACCOUNTS.staff_dpb);
        await page.getByLabel('Kata Sandi').fill('password');
        await page.keyboard.press('Enter');
        await page.waitForURL(/\/dashboard$/);
        await page.getByRole('button', { name: 'Keluar' }).click();
        await page.waitForURL((url) => !url.pathname.startsWith('/dashboard'));
    });
});
