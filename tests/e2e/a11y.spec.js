import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { PAGES } from './support/pages.mjs';
import { openPage, storageFor } from './support/stabilize.mjs';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const page = (id) => PAGES.find((def) => def.id === id);

const summarize = (violations) => violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× — ${v.nodes[0]?.target.join(' ')}`);

/** New design-system surfaces must have zero WCAG 2.2 AA violations. */
const STRICT = [
    ['design-system', 'staff_dpb'],
    ['finance-invoices-index', 'staff_finance'],
    ['finance-invoices-index-ketua', 'ketua_finance'],
];

for (const [id, role] of STRICT) {
    test.describe(`axe ${id}`, () => {
        test.use({ storageState: storageFor(role) });

        test(`${id} tanpa pelanggaran WCAG 2.2 AA (komponen baru)`, async ({ page: browserPage }) => {
            await openPage(browserPage, page(id));
            const results = await new AxeBuilder({ page: browserPage })
                .withTags(WCAG)
                .include('main')
                .analyze();
            expect(summarize(results.violations)).toEqual([]);
        });
    });
}

test.describe('axe dialog terbuka', () => {
    test.use({ storageState: storageFor('staff_dpb') });

    test('ConfirmDialog & SegmentedFilter lolos axe saat aktif', async ({ page: browserPage }) => {
        await openPage(browserPage, page('design-system'));
        await browserPage.getByRole('button', { name: 'Konfirmasi berbahaya' }).click();
        await expect(browserPage.getByRole('alertdialog')).toBeVisible();
        const results = await new AxeBuilder({ page: browserPage }).withTags(WCAG).include('[role="alertdialog"]').analyze();
        expect(summarize(results.violations)).toEqual([]);
    });
});

/**
 * Report-only scan of every other page (not yet migrated): records the
 * pre-existing debt for Fase 3+, never fails the build.
 */
test.describe('laporan aksesibilitas halaman lama', () => {
    test('pindai seluruh halaman (laporan saja)', async ({ browser }, testInfo) => {
        test.setTimeout(600_000);
        const report = [];
        for (const def of PAGES.filter((p) => !p.state && !p.print && !STRICT.some(([id]) => id === p.id))) {
            const context = await browser.newContext({ storageState: storageFor(def.role), viewport: { width: 1440, height: 900 } });
            const browserPage = await context.newPage();
            await openPage(browserPage, def);
            const results = await new AxeBuilder({ page: browserPage }).withTags(WCAG).analyze();
            report.push({ page: def.id, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) });
            await context.close();
        }
        const file = testInfo.outputPath('a11y-report.json');
        fs.writeFileSync(file, JSON.stringify(report, null, 2));
        await testInfo.attach('a11y-report', { path: file, contentType: 'application/json' });
    });
});
