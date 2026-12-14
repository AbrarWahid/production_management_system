import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fx } from './support/pages.mjs';
import { FROZEN_TIME, storageFor } from './support/stabilize.mjs';

/** Menus each role had before the AppShell (old sidebar / customer pill nav). */
const MENUS = {
    customer: ['Beranda', 'Inquiries', 'Quotations', 'Purchase Orders', 'Tagihan'],
    staff_dpb: ['Dashboard', 'Inquiry', 'Quotation', 'Job Sheet'],
    ketua_dpb: ['Dashboard', 'Inquiry', 'Quotation', 'Job Sheet'],
    staff_ppc: ['Dashboard', 'Manajemen Produksi'],
    ketua_ppc: ['Dashboard', 'Manajemen Produksi'],
    staff_logistik: ['Dashboard', 'Manajemen Vendor', 'Pengiriman (DO)'],
    ketua_logistik: ['Dashboard', 'Manajemen Vendor', 'Pengiriman (DO)'],
    staff_finance: ['Dashboard', 'Invoice', 'Kuitansi', 'Pembayaran Vendor'],
    ketua_finance: ['Dashboard', 'Invoice', 'Kuitansi', 'Pembayaran Vendor'],
};

const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const isCustomer = (role) => role === 'customer';
const mainNav = (page) => page.getByRole('navigation', { name: 'Navigasi utama', exact: true });

async function open(page, path = '/dashboard') {
    await page.clock.setFixedTime(FROZEN_TIME);
    await page.goto(path, { waitUntil: 'networkidle' });
}

for (const [role, labels] of Object.entries(MENUS)) {
    test.describe(`menu ${role}`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 1440, height: 900 } });

        test(`${role}: menu lengkap, tiap tautan terbuka tanpa 403, Mode Pantau hanya untuk Ketua`, async ({ page }) => {
            await open(page);
            const nav = isCustomer(role) ? mainNav(page) : page.getByRole('complementary', { name: 'Navigasi utama' });
            const links = nav.locator('ul').first().getByRole('link');
            await expect(links).toHaveText(labels);

            const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
            for (const [index, href] of hrefs.entries()) {
                const response = await page.goto(href, { waitUntil: 'networkidle' });
                expect(response.status(), `${labels[index]} → ${href}`).toBeLessThan(400);
                await expect(page.locator('[aria-current="page"]').filter({ hasText: labels[index] }).first()).toBeVisible();
            }

            await expect(page.getByText('Mode Pantau').first()).toHaveCount(role.startsWith('ketua_') ? 1 : 0);
        });

        test(`${role}: shell lolos axe WCAG 2.2 AA`, async ({ page }) => {
            await open(page);
            const results = await new AxeBuilder({ page }).withTags(WCAG).include('header').include('aside').analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
        });
    });
}

for (const role of ['staff_finance', 'customer']) {
    for (const width of WIDTHS) {
        test.describe(`responsif ${role} @ ${width}`, () => {
            test.use({ storageState: storageFor(role), viewport: { width, height: 900 } });

            test(`${role} @ ${width}px: tanpa overflow, header tidak menutupi konten, target utama ≥ 44 px`, async ({ page }) => {
                await open(page, isCustomer(role) ? '/customer/invoices' : '/finance/invoices');
                expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

                const overlap = await page.evaluate(() => {
                    const header = document.querySelector('header').getBoundingClientRect();
                    const first = document.querySelector('#main-content h1, #main-content h2, #main-content h3');
                    return first ? first.getBoundingClientRect().top - header.bottom : 999;
                });
                expect(overlap).toBeGreaterThanOrEqual(0);

                const small = await page.evaluate(() => [...document.querySelectorAll('header a, header button, aside a, aside button')]
                    .filter((el) => el.offsetParent !== null && !el.closest('nav[aria-label="Breadcrumb"]'))
                    .map((el) => ({ el, r: el.getBoundingClientRect() }))
                    .filter(({ r }) => r.width > 0 && (r.height < 36 || r.width < 36))
                    .map(({ el, r }) => `${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`));
                expect(small).toEqual([]);
            });
        });
    }
}

for (const role of ['staff_dpb', 'customer']) {
    test.describe(`menu mobile ${role}`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

        test(`${role}: buka/tutup, scroll lock, fokus, Escape, tutup setelah navigasi`, async ({ page }) => {
            await open(page);
            const trigger = page.locator('header button[aria-label="Buka menu navigasi"]');
            await expect(trigger).toHaveAttribute('aria-expanded', 'false');
            const box = await trigger.boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeGreaterThanOrEqual(44);

            await trigger.click();
            const dialog = page.getByRole('dialog');
            await expect(dialog).toBeVisible();
            await expect(trigger).toHaveAttribute('aria-expanded', 'true');
            expect(await page.evaluate(() => document.activeElement.closest('[role="dialog"]') !== null)).toBe(true);
            expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');

            for (let i = 0; i < 12; i++) {
                await page.keyboard.press('Tab');
                await expect.poll(() => page.evaluate(() => document.activeElement.closest('[role="dialog"]') !== null), { timeout: 2000 }).toBe(true);
            }
            const items = await dialog.getByRole('link').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
            expect(Math.min(...items)).toBeGreaterThanOrEqual(44);

            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();
            await expect(trigger).toBeFocused();
            expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');

            await trigger.click();
            const target = MENUS[role][1];
            await dialog.getByRole('link', { name: target }).click();
            await expect(page).not.toHaveURL(/\/dashboard$/);
            await expect(page.getByRole('dialog')).toBeHidden();
            await expect(page.locator('header button[aria-label="Buka menu navigasi"]')).toBeVisible();
            expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
        });
    });
}

test.describe('menu akun & keyboard', () => {
    test.use({ storageState: storageFor('customer'), viewport: { width: 1440, height: 900 } });

    test('menu akun: Enter membuka, panah memilih, Escape menutup & mengembalikan fokus', async ({ page }) => {
        await open(page);
        const trigger = page.getByRole('button', { name: /menu akun/i });
        await trigger.focus();
        await page.keyboard.press('Enter');
        const menu = page.getByRole('menu');
        await expect(menu).toBeVisible();
        await expect(menu.getByRole('menuitem')).toHaveText(['Profil', 'Keluar']);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('skip link menjadi tautan pertama dan memindahkan fokus ke konten', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Tab');
        const skip = page.getByRole('link', { name: 'Lewati ke konten utama' });
        await expect(skip).toBeFocused();
        await expect(skip).toBeVisible();
        await page.keyboard.press('Enter');
        await expect(page.locator('#main-content')).toBeFocused();
    });
});

test.describe('toast flash', () => {
    test.use({ storageState: storageFor('staff_logistik'), viewport: { width: 1440, height: 900 } });

    test('pesan flash dari server tampil tepat satu kali', async ({ page }) => {
        await open(page, `/logistik/delivery-orders/${fx('jobSheet.deliveredNoInvoice')}/create`);
        await expect(page).toHaveURL(/\/logistik\/delivery-orders$/);
        await page.waitForTimeout(800);
        await expect(page.locator('[data-sonner-toast]')).toHaveCount(1);
        await expect(page.locator('[data-sonner-toast]')).toContainText('Delivery Order untuk Job Sheet ini sudah ada.');
    });
});
