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
    page.on('request', (req) => req.method() === 'POST' && writes.push({ path: new URL(req.url()).pathname, body: req.postData() ?? '' }));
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
