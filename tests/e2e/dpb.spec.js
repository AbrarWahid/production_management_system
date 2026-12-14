import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E_ENV, ROOT } from './support/env.mjs';
import { fx, PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const DPB = ['dpb-inquiries-index', 'dpb-inquiries-show', 'dpb-inquiries-show-locked', 'dpb-inquiries-show-locked-approved', 'dpb-quotations-index', 'dpb-quotations-create', 'dpb-quotations-edit-rejected', 'dpb-job-sheets-index', 'dpb-job-sheets-create', 'dpb-job-sheets-edit'];
const page = (id) => PAGES.find((def) => def.id === id);
const state = (kind, id) => JSON.parse(execFileSync('php', ['tests/e2e/support/record-state.php', kind, String(id)], { cwd: ROOT, env: { ...process.env, ...E2E_ENV }, encoding: 'utf8' }));

function trackWrites(p) {
    const writes = [];
    p.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push(`${req.method()} ${new URL(req.url()).pathname}`));
    return writes;
}

/** The quotation algorithm exactly as it existed before the redesign (Create.jsx useEffect + reduce). */
function legacyQuotation(products) {
    const rows = products.map((p) => ({ ...p, total_price: (Number(p.quantity) || 0) * (Number(p.unit_price) || 0) }));
    return { rows, total: rows.reduce((acc, p) => acc + (p.total_price || 0), 0) };
}

