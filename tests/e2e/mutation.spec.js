import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E_ENV, ROOT } from './support/env.mjs';
import { storageFor } from './support/stabilize.mjs';

/**
 * Write-path tests. The "mutation" project depends on every snapshot project, so these run
 * last; the isolated e2e.sqlite is rebuilt by global setup at the start of every run.
 */
const php = (args) => execFileSync('php', args, { cwd: ROOT, env: { ...process.env, ...E2E_ENV }, encoding: 'utf8' });
let ids;
const state = (id) => JSON.parse(php(['tests/e2e/support/invoice-state.php', String(id)]));

test.beforeAll(() => {
    php(['artisan', 'db:seed', '--class=Database\\Seeders\\E2EDpScenarioSeeder', '--force']);
    const fixtures = JSON.parse(php(['tests/e2e/support/fixtures.php']));
    ids = { approve: fixtures['invoice.dpApprove'], reject: fixtures['invoice.dpReject'] };
    expect(ids.approve).toBeTruthy();
    expect(ids.reject).toBeTruthy();
});

function trackWrites(page) {
    const writes = [];
    page.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push({ method: req.method(), path: new URL(req.url()).pathname, body: req.postData() ?? '' }));
    return writes;
}

const rowFor = (page, number) => page.locator('article').filter({ hasText: number });

test.describe.configure({ mode: 'serial' });

