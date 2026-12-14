import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E_ENV, ROOT } from './support/env.mjs';
import { fx, PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [390, 600, 768, 900, 1024, 1200, 1440];
const PPC = ['ppc-kanban'];
const LOG = ['logistik-outbound-index', 'logistik-outbound-create', 'logistik-outbound-edit', 'logistik-do-index', 'logistik-do-create', 'logistik-do-edit'];
const page = (id) => PAGES.find((def) => def.id === id);
const state = (id) => JSON.parse(execFileSync('php', ['tests/e2e/support/record-state.php', 'job_sheet', String(id)], { cwd: ROOT, env: { ...process.env, ...E2E_ENV }, encoding: 'utf8' }));

function trackWrites(p) {
    const writes = [];
    p.on('request', (req) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method()) && writes.push(`${req.method()} ${new URL(req.url()).pathname}`));
    return writes;
}

const axeClean = async (p) => {
    const results = await new AxeBuilder({ page: p }).withTags(WCAG).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
};

for (const [role, ids] of [['staff_ppc', PPC], ['staff_logistik', LOG]]) {
    test.describe(`${role} pages`, () => {
        test.use({ storageState: storageFor(role), viewport: { width: 1440, height: 900 } });
        for (const id of ids) {
            test(`${id}: axe WCAG 2.2 AA dan satu h1`, async ({ page: p }) => {
                await openPage(p, page(id));
                await axeClean(p);
                await expect(p.locator('main h1')).toHaveCount(1);
            });
        }
    });
}

test.describe('ppc kanban (staff)', () => {
    test.use({ storageState: storageFor('staff_ppc'), viewport: { width: 1440, height: 900 } });

    test('kartu memuat data nyata; dialog Mulai dapat dibatalkan tanpa request, fokus kembali', async ({ page: p }) => {
        await openPage(p, page('ppc-kanban'));
        const card = p.getByRole('article', { name: 'Job Sheet PO26.0.0008' });
        await expect(card).toContainText('Rahmat Hidayat');
        await expect(card).toContainText('Produksi Rekayasa');
        await expect(card).toContainText('Antrean Masuk');
        await expect(card.locator('time')).toHaveCount(1);
        await expect(p.getByRole('heading', { level: 2 })).toHaveText([/Antrean Masuk/, /Sedang Diproses/, /Selesai/]);

        const writes = trackWrites(p);
        const trigger = card.getByRole('button', { name: /Mulai Produksi/ });
        await trigger.focus();
        await p.keyboard.press('Enter');
        const dialog = p.getByRole('alertdialog', { name: 'Mulai Produksi?' });
        await expect(dialog).toContainText('PO26.0.0008');
        await p.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(writes).toEqual([]);
        expect(state(fx('jobSheet.pending')).status).toBe('pending');
    });
});

