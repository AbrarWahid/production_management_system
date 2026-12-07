import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E_ENV, ROOT } from './support/env.mjs';
import { fx, PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const CUSTOMER = PAGES.filter((def) => def.role === 'customer' && def.flow === 'customer' && !def.id.startsWith('print')).map((def) => def.id);
const page = (id) => PAGES.find((def) => def.id === id);
const php = (args) => JSON.parse(execFileSync('php', args, { cwd: ROOT, env: { ...process.env, ...E2E_ENV }, encoding: 'utf8' }));
const invoiceState = (id) => php(['tests/e2e/support/invoice-state.php', String(id)]);
const inquiryState = (id) => php(['tests/e2e/support/record-state.php', 'inquiry', String(id)]);

function trackWrites(p) {
    const writes = [];
    p.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push(`${req.method()} ${new URL(req.url()).pathname}`));
    return writes;
}

test.use({ storageState: storageFor('customer'), viewport: { width: 1440, height: 900 } });

for (const id of CUSTOMER) {
    test(`${id}: axe WCAG 2.2 AA`, async ({ page: p }) => {
        await openPage(p, page(id));
        const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
}

test.describe('data ownership (customer A vs customer B)', () => {
    test('daftar tidak memuat dokumen milik customer lain', async ({ page: p }) => {
        for (const [path, foreign] of [['/inquiries', 'RFQ26.0017'], ['/quotations', 'Q26.0004'], ['/purchase-orders', 'PO/STM/2026/0118'], ['/customer/invoices', 'Inv-26.11.0004']]) {
            await p.goto(path, { waitUntil: 'networkidle' });
            await expect(p.locator('main')).not.toContainText(foreign);
        }
    });

    test('request langsung ke dokumen customer lain ditolak 403 dan data tidak berubah', async ({ page: p, context }) => {
        await p.goto('/dashboard', { waitUntil: 'networkidle' });
        const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
        const headers = { 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' };
        const [inquiry, quotation, invoice] = [fx('other.inquiry'), fx('other.quotation'), fx('other.invoice')];
        const before = { inquiry: inquiryState(inquiry), invoice: invoiceState(invoice) };

        expect((await p.request.get(`/inquiries/${inquiry}/edit`)).status()).toBe(403);
        expect((await p.request.patch(`/inquiries/${inquiry}`, { headers, multipart: { request_type: 'Konsultasi' } })).status()).toBe(403);
        expect((await p.request.get(`/quotations/${quotation}`)).status()).toBe(403);
        expect((await p.request.get(`/quotations/${quotation}/print`)).status()).toBe(403);
        expect((await p.request.post(`/quotations/${quotation}/status`, { headers, multipart: { status: 'approved', po_number: 'PO-CURANG-001' } })).status()).toBe(403);
        expect((await p.request.post(`/quotations/${quotation}/status`, { headers, multipart: { status: 'rejected', rejection_reason: 'x' } })).status()).toBe(403);
        expect((await p.request.post(`/customer/invoices/${invoice}/pay`, { headers, multipart: { payment_method_preference: 'COD' } })).status()).toBe(403);

        expect(inquiryState(inquiry)).toEqual(before.inquiry);
        expect(invoiceState(invoice)).toEqual(before.invoice);
    });

    test('customer tidak dapat membuka halaman staf', async ({ page: p }) => {
        for (const path of ['/dpb/inquiries', '/finance/invoices', '/ppc/job-sheets', '/logistik/outbound-pos']) {
            expect((await p.request.get(path)).status(), path).toBe(403);
        }
    });
});

test.describe('quotation & invoice (tanpa menulis)', () => {
    test('tolak tanpa alasan ditolak server: error terhubung, status tetap; batal tanpa request, fokus kembali', async ({ page: p }) => {
        await openPage(p, page('customer-quotations-show-pending'));
        const writes = trackWrites(p);
        const reject = p.getByRole('button', { name: 'Tolak Penawaran' });
        await reject.click();
        const dialog = p.getByRole('alertdialog', { name: 'Tolak Penawaran (Quotation)?' });
        await p.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(reject).toBeFocused();
        expect(writes).toEqual([]);

        await reject.click();
        await dialog.getByRole('button', { name: 'Ya, Tolak Penawaran' }).click();
        await expect(p.locator('#rejection_reason-error')).toBeVisible();
        await expect(p.locator('#rejection_reason')).toHaveAttribute('aria-invalid', 'true');
        expect(writes).toHaveLength(1);
        const inquiryId = php(['tests/e2e/support/record-state.php', 'inquiry_by_number', 'RFQ26.0005']).id;
        expect(inquiryState(inquiryId).quotation.status).toBe('pending_customer_approval');
    });

    test('bayar DP via Transfer tanpa bukti diblokir (field wajib), tanpa request; status tetap unpaid, tidak ada klaim berhasil', async ({ page: p }) => {
        await openPage(p, page('customer-invoices'));
        await p.getByRole('button', { name: '1. Bayar Uang Muka / DP' }).click();
        const dialog = p.getByRole('alertdialog', { name: /Tahap 1: Pembayaran Uang Muka/ });
        await expect(dialog).toContainText('Inv-26.11.0001');
        const writes = trackWrites(p);
        await dialog.getByRole('button', { name: 'Kirim Bukti DP' }).click();
        expect(await dialog.locator('input[type="file"]').evaluate((el) => el.required && !el.validity.valid)).toBe(true);
        await expect(dialog).toBeVisible();
        expect(writes).toEqual([]);
        await expect(p.getByText(/berhasil dikirim/)).toHaveCount(0);
        expect(invoiceState(fx('invoice.unpaidDp')).status).toBe('unpaid');
    });

    test('kartu layanan pengajuan dapat dibuka dengan keyboard; dialog berlabel dan bisa ditutup Escape', async ({ page: p }) => {
        await openPage(p, page('customer-inquiries-create'));
        const card = p.getByRole('button', { name: /^Produksi Rekayasa/ });
        await card.focus();
        await p.keyboard.press('Enter');
        const dialog = p.getByRole('dialog', { name: 'Detail Kebutuhan' });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Tutup formulir pengajuan' })).toBeVisible();
        await p.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(card).toBeFocused();
    });
});

for (const id of CUSTOMER) {
    for (const width of WIDTHS) {
        test.describe(`${id} @ ${width}`, () => {
            test.use({ viewport: { width, height: 900 } });

            test(`${id} @ ${width}px: tanpa overflow, CTA tidak terpotong`, async ({ page: p }) => {
                await openPage(p, page(id));
                expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
                const cut = await p.evaluate(() => [...document.querySelectorAll('main button, main a[class*="inline-flex"]')]
                    .filter((el) => el.offsetParent !== null && !el.closest('table') && !el.closest('[role="radiogroup"]'))
                    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; })
                    .map((el) => el.textContent.trim().slice(0, 30)));
                expect(cut).toEqual([]);
            });
        });
    }
}
