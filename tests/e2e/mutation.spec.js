import AxeBuilder from '@axe-core/playwright';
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

const pdf = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% e2e\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n') });
const byNumber = (number) => record('inquiry_by_number', number);

test.describe('Customer write paths', () => {
    test.use({ storageState: storageFor('customer'), viewport: { width: 1440, height: 900 } });
    let fx;
    test.beforeAll(() => { fx = JSON.parse(php(['tests/e2e/support/fixtures.php'])); });

    test('inquiry create: FormData + lampiran tersimpan, status pending, POST sekali', async ({ page }) => {
        await page.goto('/inquiries/create', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        const before = record('latest_inquiry', 0)?.id ?? 0;
        await page.getByRole('button', { name: /^Produksi Rekayasa/ }).click();
        const dialog = page.getByRole('dialog', { name: 'Detail Kebutuhan' });
        await dialog.getByPlaceholder('Masukkan Nama Pemesan / Instansi').fill('PT Sinar Teknik Mandiri');
        await dialog.getByPlaceholder('Masukkan Kontak Anda').fill('081234567890');
        await dialog.getByPlaceholder('Masukkan Nama Produk / Kebutuhan').fill('Flange Uji E2E');
        await dialog.getByPlaceholder('Masukkan Jumlah Unit').fill('7');
        await dialog.getByPlaceholder('Masukkan Estimasi Berat').fill('2.5');
        await dialog.getByRole('combobox').filter({ hasText: '-- Pilih Pembayaran --' }).click();
        await page.getByRole('option', { name: 'Transfer' }).click();
        await dialog.locator('input[type="file"]').setInputFiles(pdf('gambar-uji.pdf'));
        await dialog.getByRole('button', { name: 'Kirim Permintaan' }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Konfirmasi & Kirim' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await page.waitForURL(/\/inquiries$/);
        await expect(page.getByText('Inquiry berhasil dibuat.')).toBeVisible();
        const posts = writes.filter((w) => w.method === 'POST' && w.path === '/inquiries');
        expect(posts).toHaveLength(1);
        const created = record('latest_inquiry', 0);
        expect(created.id).toBeGreaterThan(before);
        expect(created).toMatchObject({ request_type: 'Produksi Rekayasa', feasibility_status: 'pending' });
        expect(created.details).toMatchObject({ nama_barang: 'Flange Uji E2E', jumlah: '7', terms_of_payment: 'Transfer' });
        expect(created.attachment_path).toMatch(/^inquiries\/.+\.pdf$/);

        // Phase 11 (B-1): the new upload is on the private disk — served to its owner through the authorized route,
        // not through the public /storage URL.
        const file = await page.request.get(`/files/inquiries/${created.id}/attachment`);
        expect(file.status()).toBe(200);
        expect(file.headers()['content-type']).toBe('application/pdf');
        expect(file.headers()['x-content-type-options']).toBe('nosniff');
        const publicUrl = await page.request.get(`/storage/${created.attachment_path}`);
        expect([403, 404]).toContain(publicUrl.status());
    });

    test('inquiry edit (pending): lampiran baru tersimpan, tetap pending', async ({ page }) => {
        const target = byNumber('RFQ26.0002');
        await page.goto(`/inquiries/${target.id}/edit`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.locator('input[type="file"]').first().setInputFiles(pdf('tor-revisi.pdf'));
        await page.getByRole('button', { name: /Simpan Perubahan RFQ/ }).click();
        const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Simpan Perubahan' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await page.waitForURL(/\/inquiries$/);
        await expect(page.getByText('Inquiry berhasil diperbarui.')).toBeVisible();
        expect(writes.filter((w) => w.path === `/inquiries/${target.id}`)).toHaveLength(1);
        const after = byNumber('RFQ26.0002');
        expect(after.feasibility_status).toBe('pending');
        expect(after.request_type).toBe(target.request_type);
        expect(after.attachment_path).toMatch(/^inquiries\/.+\.pdf$/);
    });

    test('quotation tolak: alasan wajib dikirim, status rejected, POST sekali', async ({ page }) => {
        const inquiry = byNumber('RFQ26.0021');
        const quotation = record('inquiry', inquiry.id).quotation;
        await page.goto(`/quotations/${quotation.id}`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('button', { name: 'Tolak Penawaran' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Tolak Penawaran (Quotation)?' });
        await dialog.locator('#rejection_reason').fill('Harga melebihi anggaran (uji E2E).');
        const confirm = dialog.getByRole('button', { name: 'Ya, Tolak Penawaran' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Penawaran telah ditolak.')).toBeVisible();
        expect(writes.filter((w) => w.path === `/quotations/${quotation.id}/status`)).toHaveLength(1);
        expect(record('inquiry', inquiry.id).quotation).toMatchObject({ status: 'rejected', rejection_reason: 'Harga melebihi anggaran (uji E2E).' });
    });

    test('quotation setujui: PO + dokumen tersimpan, status approved, POST sekali', async ({ page }) => {
        const quotation = record('inquiry', fx['inquiry.feasibleNoQuotation']).quotation;
        expect(quotation.status).toBe('pending_customer_approval');
        await page.goto(`/quotations/${quotation.id}`, { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('button', { name: 'Setujui & Terbitkan PO' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Terbitkan Purchase Order (PO)' });
        await dialog.getByRole('button', { name: 'Batal' }).click();
        expect(writes).toEqual([]);
        await page.getByRole('button', { name: 'Setujui & Terbitkan PO' }).click();
        await dialog.locator('#po_number').fill('PO/E2E/2026/0001');
        await dialog.locator('#document').setInputFiles(pdf('po-uji.pdf'));
        const confirm = dialog.getByRole('button', { name: 'Setujui & Terbitkan' });
        await confirm.click();
        await confirm.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText(/Penawaran disetujui!/)).toBeVisible();
        expect(writes.filter((w) => w.path === `/quotations/${quotation.id}/status`)).toHaveLength(1);
        const after = record('inquiry', fx['inquiry.feasibleNoQuotation']);
        expect(after.quotation.status).toBe('approved');
        expect(after.purchase_order.po_number).toBe('PO/E2E/2026/0001');
        expect(after.purchase_order.document_path).toMatch(/^po-documents\/.+\.pdf$/);
        await page.goto('/purchase-orders', { waitUntil: 'networkidle' });
        await expect(page.getByText('PO/E2E/2026/0001')).toBeVisible();
    });

    test('bukti DP: upload sekali → pending_dp_verification, bukti tersimpan, bukan paid', async ({ page }) => {
        await page.goto('/customer/invoices', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByRole('button', { name: '1. Bayar Uang Muka / DP' }).click();
        const dialog = page.getByRole('alertdialog', { name: /Tahap 1: Pembayaran Uang Muka/ });
        await dialog.locator('input[type="file"]').setInputFiles(pdf('bukti-dp.pdf'));
        const submit = dialog.getByRole('button', { name: 'Kirim Bukti DP' });
        await submit.click();
        await submit.click({ timeout: 500 }).catch(() => {});
        await expect(page.getByText('Konfirmasi pembayaran Uang Muka (DP) berhasil dikirim dan menunggu verifikasi Finance.')).toBeVisible();
        expect(writes.filter((w) => w.path === `/customer/invoices/${fx['invoice.unpaidDp']}/pay`)).toHaveLength(1);
        const after = state(fx['invoice.unpaidDp']);
        expect(after.status).toBe('pending_dp_verification');
        expect(after.dp_proof_path).toMatch(/^payment_proofs\/.+\.pdf$/);
        expect(after.has_receipt).toBe(false);
    });
});

const counts = () => record('counts', 0);

test.describe('R2 · perlindungan hapus inquiry (staff DPB)', () => {
    test.use({ storageState: storageFor('staff_dpb'), viewport: { width: 1440, height: 900 } });

    test('tombol hapus hanya untuk inquiry tanpa riwayat; DELETE langsung ke inquiry lunas ditolak tanpa perubahan data', async ({ page, context }) => {
        await page.goto('/dpb/inquiries', { waitUntil: 'networkidle' });
        await expect(page.getByRole('button', { name: 'Hapus inquiry RFQ26.0002' })).toBeVisible();
        for (const protectedNumber of ['RFQ26.0016', 'RFQ26.0007', 'RFQ26.0005']) {
            await expect(page.getByRole('button', { name: `Hapus inquiry ${protectedNumber}` })).toHaveCount(0);
        }

        const target = byNumber('RFQ26.0016');
        const before = counts();
        const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
        const response = await page.request.delete(`/dpb/inquiries/${target.id}`, { headers: { 'X-XSRF-TOKEN': xsrf }, maxRedirects: 0 });
        expect(response.status()).toBe(302);
        expect(counts()).toEqual(before);
        expect(byNumber('RFQ26.0016')).toMatchObject({ id: target.id });

        await page.goto('/dpb/inquiries', { waitUntil: 'networkidle' });
        await expect(page.getByText('Inquiry ini tidak dapat dihapus karena sudah diproses')).toBeVisible();
    });

    test('inquiry pending tanpa quotation tetap dapat dihapus lewat UI', async ({ page }) => {
        await page.goto('/dpb/inquiries', { waitUntil: 'networkidle' });
        const before = counts();
        await page.getByRole('button', { name: 'Hapus inquiry RFQ26.0002' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Hapus' }).click();
        await expect(page.getByText('Inquiry berhasil dihapus secara permanen.')).toBeVisible();
        expect(counts()).toEqual({ ...before, inquiries: before.inquiries - 1 });
    });
});

test.describe('R4 · perlindungan hapus akun (customer bertransaksi)', () => {
    test.use({ storageState: storageFor('customer'), viewport: { width: 1440, height: 900 } });

    test('password benar tetap ditolak: pesan jelas di dialog, tetap login, tidak ada record terhapus', async ({ page }) => {
        await page.goto('/profile', { waitUntil: 'networkidle' });
        const before = counts();
        await page.getByRole('button', { name: 'Hapus Akun' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Yakin ingin menghapus akun Anda?' });
        await dialog.getByLabel('Password').fill('password');
        await dialog.getByRole('button', { name: 'Hapus Akun' }).click();
        await expect(dialog.getByRole('alert').filter({ hasText: 'Akun tidak dapat dihapus karena memiliki riwayat' })).toBeVisible();
        expect(counts()).toEqual(before);
        expect(record('user', 'customer@polman.com').email).toBe('customer@polman.com');
        await page.goto('/customer/invoices', { waitUntil: 'networkidle' });
        await expect(page).toHaveURL(/\/customer\/invoices$/);
    });
});

test.describe('R4 · customer tanpa transaksi', () => {
    test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1440, height: 900 } });

    test('mengikuti alur hapus existing setelah verifikasi password', async ({ page }) => {
        const email = 'tanpa.transaksi.e2e@polman.test';
        php(['tests/e2e/support/create-customer.php', email]);
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.getByLabel('Alamat Email').fill(email);
        await page.getByLabel('Kata Sandi').fill('password');
        await page.getByRole('button', { name: 'Masuk ke Akun' }).click();
        await page.waitForURL(/\/dashboard$/);
        const before = counts();
        await page.goto('/profile', { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Hapus Akun' }).click();
        const dialog = page.getByRole('alertdialog');
        await dialog.getByLabel('Password').fill('password');
        await dialog.getByRole('button', { name: 'Hapus Akun' }).click();
        await page.waitForURL((url) => url.pathname === '/');
        expect(counts()).toEqual({ ...before, users: before.users - 1 });
    });
});

test.describe('Profile write paths (customer)', () => {
    test.use({ storageState: storageFor('customer'), viewport: { width: 1440, height: 900 } });

    test('update profil: PATCH sekali, status "Tersimpan." setelah backend sukses, nama tersimpan', async ({ page }) => {
        await page.goto('/profile', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByLabel('Nama').fill('Rahmat Hidayat (E2E)');
        await page.route('**/profile', async (route) => { if (route.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 800)); await route.continue(); });
        const save = page.getByRole('button', { name: 'Simpan Profil' });
        await save.click();
        await expect(save).toBeDisabled();
        await save.click({ timeout: 300, force: true }).catch(() => {});
        await expect(page.getByRole('status').filter({ hasText: 'Tersimpan.' })).toBeVisible();
        expect(writes.filter((w) => w.method === 'PATCH' && w.path === '/profile')).toHaveLength(1);
        expect(record('user', 'customer@polman.com').name).toBe('Rahmat Hidayat (E2E)');
    });

    test('ubah password: PUT sekali, field dikosongkan, hash baru valid', async ({ page }) => {
        await page.goto('/profile', { waitUntil: 'networkidle' });
        const writes = trackWrites(page);
        await page.getByLabel('Password Saat Ini').fill('password');
        await page.getByLabel('Password Baru', { exact: true }).fill('PasswordBaru-E2E-123');
        await page.getByLabel('Konfirmasi Password Baru').fill('PasswordBaru-E2E-123');
        await page.getByRole('button', { name: 'Simpan Password' }).click();
        await expect(page.getByRole('region', { name: 'Ubah Password' }).getByRole('status').filter({ hasText: 'Tersimpan.' })).toBeVisible();
        expect(writes.filter((w) => w.method === 'PUT' && w.path === '/password')).toHaveLength(1);
        await expect(page.getByLabel('Password Saat Ini')).toHaveValue('');
        expect(JSON.parse(php(['tests/e2e/support/record-state.php', 'user', 'customer@polman.com', 'PasswordBaru-E2E-123'])).password_is).toBe(true);
    });
});

// ── Phase 9 · CP6C: server-authoritative terbilang on the receipt form (replaces the CP6A crash
// characterisation, which asserted the TypeError / "Undefined" output — both are now closed) ──
const UNAVAILABLE = 'Terbilang untuk nominal ini belum tersedia karena format resminya belum ditetapkan. Kuitansi belum dapat diterbitkan untuk sementara.';

// Both variants edit the same invoice, so they must never run in parallel.
test.describe('CP6C terbilang kuitansi', () => {
    test.describe.configure({ mode: 'serial' });

for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    test.describe(`CP6C terbilang kuitansi (${label})`, () => {
        test.use({ storageState: storageFor('staff_finance'), viewport, ...(label === 'mobile' ? { hasTouch: true, isMobile: true } : {}) });

        test(`${label}: nominal di luar domain legacy tidak crash, tombol terbit nonaktif, tidak ada "Undefined"; nominal bulat tetap memakai teks server`, async ({ page }) => {
            const fixtures = JSON.parse(php(['tests/e2e/support/fixtures.php']));
            const id = fixtures['invoice.pendingVerification'];
            const original = JSON.parse(php(['tests/e2e/support/set-invoice-grand-total.php', String(id), '6526800.00'])).before;
            const pageErrors = [];
            const consoleErrors = [];
            page.on('pageerror', (e) => pageErrors.push(e.message));
            // Host network-interface changes (net::ERR_NETWORK_CHANGED) are environment noise, not application errors.
            page.on('console', (m) => (m.type() === 'error' && !m.text().includes('net::ERR_NETWORK_CHANGED') ? consoleErrors.push(m.text()) : null));
            try {
                for (const amount of ['0.00', '0.50', '1.50', '12.34', '4110.89']) {
                    php(['tests/e2e/support/set-invoice-grand-total.php', String(id), amount]);
                    await page.goto(`/finance/receipts/${id}/create`, { waitUntil: 'networkidle' });

                    const status = page.getByRole('status').filter({ hasText: UNAVAILABLE });
                    await expect(status, `Rp${amount}`).toBeVisible();
                    await expect(page.getByText(/undefined/i)).toHaveCount(0);
                    const issue = page.getByRole('button', { name: /Verifikasi & Terbitkan Kuitansi/ });
                    await expect(issue).toBeDisabled();
                    await expect(issue).toHaveAttribute('aria-describedby', 'terbilang-unavailable');
                    await expect(page.getByRole('button', { name: /Tolak Pembayaran/ })).toBeEnabled();
                    await expect(page.getByRole('link', { name: /Kembali/ })).toBeVisible();
                    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);

                    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
                    expect(axe.violations.map((v) => v.id), `axe Rp${amount}`).toEqual([]);
                }

                // Reject stays available: open and cancel without sending anything.
                await page.getByRole('button', { name: /Tolak Pembayaran/ }).click();
                const dialog = page.getByRole('alertdialog');
                await expect(dialog).toBeVisible();
                await dialog.getByRole('button', { name: /Batal/ }).click();
                await expect(dialog).toBeHidden();

                // Supported integer amount: server text shown verbatim (legacy double space kept), issuing enabled.
                php(['tests/e2e/support/set-invoice-grand-total.php', String(id), '1500000.00']);
                await page.goto(`/finance/receipts/${id}/create`, { waitUntil: 'networkidle' });
                await expect(page.getByLabel('Uang Sejumlah (Terbilang)')).toHaveValue('Satu Juta Lima Ratus  Ribu Rupiah');
                await expect(page.getByRole('button', { name: /Verifikasi & Terbitkan Kuitansi/ })).toBeEnabled();

                expect(JSON.parse(php(['tests/e2e/support/invoice-state.php', String(id)]))).toMatchObject({ status: 'pending_verification', has_receipt: false });
                expect(pageErrors).toEqual([]);
                expect(consoleErrors).toEqual([]);
            } finally {
                php(['tests/e2e/support/set-invoice-grand-total.php', String(id), original]);
            }
        });
    });
}
});
