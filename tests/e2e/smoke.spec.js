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

test.describe('regresi bug', () => {
    test.use({ storageState: storageFor('staff_ppc') });

    test('kartu Kanban PPC menampilkan customer dan proyek', async ({ page }) => {
        await openPage(page, PAGES.find((def) => def.id === 'ppc-kanban'));
        const card = page.locator('div.bg-white', { hasText: 'PO26.0.0008' }).last();
        await expect(card).toContainText('Rahmat Hidayat');
        await expect(card).toContainText('Produksi Rekayasa');
    });
});
