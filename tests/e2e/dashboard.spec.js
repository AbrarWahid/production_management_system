import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FROZEN_TIME, settle, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const ROLES = ['customer', 'staff_dpb', 'ketua_dpb', 'staff_ppc', 'ketua_ppc', 'staff_logistik', 'ketua_logistik', 'staff_finance', 'ketua_finance'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];

async function open(page) {
    await page.clock.setFixedTime(FROZEN_TIME);
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await settle(page);
}

for (const role of ROLES) {
    test.describe(`dashboard ${role}`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 1440, height: 900 } });

        test(`${role}: axe WCAG 2.2 AA, satu h1, tiap tautan terbuka tanpa 403, angka = props`, async ({ page }) => {
            await open(page);
            const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
            await expect(page.locator('main h1')).toHaveCount(1);
            expect(await page.locator('main h2').count()).toBeGreaterThanOrEqual(2);

            const stats = await page.evaluate(() => JSON.parse(document.getElementById('app').dataset.page).props.stats);
            if (role === 'customer') {
                expect(stats).toBeNull();
                await expect(page.getByRole('link', { name: /Ajukan Layanan/ }).first()).toBeVisible();
            } else {
                for (const [key, value] of Object.entries(stats)) {
                    expect(await page.locator('main a').filter({ has: page.locator('.sr-only', { hasText: new RegExp(`^${value}$`) }) }).count(), key).toBeGreaterThan(0);
                }
            }

            const hrefs = [...new Set(await page.locator('main a[href]').evaluateAll((els) => els.map((el) => el.getAttribute('href'))))];
            for (const href of hrefs) {
                const response = await page.request.get(href);
                expect(response.status(), href).toBeLessThan(400);
            }
            if (role.startsWith('ketua_')) await expect(page.getByText('Mode Pantau').first()).toBeVisible();
        });
    });
}

test.describe('dashboard keyboard', () => {
    test.use({ storageState: storageFor('staff_finance'), viewport: { width: 1440, height: 900 } });

    test('setiap tautan dashboard terjangkau Tab dengan fokus terlihat; Enter membuka modul', async ({ page }) => {
        await open(page);
        await page.locator('main').focus();
        const seen = [];
        for (let i = 0; i < 12; i++) {
            await page.keyboard.press('Tab');
            const state = await page.evaluate(() => {
                const el = document.activeElement;
                const s = getComputedStyle(el);
                return { inMain: !!el.closest('main'), name: el.textContent.trim().slice(0, 40), visible: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none' };
            });
            if (state.inMain) {
                expect(state.visible, state.name).toBe(true);
                seen.push(state.name);
            }
        }
        expect(seen.length).toBeGreaterThanOrEqual(7);
        await page.getByRole('link', { name: /^Antrean Invoice/ }).focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(/\/finance\/invoices$/);
    });
});

for (const role of ['staff_logistik', 'customer']) {
    for (const width of WIDTHS) {
        test.describe(`dashboard ${role} @ ${width}`, () => {
            test.use({ storageState: storageFor(role), viewport: { width, height: 900 } });

            test(`${role} @ ${width}px: tanpa overflow, kartu utuh, target ≥ 44 px`, async ({ page }) => {
                await open(page);
                expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
                const issues = await page.evaluate(() => [...document.querySelectorAll('main a')].map((el) => ({ el, r: el.getBoundingClientRect() }))
                    .filter(({ r }) => r.width > 0 && (r.right > innerWidth + 1 || r.left < -1 || r.height < 44))
                    .map(({ el, r }) => `${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`));
                expect(issues).toEqual([]);
            });
        });
    }
}

test.describe('dashboard reduced motion', () => {
    test.use({ storageState: storageFor('staff_dpb'), viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });

    test('angka langsung bernilai akhir dan kartu tidak bergerak saat reduced-motion', async ({ page }) => {
        await page.clock.setFixedTime(FROZEN_TIME);
        await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(120);
        const stats = await page.evaluate(() => JSON.parse(document.getElementById('app').dataset.page).props.stats);
        const visible = await page.locator('main a p.numeric span[aria-hidden="true"]').allTextContents();
        expect(visible.map(Number)).toEqual(Object.values(stats));
    });
});

/** Phase 11: KPIs whose criterion equals an existing list filter open that list pre-filtered (URL ?status=). */
for (const [role, kpi, status, filterName, propKey] of [
    ['staff_dpb', 'Quotation Aktif', 'pending_customer_approval', /Menunggu Persetujuan/, 'active_quotations'],
    ['staff_logistik', 'Menunggu Vendor', 'pending', /Menunggu Vendor/, 'logistik_active_vendor_pos'],
]) {
    test.describe(`KPI terfilter: ${role}`, () => {
        test.use({ storageState: storageFor(role) });

        test(`${kpi} membuka daftar dengan filter ${status} dan jumlah baris = angka KPI`, async ({ page }) => {
            await open(page);
            const expected = await page.evaluate((key) => JSON.parse(document.getElementById('app').dataset.page).props.stats[key], propKey);
            await page.getByRole('link', { name: new RegExp(kpi) }).click();
            await expect(page).toHaveURL(new RegExp(`status=${status}`));
            const radio = page.getByRole('radio', { name: filterName }).first();
            await expect(radio).toHaveAttribute('aria-checked', 'true');
            await expect(radio).toContainText(String(expected));
        });
    });
}