test.describe('DP verification (ketua)', () => {
    test.use({ storageState: storageFor('ketua_finance'), viewport: { width: 1440, height: 900 } });

    test('ketua tidak melihat aksi DP dan backend menolak (403) tanpa mengubah data', async ({ page, context }) => {
        await page.goto('/finance/receipts', { waitUntil: 'networkidle' });
        const row = rowFor(page, 'Inv-26.11.0005');
        await expect(row).toBeVisible();
        await expect(row.getByRole('button')).toHaveCount(0);

        const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
        for (const action of ['approve-dp', 'reject']) {
            const response = await page.request.post(`/finance/receipts/${ids.approve}/${action}`, { headers: { 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' }, maxRedirects: 0 });
            expect(response.status(), action).toBe(403);
        }
        expect(state(ids.approve)).toMatchObject({ status: 'pending_dp_verification', has_receipt: false });
    });
});

test.describe('DP verification (staff)', () => {
    test.use({ storageState: storageFor('staff_finance'), viewport: { width: 1440, height: 900 } });

    test('batal tidak mengirim request; verifikasi mengirim route benar sekali saja → dp_paid', async ({ page }) => {
        await page.goto('/finance/receipts', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        const row = rowFor(page, 'Inv-26.11.0005');
        await expect(row.getByText('Verifikasi Bukti DP')).toBeVisible();

        await row.getByRole('button', { name: 'Verifikasi DP' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Verifikasi pembayaran DP?' });
        await expect(dialog).toContainText('Inv-26.11.0005');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await row.getByRole('button', { name: 'Verifikasi DP' }).click();
        await dialog.getByRole('button', { name: 'Batal' }).click();
        expect(writes).toEqual([]);

        await row.getByRole('button', { name: 'Verifikasi DP' }).click();
        const confirm = dialog.getByRole('button', { name: 'Ya, Verifikasi DP' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Pembayaran Uang Muka (DP) berhasil diverifikasi.')).toBeVisible();
        expect(writes.map((w) => w.path)).toEqual([`/finance/receipts/${ids.approve}/approve-dp`]);
        expect(['', '{}']).toContain(writes[0].body);

        await expect(rowFor(page, 'Inv-26.11.0005').getByText('DP Lunas (Menunggu Pelunasan)')).toBeVisible();
        expect(state(ids.approve)).toMatchObject({ status: 'dp_paid', has_receipt: false });
    });

    test('tolak DP mengirim route benar sekali saja → dp_payment_failed dan bukti DP dihapus', async ({ page }) => {
        await page.goto('/finance/receipts', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        const row = rowFor(page, 'Inv-26.11.0006');
        await expect(row.getByRole('link', { name: /Bukti 1 \(DP\)/ })).toBeVisible();

        await row.getByRole('button', { name: 'Tolak DP' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Tolak bukti DP?' });
        const confirm = dialog.getByRole('button', { name: 'Ya, Tolak DP' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Bukti Uang Muka (DP) ditolak.')).toBeVisible();
        expect(writes.map((w) => w.path)).toEqual([`/finance/receipts/${ids.reject}/reject`]);

        await expect(rowFor(page, 'Inv-26.11.0006').getByText('Bukti DP Ditolak')).toBeVisible();
        await expect(rowFor(page, 'Inv-26.11.0006').getByRole('link', { name: /Bukti 1 \(DP\)/ })).toHaveCount(0);
        expect(state(ids.reject)).toEqual({ status: 'dp_payment_failed', dp_proof_path: null, has_receipt: false });
    });
});

const record = (kind, id) => JSON.parse(php(['tests/e2e/support/record-state.php', kind, String(id)]));

test.describe('DPB write paths (staff)', () => {
    test.use({ storageState: storageFor('staff_dpb'), viewport: { width: 1440, height: 900 } });
    let fx;
    test.beforeAll(() => { fx = JSON.parse(php(['tests/e2e/support/fixtures.php'])); });

    test('inquiry: pending → feasible_outhouse dengan vendor (PATCH sekali) sesuai aturan backend', async ({ page }) => {
        await page.goto(`/dpb/inquiries/${fx['inquiry.pending']}`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('radiogroup', { name: 'Jenis Pekerjaan' }).getByRole('radio', { name: /Pekerjaan Normal/ }).check();
        await page.getByRole('radiogroup', { name: 'Tipe Pesanan' }).getByRole('radio').first().check();
        await page.getByRole('radiogroup', { name: 'Acuan Pengerjaan' }).getByRole('radio', { name: /Barang Jadi/ }).check();
        await page.getByRole('radiogroup', { name: 'Contoh benda jadi' }).getByRole('radio', { name: /^Tersedia/ }).check();
        await page.getByRole('radiogroup', { name: 'Metode Penyelesaian' }).getByRole('radio', { name: /Eksternal/ }).check();
        await page.getByLabel(/Vendor Tujuan/).fill('CV Vendor Uji E2E');
        await page.getByRole('button', { name: 'Konfirmasi' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Simpan Keputusan' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await page.waitForURL(/\/dpb\/inquiries$/);
        await expect(page.getByText('Status kelayakan Inquiry berhasil diperbarui.')).toBeVisible();
        expect(writes.filter((w) => w.method === 'PATCH' && w.path.endsWith('/feasibility'))).toHaveLength(1);
        const after = record('inquiry', fx['inquiry.pending']);
        expect(after.feasibility_status).toBe('feasible_outhouse');
        expect(after.sifat_pesanan).toBe('Pekerjaan Normal');
        expect(after.vendors).toContain('CV Vendor Uji E2E');
    });

    test('quotation: total tersimpan = Σ qty × harga (dihitung ulang server), status pending_customer_approval', async ({ page }) => {
        await page.goto(`/dpb/quotations/${fx['inquiry.feasibleNoQuotation']}/create`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('button', { name: 'Tambah Baris Layanan' }).click();
        const rows = [['Poros Transmisi Gearbox', '12', '185000'], ['Jasa Heat Treatment', '2', '1250000.5']];
        for (const [i, [name, qty, price]] of rows.entries()) {
            await page.locator(`#product-${i}-name`).fill(name);
            await page.locator(`#product-${i}-quantity`).fill(qty);
            await page.locator(`#product-${i}-unit_price`).fill(price);
        }
        await page.getByRole('button', { name: 'Konfirmasi & Kirim Penawaran' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Kirim Sekarang' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await page.waitForURL(/\/dpb\/quotations$/);
        expect(writes.filter((w) => w.path.startsWith('/dpb/quotations/'))).toHaveLength(1);
        const quotation = record('inquiry', fx['inquiry.feasibleNoQuotation']).quotation;
        expect(quotation.status).toBe('pending_customer_approval');
        expect(quotation.products.map((p) => Number(p.total_price))).toEqual([12 * 185000, 2 * 1250000.5]);
        expect(Number(quotation.total_amount)).toBeCloseTo(12 * 185000 + 2 * 1250000.5, 2);
    });

    test('job sheet: terbit dengan eksekusi dari inquiry (inhouse), status pending, tanggal ISO', async ({ page }) => {
        await page.goto(`/dpb/job-sheets/${fx['po.withoutJobSheet']}/create`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.locator('#pic').fill('Ir. Uji E2E');
        await page.locator('#details').fill('Instruksi uji E2E.');
        await page.getByRole('button', { name: 'Terbitkan Job Sheet Sekarang' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await page.waitForURL(/\/dpb\/job-sheets$/);
        await expect(page.getByText('Job Sheet berhasil diregistrasi.')).toBeVisible();
        expect(writes.filter((w) => w.path.startsWith('/dpb/job-sheets/'))).toHaveLength(1);
        const jobSheet = record('purchase_order', fx['po.withoutJobSheet']).job_sheet;
        expect(jobSheet).toMatchObject({ execution_type: 'inhouse', status: 'pending', pic: 'Ir. Uji E2E', details: 'Instruksi uji E2E.' });
        expect(String(jobSheet.delivery_date)).toMatch(/^\d{4}-\d{2}-\d{2}/);
    });
});

const exists = (number) => record('exists', number);

test.describe('DPB delete (ketua ditolak)', () => {
    test.use({ storageState: storageFor('ketua_dpb'), viewport: { width: 1440, height: 900 } });

    test('ketua: DELETE inquiry & quotation → 403, record tetap ada', async ({ page, context }) => {
        const fx = JSON.parse(php(['tests/e2e/support/fixtures.php']));
        await page.goto('/dpb/inquiries', { waitUntil: 'networkidle' });
        const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
        const headers = { 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' };
        const inquiryId = fx['inquiry.rejected'];
        expect((await page.request.delete(`/dpb/inquiries/${inquiryId}`, { headers, maxRedirects: 0 })).status()).toBe(403);
        expect((await page.request.delete(`/dpb/quotations/${fx['quotation.pending']}`, { headers, maxRedirects: 0 })).status()).toBe(403);
        expect(exists('RFQ26.0003').inquiry).toBe(true);
        expect(exists('Q26.0001').quotation).toBe(true);
    });
});

test.describe('DPB delete (staff)', () => {
    test.use({ storageState: storageFor('staff_dpb'), viewport: { width: 1440, height: 900 } });

    test('inquiry: batal tanpa request; hapus mengirim DELETE sekali dan record terhapus permanen', async ({ page }) => {
        await page.goto('/dpb/inquiries', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        const trigger = page.getByRole('button', { name: 'Hapus inquiry RFQ26.0003' });
        await trigger.click();
        const dialog = page.getByRole('alertdialog', { name: 'Hapus Inquiry Ini?' });
        await dialog.getByRole('button', { name: 'Batal' }).click();
        await expect(dialog).toBeHidden();
        expect(writes).toEqual([]);
        expect(exists('RFQ26.0003').inquiry).toBe(true);

        await trigger.click();
        const confirm = dialog.getByRole('button', { name: 'Ya, Hapus' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Inquiry berhasil dihapus secara permanen.')).toBeVisible();
        expect(writes.filter((w) => w.method === 'DELETE')).toHaveLength(1);
        expect(writes[0].path).toMatch(/^\/dpb\/inquiries\/\d+$/);
        await expect(page.getByRole('button', { name: 'Hapus inquiry RFQ26.0003' })).toHaveCount(0);
        expect(exists('RFQ26.0003').inquiry).toBe(false);
    });

    test('quotation pending: batal tanpa request; hapus sekali → terhapus, inquiry tetap ada', async ({ page }) => {
        await page.goto('/dpb/quotations', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        const trigger = page.getByRole('button', { name: 'Hapus quotation Q26.0001' });
        await trigger.click();
        const dialog = page.getByRole('alertdialog', { name: 'Hapus Quotation Secara Permanen?' });
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(writes).toEqual([]);

        await trigger.click();
        const confirm = dialog.getByRole('button', { name: 'Ya, Hapus' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Quotation berhasil dihapus secara permanen.')).toBeVisible();
        expect(writes.filter((w) => w.method === 'DELETE' && /^\/dpb\/quotations\/\d+$/.test(w.path))).toHaveLength(1);
        expect(exists('Q26.0001').quotation).toBe(false);
        expect(exists('RFQ26.0005').inquiry).toBe(true);
    });
});

const jobSheet = (id) => record('job_sheet', id);

test.describe('PPC status transitions (staff)', () => {
    test.use({ storageState: storageFor('staff_ppc'), viewport: { width: 1440, height: 900 } });

    test('pending → in_progress → completed, masing-masing PATCH sekali dengan payload status', async ({ page }) => {
        const fx = JSON.parse(php(['tests/e2e/support/fixtures.php']));
        await page.goto('/ppc/job-sheets', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        for (const [button, dialogTitle, expected, column] of [['Mulai Produksi', 'Mulai Produksi?', 'in_progress', 'Sedang Diproses'], ['Tandai Selesai', 'Tandai Selesai?', 'completed', 'Selesai']]) {
            const card = page.getByRole('article', { name: 'Job Sheet PO26.0.0008' });
            await card.getByRole('button', { name: new RegExp(button) }).click();
            const confirm = page.getByRole('alertdialog', { name: dialogTitle }).getByRole('button', { name: 'Ya, Lanjutkan' });
            await confirm.click();
            await confirm.click({ timeout: 500 }).catch(() => {});
            await expect(page.getByText('Status produksi berhasil diperbarui.').first()).toBeVisible();
            await expect(page.getByRole('region', { name: 'Papan Kanban produksi' }).getByRole('region', { name: column }).getByRole('article', { name: 'Job Sheet PO26.0.0008' })).toBeVisible();
            expect(jobSheet(fx['jobSheet.pending']).status).toBe(expected);
        }
        const patches = writes.filter((w) => w.method === 'PATCH');
        expect(patches.map((w) => w.path)).toEqual([`/ppc/job-sheets/${fx['jobSheet.pending']}/status`, `/ppc/job-sheets/${fx['jobSheet.pending']}/status`]);
        expect(patches.map((w) => JSON.parse(w.body).status)).toEqual(['in_progress', 'completed']);
    });
});

test.describe('Logistik write paths (staff)', () => {
    test.use({ storageState: storageFor('staff_logistik'), viewport: { width: 1440, height: 900 } });
    let fx;
    test.beforeAll(() => { fx = JSON.parse(php(['tests/e2e/support/fixtures.php'])); });

    test('outbound PO: terbit dengan nilai persis → PO pending, Job Sheet in_progress', async ({ page }) => {
        await page.goto(`/logistik/outbound-pos/${fx['jobSheet.outhouseNoVendorPo']}/create`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.locator('#po_number').fill('VPO26.E2E1');
        await page.locator('#amount').fill('8400000');
        await page.getByRole('button', { name: 'Konfirmasi & Kirim ke Vendor' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan PO' }).click();
        await page.waitForURL(/\/logistik\/outbound-pos$/);
        expect(writes.filter((w) => w.method === 'POST')).toHaveLength(1);
        const after = jobSheet(fx['jobSheet.outhouseNoVendorPo']);
        expect(after.status).toBe('in_progress');
        expect(after.outbound_po).toMatchObject({ po_number: 'VPO26.E2E1', status: 'pending', payment_status: 'unpaid' });
        expect(Number(after.outbound_po.amount)).toBe(8400000);
    });

    test('terima barang: PATCH status sekali → PO completed dan Job Sheet completed', async ({ page }) => {
        await page.goto('/logistik/outbound-pos', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('button', { name: 'Konfirmasi terima barang VPO26.0001' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Sudah Diterima' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Status Vendor PO berhasil diperbarui.')).toBeVisible();
        const patches = writes.filter((w) => w.method === 'PATCH');
        expect(patches).toHaveLength(1);
        expect(JSON.parse(patches[0].body)).toEqual({ status: 'completed' });
        const after = jobSheet(fx['jobSheet.outhouseInProgress']);
        expect(after.outbound_po).toMatchObject({ po_number: 'VPO26.0001', status: 'completed' });
        expect(after.status).toBe('completed');
    });

    test('delivery order: terbit untuk Job Sheet selesai → status delivered, nilai sesuai form', async ({ page }) => {
        await page.goto(`/logistik/delivery-orders/${fx['jobSheet.completedNoDo']}/create`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.locator('#forwarding_instructions').fill('Kirim pagi hari (uji E2E).');
        await page.getByRole('button', { name: 'Terbitkan Delivery Order' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Delivery Order berhasil diterbitkan.')).toBeVisible();
        expect(writes.filter((w) => w.method === 'POST')).toHaveLength(1);
        const order = jobSheet(fx['jobSheet.completedNoDo']).delivery_order;
        expect(order).toMatchObject({ status: 'delivered', forwarding_instructions: 'Kirim pagi hari (uji E2E).' });
        expect(String(order.delivery_date)).toMatch(/^\d{4}-\d{2}-\d{2}/);
    });
});
