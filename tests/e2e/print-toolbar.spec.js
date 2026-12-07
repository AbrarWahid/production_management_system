import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fx } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';
import { PAGES } from './support/pages.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const CASES = [
    ['staff_ppc', () => `/ppc/job-sheets/${fx('jobSheet.inProgress')}/print`, '/ppc/job-sheets', 'Surat Perintah Kerja'],
    ['ketua_ppc', () => `/ppc/job-sheets/${fx('jobSheet.inProgress')}/print`, '/ppc/job-sheets', 'Surat Perintah Kerja'],
    ['staff_dpb', () => `/dpb/quotations/${fx('quotation.pending')}/print`, '/dpb/quotations', 'Quotation'],
    ['customer', () => `/quotations/${fx('quotation.pending')}/print`, '/quotations', 'Quotation'],
    ['staff_logistik', () => `/delivery-orders/${fx('deliveryOrder.paidChain')}/print`, '/logistik/delivery-orders', 'Surat Jalan'],
    ['customer', () => `/delivery-orders/${fx('deliveryOrder.paidChain')}/print`, '/purchase-orders', 'Surat Jalan'],
    ['staff_finance', () => `/invoices/${fx('invoice.paid')}/print`, '/finance/invoices', 'Invoice'],
    ['customer', () => `/invoices/${fx('invoice.paid')}/print`, '/customer/invoices', 'Invoice'],
    ['staff_finance', () => `/receipts/${fx('receipt.paid')}/print`, '/finance/receipts', 'Kuitansi'],
    ['customer', () => `/receipts/${fx('receipt.paid')}/print`, '/customer/invoices', 'Kuitansi'],
];

for (const [role, path, fallback, label] of CASES) {
    test.describe(`${role} ${label}`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 1280, height: 900 } });

        test(`${role} · ${label}: Tutup kembali ke ${fallback} (bukan 404) bila tab tidak dapat ditutup`, async ({ page }) => {
            await page.goto('/dashboard', { waitUntil: 'networkidle' });
            await page.goto(path(), { waitUntil: 'networkidle' });
            const toolbar = page.getByRole('group', { name: `Kontrol cetak ${label}` });
            await expect(toolbar.getByRole('button', { name: 'Cetak PDF' })).toBeVisible();
            const results = await new AxeBuilder({ page }).include('[role="group"]').withTags(WCAG).analyze();
            expect(results.violations.map((v) => v.id)).toEqual([]);

            const close = toolbar.getByRole('button', { name: 'Tutup' });
            await close.focus();
            expect(await close.evaluate((el) => getComputedStyle(el).boxShadow !== 'none' || getComputedStyle(el).outlineStyle !== 'none')).toBe(true);
            const responses = [];
            page.on('response', (r) => r.request().isNavigationRequest() || r.request().headers()['x-inertia'] ? responses.push(r.status()) : null);
            await page.keyboard.press('Enter');
            await page.waitForURL((url) => url.pathname === fallback);
            expect(responses.filter((s) => s >= 400)).toEqual([]);
            await expect(page.locator('main h1')).toHaveCount(1);
        });
    });
}

test.describe('job sheet dibuka dari Kanban (tab baru)', () => {
    test.use({ storageState: storageFor('staff_ppc'), viewport: { width: 1280, height: 900 } });

    test('Tutup menutup tab cetak dan halaman Kanban tetap ada', async ({ page, context }) => {
        await openPage(page, PAGES.find((def) => def.id === 'ppc-kanban'));
        const [popup] = await Promise.all([
            context.waitForEvent('page'),
            page.getByRole('link', { name: /Cetak Job Sheet PO26\.0\.0009/ }).click(),
        ]);
        await popup.waitForLoadState('networkidle');
        await Promise.all([
            popup.waitForEvent('close'),
            popup.getByRole('button', { name: 'Tutup' }).click({ noWaitAfter: true }).catch(() => {}),
        ]);
        await expect(page).toHaveURL(/\/ppc\/job-sheets$/);
    });
});

test.describe('peran tetap dihormati', () => {
    test.use({ storageState: storageFor('staff_dpb') });

    test('DPB tidak dapat membuka cetak Job Sheet (403)', async ({ page }) => {
        expect((await page.request.get(`/ppc/job-sheets/${fx('jobSheet.inProgress')}/print`)).status()).toBe(403);
    });
});
