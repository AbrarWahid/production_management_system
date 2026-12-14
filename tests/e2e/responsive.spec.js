import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { expandInnerScroll, openPage, settle, storageFor } from './support/stabilize.mjs';

const VIEWPORTS = { mobile: { width: 390, height: 844 }, tablet: { width: 768, height: 1024 }, laptop: { width: 1024, height: 768 }, desktop: { width: 1440, height: 900 } };
const TARGETS = [['design-system', 'staff_dpb'], ['finance-invoices-index', 'staff_finance']];

for (const [id, role] of TARGETS) {
    const def = PAGES.find((p) => p.id === id);

    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        test.describe(`${id} @ ${name}`, () => {
            test.use({ storageState: storageFor(role), viewport });

            test(`${id} @ ${name}: tanpa overflow horizontal, target sentuh layak`, async ({ page }) => {
                await openPage(page, def);
                await settle(page);

                expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

                const smallTargets = await page.evaluate(() => [...document.querySelectorAll('main button, main a, main input, main [role="radio"]')]
                    .filter((el) => el.offsetParent !== null)
                    .map((el) => ({ el, r: el.getBoundingClientRect() }))
                    .filter(({ r }) => r.width > 0 && (r.width < 24 || r.height < 24))
                    .map(({ el, r }) => `${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`));
                expect(smallTargets, 'WCAG 2.5.8 target minimal 24×24 px').toEqual([]);

                if (name === 'tablet') {
                    const restore = await expandInnerScroll(page);
                    await expect(page).toHaveScreenshot(`responsive/${id}-tablet.png`, { fullPage: true });
                    await restore();
                }
            });
        });
    }
}