test.describe('ppc kanban mobile', () => {
    test.use({ storageState: storageFor('staff_ppc'), viewport: { width: 390, height: 844 }, hasTouch: true });

    test('papan bergeser horizontal di wilayahnya sendiri; halaman tidak overflow; papan fokus terlihat', async ({ page: p }) => {
        await openPage(p, page('ppc-kanban'));
        expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const board = p.getByRole('region', { name: 'Papan Kanban produksi' });
        expect(await board.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
        await board.focus();
        expect(await board.evaluate((el) => getComputedStyle(el).boxShadow !== 'none')).toBe(true);
        await p.keyboard.press('ArrowRight');
        await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
        const cut = await p.evaluate(() => [...document.querySelectorAll('article button, article a')].filter((el) => {
            const r = el.getBoundingClientRect(); const box = el.closest('article').getBoundingClientRect();
            return r.width > 0 && (r.right > box.right + 1 || r.height < 40);
        }).length);
        expect(cut).toBe(0);
    });
});

test.describe('logistik (staff)', () => {
    test.use({ storageState: storageFor('staff_logistik'), viewport: { width: 1440, height: 900 } });

    test('outbound PO: nilai yang dikirim = nilai yang diketik (identik dengan perilaku lama); validasi server tanpa menulis', async ({ page: p }) => {
        await openPage(p, page('logistik-outbound-create'));
        const writes = trackWrites(p);
        await p.locator('#amount').fill('4560000');
        await expect(p.locator('form p[aria-live] span').first()).toHaveText(/Rp\s?4\.560\.000/);
        const body = p.waitForRequest((req) => req.method() === 'POST' && /\/logistik\/outbound-pos\/\d+$/.test(req.url()));
        await p.locator('#po_number').fill('VPO26.0001');
        await p.getByRole('button', { name: 'Konfirmasi & Kirim ke Vendor' }).click();
        await p.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan PO' }).click();
        const sent = JSON.parse((await body).postData());
        expect(sent).toMatchObject({ po_number: 'VPO26.0001', amount: '4560000' });
        await expect(p.locator('#po_number-error')).toBeVisible();
        await expect(p.locator('#po_number')).toHaveAttribute('aria-invalid', 'true');
        expect(writes).toHaveLength(1);
        expect(state(fx('jobSheet.outhouseNoVendorPo')).outbound_po).toBeNull();
    });

    test('terima barang: dialog menjelaskan akibat; batal tanpa request', async ({ page: p }) => {
        await openPage(p, page('logistik-outbound-index'));
        const writes = trackWrites(p);
        await p.getByRole('button', { name: 'Konfirmasi terima barang VPO26.0001' }).click();
        const dialog = p.getByRole('alertdialog', { name: 'Konfirmasi Terima Barang' });
        await expect(dialog).toContainText('Selesai Diterima');
        await expect(dialog).toContainText('antrean Surat Jalan');
        await dialog.getByRole('button', { name: 'Batal' }).click();
        expect(writes).toEqual([]);
    });

    test('DO create: tanggal tampil id-ID, nilai terkirim yyyy-MM-dd; field terkunci tetap read-only', async ({ page: p }) => {
        await openPage(p, page('logistik-do-create'));
        await expect(p.locator('#delivery_date-value')).toHaveText(/^\d{1,2} (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}$/);
        for (const id of ['do_number', 'quantity', 'description']) await expect(p.locator(`#${id}`)).toHaveAttribute('readonly', '');
        await p.route(/\/logistik\/delivery-orders\/\d+$/, (route) => route.abort());
        const body = p.waitForRequest((req) => req.method() === 'POST' && /\/logistik\/delivery-orders\/\d+$/.test(req.url()));
        await p.getByRole('button', { name: 'Terbitkan Delivery Order' }).click();
        await p.getByRole('alertdialog').getByRole('button', { name: 'Ya, Terbitkan' }).click();
        expect(JSON.parse((await body).postData()).delivery_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(state(fx('jobSheet.completedNoDo')).delivery_order).toBeNull();
    });

    test('DO index: status "Terkirim" dari lib/status, nilai asli tetap delivered', async ({ page: p }) => {
        await openPage(p, page('logistik-do-index'));
        await expect(p.locator('[data-status="delivered"]').first()).toHaveText('Terkirim');
        await expect(p.getByRole('link', { name: 'Cetak DO DO26.0001' })).toBeVisible();
    });
});

test.describe('ketua (mode pantau)', () => {
    for (const [role, paths, forbidden, writes] of [
        ['ketua_ppc', ['/ppc/job-sheets'], /Mulai Produksi|Tandai Selesai/, [['patch', () => `/ppc/job-sheets/${fx('jobSheet.pending')}/status`, { status: 'in_progress' }, 'jobSheet.pending', 'pending']]],
        ['ketua_logistik', ['/logistik/outbound-pos', '/logistik/delivery-orders'], /Edit|Konfirmasi terima|Terbitkan|Buat DO/, [['patch', () => `/logistik/outbound-pos/${fx('outboundPo.pending')}/status`, { status: 'completed' }, null, null]]],
    ]) {
        test.describe(role, () => {
            test.use({ storageState: storageFor(role), viewport: { width: 1440, height: 900 } });

            test(`${role}: tanpa aksi tulis, backend 403, data tidak berubah`, async ({ page: p, context }) => {
                for (const path of paths) {
                    await p.goto(path, { waitUntil: 'networkidle' });
                    await expect(p.getByText('Mode Pantau').first()).toBeVisible();
                    await expect(p.getByRole('button', { name: forbidden })).toHaveCount(0);
                    await expect(p.getByRole('link', { name: forbidden })).toHaveCount(0);
                    await axeClean(p);
                }
                const xsrf = decodeURIComponent((await context.cookies()).find((c) => c.name === 'XSRF-TOKEN').value);
                for (const [method, url, data, key, expected] of writes) {
                    expect((await p.request[method](url(), { headers: { 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' }, data, maxRedirects: 0 })).status()).toBe(403);
                    if (key) expect(state(fx(key)).status).toBe(expected);
                }
                if (role === 'ketua_logistik') {
                    for (const id of ['logistik-outbound-create', 'logistik-outbound-edit', 'logistik-do-create', 'logistik-do-edit']) {
                        expect((await p.request.get(page(id).path())).status(), id).toBe(403);
                    }
                    expect(state(fx('jobSheet.inProgress')).status).toBe('in_progress');
                }
                expect((await p.request.get('/dpb/inquiries')).status()).toBe(403);
            });
        });
    }
});

for (const [role, ids] of [['staff_ppc', PPC], ['staff_logistik', LOG]]) {
    for (const id of ids) {
        for (const width of WIDTHS) {
            test.describe(`${id} @ ${width}`, () => {
                test.use({ storageState: storageFor(role), viewport: { width, height: 900 } });

                test(`${id} @ ${width}px: tanpa overflow halaman, aksi utama ≥ 40 px`, async ({ page: p }) => {
                    await openPage(p, page(id));
                    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
                    const issues = await p.evaluate(() => [...document.querySelectorAll('main button, main a[class*="inline-flex"]')]
                        .filter((el) => el.offsetParent !== null && !el.closest('table') && !el.closest('[role="radiogroup"]') && !el.closest('[role="search"]') && !el.closest('[role="region"]'))
                        .map((el) => ({ el, r: el.getBoundingClientRect() }))
                        .filter(({ r }) => r.width > 0 && (r.height < 40 || r.right > innerWidth + 1))
                        .map(({ el, r }) => `${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`));
                    expect(issues).toEqual([]);
                });
            });
        }
    }
}
