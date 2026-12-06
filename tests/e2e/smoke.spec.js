import { expect, test } from '@playwright/test';
import { PAGES } from './support/pages.mjs';
import { applyState, currentComponent, openPage, storageFor, watchPage } from './support/stabilize.mjs';

const byRole = Object.groupBy(PAGES, (def) => def.role ?? 'guest');

for (const [role, defs] of Object.entries(byRole)) {
    test.describe(`render sebagai ${role}`, () => {
        test.use({ storageState: storageFor(role === 'guest' ? null : role) });

        for (const def of defs) {
            test(`${def.id} → ${def.component}`, async ({ page }) => {
                const problems = watchPage(page);
                const response = await openPage(page, def);

                expect(response.status(), 'status HTTP').toBeLessThan(400);
                expect(await currentComponent(page), 'komponen Inertia').toBe(def.component);
                await expect(page.locator('#app')).not.toBeEmpty();

                if (def.state) {
                    await applyState(page, def.state);
                }

                expect(problems, 'error runtime / server').toEqual([]);
            });
        }
    });
}