const parseNumber = (text) => Number(text.replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.'));

test.describe('dpb staff', () => {
    test.use({ storageState: storageFor('staff_dpb'), viewport: { width: 1440, height: 900 } });

    test('CP13B: KPI dashboard adalah tautan ke halaman yang valid dan dapat diaktifkan dengan keyboard', async ({ page: p }) => {
        await p.goto('/dashboard', { waitUntil: 'networkidle' });
        const kpis = p.getByRole('region', { name: 'Ringkasan Operasional' }).getByRole('link');
        await expect(kpis).toHaveCount(4);
        for (const link of await kpis.all()) {
            await expect(link).toHaveAccessibleName(/Buka /);
            await expect(link).toContainText(/Buka /); // visible affordance, not only for screen readers
            const href = await link.getAttribute('href');
            expect((await p.request.get(href)).status()).toBe(200);
        }
        await kpis.first().focus();
        await p.keyboard.press('Enter');
        await expect(p).toHaveURL(/\/dpb\/inquiries$/);
    });

    for (const id of DPB) {
        test(`${id}: axe WCAG 2.2 AA dan satu h1`, async ({ page: p }) => {
            await openPage(p, page(id));
            const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
            await expect(p.locator('main h1')).toHaveCount(1);
        });
    }

    test('feasibility: form aktif tanpa Quotation, terkunci (read-only, tanpa kontrol fokus) setelah Quotation ada', async ({ page: p }) => {
        // CP11I (11H UI): the decision controls exist only while the Inquiry has no quotation.
        await openPage(p, page('dpb-inquiries-show'));
        await expect(p.getByText('Keputusan Kelayakan', { exact: true })).toBeVisible();
        await expect(p.getByRole('radio')).not.toHaveCount(0);
        await expect(p.getByText('Keputusan kelayakan dikunci')).toHaveCount(0);

        for (const id of ['dpb-inquiries-show-locked', 'dpb-inquiries-show-locked-approved']) {
            await openPage(p, page(id));
            const panel = p.getByRole('status').filter({ hasText: 'Keputusan kelayakan dikunci' });
            await expect(panel).toBeVisible();
            await expect(panel).toContainText('hapus Quotation yang masih pending atau ditolak');
            await expect(panel.locator('[data-slot="badge"], [class*="badge"]').or(panel.getByText(/Inhouse|Outhouse|Internal|Eksternal/i)).first()).toBeVisible();
            await expect(p.getByText('Keputusan Kelayakan', { exact: true })).toHaveCount(0);
            await expect(p.getByRole('radio', { disabled: false })).toHaveCount(0); // step-1 evaluation is shown read-only
            await expect(p.getByRole('button', { name: /Simpan/ })).toHaveCount(0);
            await expect(p.locator('main h1')).toHaveCount(1);

            // Keyboard: no decision control is reachable; read-only evaluation radios that keep focus are announced as disabled.
            const reached = [];
            for (let i = 0; i < 40; i++) {
                await p.keyboard.press('Tab');
                reached.push(await p.evaluate(() => {
                    const el = document.activeElement;
                    const disabled = el?.getAttribute('aria-disabled') === 'true' || el?.hasAttribute('data-disabled') || el?.disabled === true;
                    return `${el?.getAttribute('role') ?? el?.tagName}|${disabled ? 'disabled' : 'enabled'}|${el?.textContent?.trim().slice(0, 40)}`;
                }));
            }
            expect(reached.filter((r) => /^radio\|enabled|Simpan|Dikerjakan|Tidak Dilanjutkan/.test(r))).toEqual([]);
        }
    });

    test('quotation: kalkulasi identik dengan algoritma sebelum redesign (input sama)', async ({ page: p }) => {
        await openPage(p, page('dpb-quotations-create'));
        const inputs = [
            { name: 'Poros Transmisi Gearbox', quantity: '12', unit_price: '185000' },
            { name: 'Bushing Uji', quantity: '3', unit_price: '1234.5' },
            { name: 'Jasa Setting', quantity: '1', unit_price: '0' },
        ];
        await p.getByRole('button', { name: 'Tambah Baris Layanan' }).click();
        await p.getByRole('button', { name: 'Tambah Baris Layanan' }).click();
        for (const [i, row] of inputs.entries()) {
            await p.locator(`#product-${i}-name`).fill(row.name);
            await p.locator(`#product-${i}-quantity`).fill(row.quantity);
            await p.locator(`#product-${i}-unit_price`).fill(row.unit_price);
        }
        const expected = legacyQuotation(inputs);
        const lines = p.locator('ol[aria-label="Daftar produk dan layanan"] > li');
        for (const [i, row] of expected.rows.entries()) {
            await expect(lines.nth(i).locator('p[aria-live]')).toHaveText(Number(row.total_price).toLocaleString('id-ID'));
        }
        await expect.poll(async () => parseNumber(await p.locator('form p[aria-live] span').last().textContent())).toBeCloseTo(expected.total, 2);

        await p.getByRole('button', { name: /Hapus baris 2/ }).click();
        const after = legacyQuotation([inputs[0], inputs[2]]);
        await expect.poll(async () => parseNumber(await p.locator('form p[aria-live] span').last().textContent())).toBeCloseTo(after.total, 2);
    });

    test('quotation: error validasi server per baris terhubung ke field, tanpa menyimpan', async ({ page: p }) => {
        await openPage(p, page('dpb-quotations-create'));
        const writes = trackWrites(p);
        await p.locator('#product-0-name').fill('');
        await p.getByRole('button', { name: 'Konfirmasi & Kirim Penawaran' }).click();
        await p.getByRole('alertdialog').getByRole('button', { name: 'Ya, Kirim Sekarang' }).click();
        await expect(p.locator('#product-0-name-error')).toBeVisible();
        await expect(p.locator('#product-0-name')).toHaveAttribute('aria-invalid', 'true');
        await expect(p).toHaveURL(/\/create$/);
        expect(writes).toHaveLength(1);
        expect(state('inquiry', fx('inquiry.feasibleNoQuotation')).quotation).toBeNull();
    });

    test('inquiry: keputusan dipilih dengan keyboard; Outhouse tanpa vendor ditolak server, status tetap', async ({ page: p }) => {
        await openPage(p, page('dpb-inquiries-show'));
        for (const group of ['Jenis Pekerjaan', 'Tipe Pesanan', 'Acuan Pengerjaan']) {
            await p.getByRole('radiogroup', { name: group }).getByRole('radio').first().focus();
            await p.keyboard.press('Space');
        }
        await expect(p.getByRole('radiogroup', { name: 'Acuan Pengerjaan' }).getByRole('radio', { name: /Gambar Kerja/ })).toBeChecked();
        await p.getByRole('radiogroup', { name: 'Acuan Pengerjaan' }).getByRole('radio', { name: /Barang Jadi/ }).check();
        await p.getByRole('radiogroup', { name: 'Contoh benda jadi' }).getByRole('radio', { name: /^Tersedia/ }).check();
        const decision = p.getByRole('radiogroup', { name: 'Metode Penyelesaian' });
        await decision.getByRole('radio', { name: /Eksternal/ }).check();
        await expect(p.getByLabel(/Vendor Tujuan/)).toBeVisible();
        await p.getByRole('button', { name: 'Konfirmasi' }).click();
        const dialog = p.getByRole('alertdialog', { name: 'Konfirmasi Keputusan' });
        await expect(dialog).toContainText('Dikerjakan Eksternal');
        await dialog.getByRole('button', { name: 'Simpan Keputusan' }).click();
        await expect(p.locator('#vendor_id-error')).toBeVisible();
        await expect(p.locator('#vendor_id')).toHaveAttribute('aria-invalid', 'true');
        expect(state('inquiry', fx('inquiry.pending')).feasibility_status).toBe('pending');
    });

    test('job sheet: tanggal tampil id-ID, PIC kosong ditolak server tanpa membuat job sheet', async ({ page: p }) => {
        await openPage(p, page('dpb-job-sheets-create'));
        await expect(p.locator('#delivery_date-value')).toHaveText(/^\d{1,2} (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}$/);
        const body = p.waitForRequest((req) => req.method() === 'POST' && /\/dpb\/job-sheets\/\d+$/.test(req.url()));
        await p.getByRole('button', { name: 'Terbitkan Job Sheet Sekarang' }).click();
        await p.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan' }).click();
        expect(JSON.parse((await body).postData()).delivery_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        await expect(p.locator('#pic-error')).toBeVisible();
        await expect(p.locator('#pic')).toHaveAttribute('aria-invalid', 'true');
        expect(state('purchase_order', fx('po.withoutJobSheet')).job_sheet).toBeNull();
    });

    test('hapus inquiry: dialog dapat dibatalkan (Escape) tanpa request, fokus kembali', async ({ page: p }) => {
        await openPage(p, page('dpb-inquiries-index'));
        const writes = trackWrites(p);
        const trigger = p.getByRole('button', { name: /Hapus inquiry RFQ26\.0001/ });
        await trigger.focus();
        await p.keyboard.press('Enter');
        await expect(p.getByRole('alertdialog', { name: 'Hapus Inquiry Ini?' })).toBeVisible();
        await p.keyboard.press('Escape');
        await expect(p.getByRole('alertdialog')).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(writes).toEqual([]);
    });

    test('filter status kelayakan memakai nilai backend dan bekerja dengan keyboard', async ({ page: p }) => {
        await openPage(p, page('dpb-inquiries-index'));
        const group = p.getByRole('radiogroup', { name: 'Filter status kelayakan' });
        await group.getByRole('radio', { name: /Semua/ }).focus();
        await p.keyboard.press('ArrowRight');
        const rows = p.locator('table tbody tr');
        const count = await rows.count();
        expect(count).toBeGreaterThan(0);
        for (let i = 0; i < count; i++) await expect(rows.nth(i)).toContainText('Menunggu Kajian'); // CP13B: Indonesian label for status pending (value unchanged)
    });
});

test.describe('dpb ketua (mode pantau)', () => {
    test.use({ storageState: storageFor('ketua_dpb'), viewport: { width: 1440, height: 900 } });

    test('tanpa aksi tulis di UI; backend menolak (403) dan data tidak berubah', async ({ page: p, context }) => {
        for (const path of ['/dpb/inquiries', '/dpb/quotations', '/dpb/job-sheets']) {
            await p.goto(path, { waitUntil: 'networkidle' });
            await expect(p.getByText('Mode Pantau').first()).toBeVisible();
            await expect(p.getByRole('button', { name: /Hapus/ })).toHaveCount(0);
            await expect(p.getByRole('link', { name: /Edit|Buat Quotation|Registrasi/ })).toHaveCount(0);
            const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
            expect(results.violations.map((v) => v.id), path).toEqual([]);
        }
        await p.goto(page('dpb-inquiries-show').path(), { waitUntil: 'networkidle' });
        await expect(p.getByRole('button', { name: 'Konfirmasi' })).toHaveCount(0);
        for (const radio of await p.getByRole('radio').all()) await expect(radio).toBeDisabled();

        for (const id of ['dpb-quotations-create', 'dpb-quotations-edit-rejected', 'dpb-job-sheets-create', 'dpb-job-sheets-edit']) {
            expect((await p.request.get(page(id).path())).status(), id).toBe(403);
        }
        const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
        const headers = { 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' };
        const inquiryId = fx('inquiry.pending');
        expect((await p.request.patch(`/dpb/inquiries/${inquiryId}/feasibility`, { headers, data: { feasibility_status: 'rejected', sifat_pesanan: 'x' } })).status()).toBe(403);
        expect((await p.request.delete(`/dpb/inquiries/${inquiryId}`, { headers })).status()).toBe(403);
        expect(state('inquiry', inquiryId).feasibility_status).toBe('pending');
    });
});

for (const id of DPB) {
    for (const width of WIDTHS) {
        test.describe(`${id} @ ${width}`, () => {
            test.use({ storageState: storageFor('staff_dpb'), viewport: { width, height: 900 } });

            test(`${id} @ ${width}px: tanpa overflow, aksi utama ≥ 40 px`, async ({ page: p }) => {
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
