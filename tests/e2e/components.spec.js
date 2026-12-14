import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

/** CP13B.1: interaction contract of the native PMS components in resources/js/Components/system. */
const page$ = (id) => PAGES.find((def) => def.id === id);

test.describe('komponen PMS: galeri', () => {
    test.use({ storageState: storageFor('staff_dpb') });

    test('Button: native, type default "button", loading = disabled + aria-busy', async ({ page }) => {
        await openPage(page, page$('design-system'));
        const types = await page.locator('main button').evaluateAll((els) => els.map((el) => el.getAttribute('type')));
        expect(types.length).toBeGreaterThan(10);
        expect(types.filter((t) => t !== 'button' && t !== 'submit')).toEqual([]);
        const busy = page.getByRole('button', { name: 'Memproses...' });
        await expect(busy).toBeDisabled();
        await expect(busy).toHaveAttribute('aria-busy', 'true');
    });

    test('Select: keyboard membuka, memilih, Escape mengembalikan fokus', async ({ page }) => {
        await openPage(page, page$('design-system'));
        const trigger = page.getByRole('combobox', { name: 'Metode Pembayaran' });
        await trigger.focus();
        await page.keyboard.press('Enter');
        const listbox = page.getByRole('listbox');
        await expect(listbox).toBeVisible();
        await expect(listbox.getByRole('option')).toHaveCount(2);
        // Opening moves the highlight asynchronously; act on keys only once it has landed (as a user would see it).
        await expect(listbox.getByRole('option', { name: 'Transfer Bank' })).toHaveAttribute('data-highlighted', '');
        // Keys go to the focused option: wait until base-ui has moved focus into the list, not just the highlight.
        await expect(listbox.getByRole('option', { name: 'Transfer Bank' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(listbox.getByRole('option', { name: 'COD' })).toHaveAttribute('data-highlighted', '');
        await page.keyboard.press('Enter');
        await expect(listbox).toBeHidden();
        await expect(trigger).toContainText('COD');
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(listbox).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(listbox).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('Popover: Enter membuka dengan judul, Escape menutup dan mengembalikan fokus', async ({ page }) => {
        await openPage(page, page$('design-system'));
        const trigger = page.getByRole('button', { name: 'Buka popover' });
        await trigger.focus();
        await page.keyboard.press('Enter');
        const popup = page.getByRole('dialog', { name: 'Ref Dokumen' });
        await expect(popup).toBeVisible();
        await expect(popup).toContainText('Popover untuk info singkat');
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(popup).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('Dialog: reduced motion mematikan durasi animasi', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openPage(page, page$('design-system'));
        await page.getByRole('button', { name: 'Buka konfirmasi' }).click();
        const dialog = page.getByRole('alertdialog');
        await expect(dialog).toBeVisible();
        const duration = await dialog.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
        expect(duration).toBeLessThanOrEqual(0.001);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    });
});

test.describe('komponen PMS: DatePicker', () => {
    test.use({ storageState: storageFor('staff_finance') });

    test('dibuka dengan keyboard, label terhubung, memilih tanggal mengisi nilai', async ({ page }) => {
        await openPage(page, page$('finance-invoices-create'));
        const trigger = page.getByRole('button', { name: /Tanggal Invoice/ });
        await expect(trigger).toHaveAttribute('aria-describedby', /date-hint/);
        await trigger.focus();
        await page.keyboard.press('Enter');
        const grid = page.getByRole('grid');
        await expect(grid).toBeVisible();
        await grid.getByRole('button', { name: /15/ }).first().click();
        await expect(page.locator('#date-value')).toContainText('15');
        await page.keyboard.press('Escape');
        await expect(grid).toBeHidden();
        await expect(trigger).toBeFocused();
    });
});

test.describe('komponen PMS: Checkbox & RadioGroup', () => {
    test('Checkbox login: Space mengubah status, label terhubung', async ({ browser }) => {
        const context = await browser.newContext({ storageState: storageFor(null) });
        const page = await context.newPage();
        await page.goto('/login');
        const box = page.getByRole('checkbox', { name: 'Ingat saya' });
        await expect(box).toHaveAttribute('aria-checked', 'false');
        await box.focus();
        await page.keyboard.press('Space');
        await expect(box).toHaveAttribute('aria-checked', 'true');
        await page.getByText('Ingat saya').click();
        await expect(box).toHaveAttribute('aria-checked', 'false');
        await context.close();
    });

    test('RadioGroup evaluasi DPB: panah memindahkan pilihan', async ({ browser }) => {
        const context = await browser.newContext({ storageState: storageFor('staff_dpb') });
        const page = await context.newPage();
        await openPage(page, page$('dpb-inquiries-show'));
        const group = page.getByRole('radiogroup').first();
        const radios = group.getByRole('radio');
        await radios.first().click();
        await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
        await page.keyboard.press('ArrowDown');
        await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
        await expect(radios.nth(1)).toBeFocused();
        await expect(radios.first()).toHaveAttribute('aria-checked', 'false');
        await context.close();
    });
});

/** CP13B.2: standard form controls are 44 px; Select shows labels; DatePicker is Indonesian; payload contract unchanged. */
const STANDARD_CONTROLS = 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]), main [role=combobox], main button[aria-labelledby$="-value"]';

test.describe('kontrol form standar 44 px', () => {
    for (const [id, role] of [['customer-inquiries-edit', 'customer'], ['finance-invoices-create', 'staff_finance'], ['logistik-do-create', 'staff_logistik'], ['dpb-job-sheets-create', 'staff_dpb']]) {
        test(`${id}: input, select dan date picker setinggi 44 px`, async ({ browser }) => {
            const context = await browser.newContext({ storageState: storageFor(role) });
            const page = await context.newPage();
            await openPage(page, page$(id));
            const heights = await page.locator(STANDARD_CONTROLS).evaluateAll((els) => els.filter((el) => el.offsetParent).map((el) => Math.round(el.getBoundingClientRect().height)));
            expect(heights.length).toBeGreaterThan(0);
            expect([...new Set(heights)]).toEqual([44]);
            await context.close();
        });
    }
});

test.describe('Select label & DatePicker Indonesia (Edit Inquiry customer)', () => {
    test.use({ storageState: storageFor('customer') });

    test('label tampil, nilai internal & payload tetap kontrak lama', async ({ page }) => {
        await openPage(page, page$('customer-inquiries-edit'));
        const payment = page.getByRole('combobox', { name: /Metode Pembayaran/ });
        await expect(payment).toHaveText('Transfer Bank');
        await payment.focus();
        await page.keyboard.press('Enter');
        const listbox = page.getByRole('listbox');
        await expect(listbox.getByRole('option', { name: 'Transfer Bank' })).toHaveAttribute('data-highlighted', '');
        // Keys go to the focused option: wait until base-ui has moved focus into the list, not just the highlight.
        await expect(listbox.getByRole('option', { name: 'Transfer Bank' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(listbox.getByRole('option', { name: 'Cash on Delivery (COD)' })).toHaveAttribute('data-highlighted', '');
        await page.keyboard.press('Enter');
        await expect(payment).toHaveText('Cash on Delivery (COD)');
        await expect(payment).toBeFocused();

        const date = page.getByRole('button', { name: /Target Delivery/ });
        await expect(date).toHaveText('15 Januari 2027');
        await date.click();
        const grid = page.getByRole('grid');
        await expect(grid).toContainText(/Sen|Sel|Rab/);
        // Phase 11: the calendar opens on the selected date's month (January 2027), not on today's.
        await expect(page.getByText('Januari 2027', { exact: true })).toBeVisible();
        await grid.getByRole('gridcell').filter({ hasText: /^20$/ }).first().click();
        await expect(date).toHaveText('20 Januari 2027');
        await page.keyboard.press('Escape');

        await page.evaluate(() => {
            const send = XMLHttpRequest.prototype.send;
            XMLHttpRequest.prototype.send = function (body) {
                if (body instanceof FormData) window.__payload = [...body.entries()].map(([k, v]) => [k, v instanceof File ? `file:${v.name}` : String(v)]);
                return send.call(this, body);
            };
        });
        let posted = false;
        await page.route('**/inquiries/*', (route) => {
            if (route.request().method() !== 'POST') return route.continue();
            posted = true;
            return route.abort();
        });
        // The fixture leaves two required contact fields empty; fill them so native validation lets the form submit.
        await page.getByPlaceholder('Contoh: PT Bangun Persada').fill('PT Uji');
        await page.getByPlaceholder(/Contoh: 08123456789/).fill('0812');
        await page.getByRole('button', { name: /Simpan Perubahan RFQ/ }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Simpan Perubahan' }).click();
        await expect.poll(() => posted).toBe(true);
        const payload = Object.fromEntries(await page.evaluate(() => window.__payload));
        expect(payload['details[terms_of_payment]']).toBe('COD');
        expect(payload['details[target_delivery]']).toBe('2027-01-20');
    });
});

test.describe('DatePicker: tanggal tidak bergeser di zona waktu barat UTC', () => {
    test.use({ storageState: storageFor('customer'), timezoneId: 'America/New_York' });

    test('nilai 2027-01-15 tetap tampil 15 Januari 2027 dan tersorot 15 di kalender', async ({ page }) => {
        await openPage(page, page$('customer-inquiries-edit'));
        const date = page.getByRole('button', { name: /Target Delivery/ });
        await expect(date).toHaveText('15 Januari 2027');
        await date.click();
        await expect(page.getByRole('grid').locator('[aria-selected="true"]')).toHaveText('15');
    });
});
