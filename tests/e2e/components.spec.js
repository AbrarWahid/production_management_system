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
        await page.keyboard.press('ArrowDown');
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
