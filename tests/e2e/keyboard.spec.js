import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const gallery = PAGES.find((def) => def.id === 'design-system');
const pilot = PAGES.find((def) => def.id === 'finance-invoices-index');

const focusIsVisible = (page) => page.evaluate(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
    const ring = style.boxShadow && style.boxShadow !== 'none';
    return { tag: el.tagName, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40), visible: outline || ring };
});

test.describe('keyboard: galeri', () => {
    test.use({ storageState: storageFor('staff_dpb') });

    test('setiap tab stop di konten utama menampilkan indikator fokus', async ({ page }) => {
        await openPage(page, gallery);
        await page.locator('nav[aria-label="Daftar isi galeri"] a').first().focus();
        const missing = [];
        for (let i = 0; i < 45; i++) {
            const state = await focusIsVisible(page);
            const inMain = await page.evaluate(() => !!document.activeElement.closest('main'));
            if (inMain && !state.visible) missing.push(`${state.tag} "${state.text}"`);
            await page.keyboard.press('Tab');
        }
        expect(missing).toEqual([]);
    });

    test('SegmentedFilter: panah, Home, End mengubah pilihan dan memfilter tabel', async ({ page }) => {
        await openPage(page, gallery);
        const group = page.getByRole('radiogroup', { name: 'Filter status contoh' });
        await group.getByRole('radio', { name: /Semua/ }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(group.getByRole('radio', { name: /Belum Lunas/ })).toHaveAttribute('aria-checked', 'true');
        await expect(group.getByRole('radio', { name: /Belum Lunas/ })).toBeFocused();
        await expect(page.locator('#tabel tbody tr')).toHaveCount(2);
        await page.keyboard.press('End');
        await expect(group.getByRole('radio', { name: /^Lunas/ })).toHaveAttribute('aria-checked', 'true');
        await expect(page.locator('#tabel tbody tr')).toHaveCount(1);
        await page.keyboard.press('Home');
        await expect(group.getByRole('radio', { name: /Semua/ })).toHaveAttribute('aria-checked', 'true');
    });

    test('ConfirmDialog: Enter membuka, fokus terkunci di dialog, Escape menutup dan mengembalikan fokus', async ({ page }) => {
        await openPage(page, gallery);
        const trigger = page.getByRole('button', { name: 'Buka konfirmasi' });
        await trigger.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('alertdialog');
        await expect(dialog).toBeVisible();
        for (let i = 0; i < 4; i++) {
            await page.keyboard.press('Tab');
            await expect.poll(() => page.evaluate(() => document.activeElement.closest('[role="alertdialog"]') ? document.activeElement.textContent.trim() : `LUAR: ${document.activeElement.tagName}`), { timeout: 2000 })
                .toMatch(/^(Batal|Ya, Lanjutkan)$/);
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        await expect(page.getByRole('status').filter({ hasText: 'Aksi terakhir' })).toContainText('Belum ada aksi');
    });

    test('SearchField: tombol hapus dapat dioperasikan keyboard', async ({ page }) => {
        await openPage(page, gallery);
        const input = page.getByRole('searchbox', { name: 'Cari invoice' });
        await input.fill('Siti');
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: 'Hapus pencarian' })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(input).toHaveValue('');
        await expect(input).toBeFocused();
    });
});

test.describe('keyboard: halaman percontohan', () => {
    test.use({ storageState: storageFor('staff_finance') });

    test('filter & pencarian riwayat Invoice dapat dipakai tanpa mouse', async ({ page }) => {
        await openPage(page, pilot);
        const rows = page.locator('table tbody tr');
        await expect(rows).toHaveCount(4);
        await page.getByRole('radio', { name: /Semua/ }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(rows).toHaveCount(2);
        await page.keyboard.press('ArrowRight');
        await expect(rows).toHaveCount(2);
        await page.keyboard.press('Home');
        await page.keyboard.press('Tab');
        await expect(page.getByRole('searchbox', { name: 'Cari invoice' })).toBeFocused();
        await page.keyboard.type('Inv-26.11.0004');
        await expect(rows).toHaveCount(1);
        await expect(rows.first()).toContainText('Siti Nurhaliza');
    });

    test('aksi utama dan ikon cetak punya nama yang dapat dibaca', async ({ page }) => {
        await openPage(page, pilot);
        await expect(page.getByRole('link', { name: 'Buat Invoice' })).toBeVisible();
        await expect(page.getByRole('link', { name: /Lihat Surat Jalan DO26\.0001/ })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Cetak Invoice Inv-26.11.0004' })).toBeVisible();
    });
});
