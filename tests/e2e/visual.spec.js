import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { applyState, expandInnerScroll, openPage, settle, storageFor } from './support/stabilize.mjs';

const byRole = Object.groupBy(PAGES.filter((def) => !def.print), (def) => def.role ?? 'guest');

for (const [role, defs] of Object.entries(byRole)) {
    test.describe(`visual ${role}`, () => {
        test.use({ storageState: storageFor(role === 'guest' ? null : role) });

        for (const def of defs) {
            test(`${def.flow} · ${def.id}`, async ({ page }, testInfo) => {
                test.skip(testInfo.project.name === 'mobile' && !def.mobile, 'baseline mobile hanya untuk halaman representatif');

                await openPage(page, def);
                await settle(page);

                if (def.state) {
                    await applyState(page, def.state);
                }

                const restore = def.viewportOnly ? async () => {} : await expandInnerScroll(page);
                await expect(page).toHaveScreenshot(`${def.flow}/${def.id}.png`, { fullPage: !def.viewportOnly });
                await restore();
            });
        }
    });
}
