import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { openPage, storageFor, watchPage } from './support/stabilize.mjs';

/**
 * Official documents (Quotation, Job Sheet, DO, Invoice, Kuitansi) must keep their
 * exact format through the redesign: zero pixel tolerance, on screen and in print media.
 */
const STRICT = { maxDiffPixels: 0, maxDiffPixelRatio: 0 };

for (const def of PAGES.filter((p) => p.print)) {
    test.describe(`dokumen ${def.id}`, () => {
        test.use({ storageState: storageFor(def.role) });

        test(`${def.id} tidak berubah (layar & cetak)`, async ({ page }) => {
            const problems = watchPage(page);
            await openPage(page, def);

            await expect(page).toHaveScreenshot(`${def.id}.screen.png`, { ...STRICT, fullPage: true });

            await page.emulateMedia({ media: 'print' });
            await expect(page).toHaveScreenshot(`${def.id}.print.png`, { ...STRICT, fullPage: true });

            expect(problems).toEqual([]);
        });
    });
}
