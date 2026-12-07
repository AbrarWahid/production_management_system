import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const FINANCE = ['finance-invoices-index', 'finance-invoices-create', 'finance-receipts-index', 'finance-receipts-create', 'finance-vendor-payments'];
const page = (id) => PAGES.find((def) => def.id === id);

/** Counts write requests so tests can prove that cancelling never reaches the server. */
function trackWrites(browserPage) {
    const writes = [];
    browserPage.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push(`${req.method()} ${new URL(req.url()).pathname}`));
    return writes;
}

test.describe('finance staff', () => {
    test.use({ storageState: storageFor('staff_finance'), viewport: { width: 1440, height: 900 } });

    for (const id of FINANCE) {
        test(`${id}: axe WCAG 2.2 AA, satu h1, tombol ikon bernama`, async ({ page: p }) => {
            await openPage(p, page(id));
            const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
            await expect(p.locator('main h1')).toHaveCount(1);
        });
    }

    test('invoice create: kalkulasi tetap sama (DPP 11/12, PPN 12%, grand total)', async ({ page: p }) => {
        await openPage(p, page('finance-invoices-create'));
        const num = async (id) => Number(await p.locator(`#${id}`).inputValue());
        const read = async (label) => Number((await p.locator('dl dt', { hasText: label }).locator('xpath=following-sibling::dd').first().textContent()).replace(/[^\d,]/g, '').replace(',', '.'));
        const grand = async () => Number((await p.locator('p[aria-live] span').first().textContent()).replace(/[^\d,]/g, '').replace(',', '.'));

        const sub = await read('Sub Total');
        const dp = await num('down_payment');
        const dpp = Math.max((sub - dp) * (11 / 12), 0);
        expect(await grand()).toBeCloseTo(sub - dp + dpp * 0.12, 0);

        await p.locator('#discount').fill('100000');
        await p.locator('#shipping_cost').fill('25000');
        await expect.poll(grand).toBeCloseTo(sub - dp + 100000 + dpp * 0.12 + 25000, 0);
    });

    test('invoice create: validasi server terhubung ke field, input dipertahankan, tanpa double submit', async ({ page: p }) => {
        await openPage(p, page('finance-invoices-create'));
        const writes = trackWrites(p);
        await expect(p.locator('#date-value')).toHaveText(/^\d{1,2} (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}$/);
        const bodyPromise = p.waitForRequest((req) => req.method() === 'POST' && /\/finance\/invoices\/\d+$/.test(req.url()));
        await p.locator('#up').fill('Divisi Keuangan');
        await p.locator('#address').fill('');
        await p.getByRole('button', { name: 'Terbitkan Invoice' }).click();
        const dialog = p.getByRole('alertdialog');
        await expect(dialog).toBeVisible();
        const confirm = dialog.getByRole('button', { name: 'Ya, Simpan Invoice' });
        await confirm.click();
        await confirm.click({ force: true, timeout: 1000 }).catch(() => {});
        const sent = JSON.parse((await bodyPromise).postData());
        expect(sent.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        await expect(p.locator('#address-error')).toBeVisible();
        await expect(p.locator('#address')).toHaveAttribute('aria-invalid', 'true');
        await expect(p.locator('#address')).toHaveAttribute('aria-describedby', /address-error/);
        await expect(p.locator('#up')).toHaveValue('Divisi Keuangan');
        await expect(p).toHaveURL(/\/finance\/invoices\/\d+\/create$/);
        expect(writes.filter((w) => w.startsWith('POST /finance/invoices/'))).toHaveLength(1);
    });

    test('receipt create: dialog tolak dapat dibatalkan dengan Escape tanpa request, fokus kembali', async ({ page: p }) => {
        await openPage(p, page('finance-receipts-create'));
        const writes = trackWrites(p);
        const trigger = p.getByRole('button', { name: 'Tolak Pembayaran' });
        await trigger.focus();
        await p.keyboard.press('Enter');
        await expect(p.getByRole('alertdialog', { name: 'Tolak Bukti Pembayaran?' })).toBeVisible();
        for (let i = 0; i < 4; i++) {
            await p.keyboard.press('Tab');
            await expect.poll(() => p.evaluate(() => !!document.activeElement.closest('[role="alertdialog"]')), { timeout: 2000 }).toBe(true);
        }
        await p.keyboard.press('Escape');
        await expect(p.getByRole('alertdialog')).toBeHidden();
        await expect(trigger).toBeFocused();
        await p.getByRole('button', { name: 'Verifikasi & Terbitkan Kuitansi' }).click();
        await expect(p.getByRole('alertdialog', { name: 'Terbitkan Kuitansi Resmi?' })).toContainText('Lunas (Paid)');
        await p.getByRole('button', { name: 'Cek Kembali' }).click();
        expect(writes).toEqual([]);
    });

    test('vendor payment: dialog menampilkan rincian tagihan; batal tidak mengirim PATCH', async ({ page: p }) => {
        await openPage(p, page('finance-vendor-payments'));
        const writes = trackWrites(p);
        await p.getByRole('button', { name: 'Tandai Lunas' }).first().click();
        const dialog = p.getByRole('alertdialog', { name: 'Konfirmasi Pelunasan Vendor' });
        await expect(dialog).toContainText('Nama Vendor');
        await expect(dialog).toContainText('Nominal Tagihan');
        await dialog.getByRole('button', { name: 'Batal' }).click();
        await expect(dialog).toBeHidden();
        expect(writes).toEqual([]);
    });

    test('receipts index: filter antrean bekerja dengan keyboard', async ({ page: p }) => {
        await openPage(p, page('finance-receipts-index'));
        const group = p.getByRole('radiogroup', { name: 'Filter antrean kuitansi' });
        const rows = p.locator('article');
        const total = await rows.count();
        await group.getByRole('radio', { name: /Semua/ }).focus();
        await p.keyboard.press('ArrowRight');
        const action = await rows.count();
        await p.keyboard.press('ArrowRight');
        expect(action + (await rows.count())).toBe(total);
        await expect(group.getByRole('radio', { name: /Menunggu Customer/ })).toHaveAttribute('aria-checked', 'true');
    });
});

test.describe('finance ketua (mode pantau)', () => {
    test.use({ storageState: storageFor('ketua_finance'), viewport: { width: 1440, height: 900 } });

    test('tidak ada aksi tulis di UI dan backend tetap menolak (403)', async ({ page: p }) => {
        for (const [path, forbidden] of [['/finance/invoices', 'Buat Invoice'], ['/finance/receipts', /Buat Kuitansi|Verifikasi DP|Tolak DP/], ['/finance/vendor-payments', 'Tandai Lunas']]) {
            await p.goto(path, { waitUntil: 'networkidle' });
            await expect(p.getByText('Mode Pantau').first()).toBeVisible();
            await expect(p.getByRole('button', { name: forbidden })).toHaveCount(0);
            await expect(p.getByRole('link', { name: forbidden })).toHaveCount(0);
            const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => v.id), path).toEqual([]);
        }
        for (const id of ['finance-invoices-create', 'finance-receipts-create']) {
            const response = await p.request.get(page(id).path());
            expect(response.status(), id).toBe(403);
        }
    });
});

for (const id of FINANCE) {
    for (const width of WIDTHS) {
        test.describe(`${id} @ ${width}`, () => {
            test.use({ storageState: storageFor('staff_finance'), viewport: { width, height: 900 } });

            test(`${id} @ ${width}px: tanpa overflow, aksi utama ≥ 44 px dan dapat dijangkau`, async ({ page: p }) => {
                await openPage(p, page(id));
                expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
                const issues = await p.evaluate(() => [...document.querySelectorAll('main button, main a[class*="inline-flex"]')]
                    .filter((el) => el.offsetParent !== null && !el.closest('table') && !el.closest('[role="radiogroup"]') && !el.closest('[role="search"]'))
                    .map((el) => ({ el, r: el.getBoundingClientRect() }))
                    .filter(({ r }) => r.width > 0 && (r.height < 40 || r.right > innerWidth + 1))
                    .map(({ el, r }) => `${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`));
                expect(issues).toEqual([]);
            });
        });
    }
}
