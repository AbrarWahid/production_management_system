import { expect, test } from '@playwright/test';
import { openPage, storageFor } from './support/stabilize.mjs';
import { PAGES } from './support/pages.mjs';

/**
 * Final Phase 8 checks. Zoom is emulated per WCAG 1.4.10: 400% of a 1280px window = 320 CSS px,
 * 200% = 640 CSS px. Touch uses Chromium touch emulation, not a physical device.
 */
const KEY_PAGES = ['landing', 'customer-dashboard', 'customer-inquiries-create', 'customer-quotations-show-pending', 'customer-invoices',
    'dpb-inquiries-show', 'dpb-quotations-create', 'ppc-kanban', 'logistik-do-create', 'finance-invoices-create', 'finance-receipts-index'];
const page = (id) => PAGES.find((def) => def.id === id);

/** Elements that may scroll horizontally on their own (data tables, Kanban board, filter rails). */
const SCROLLERS = 'table, [role="region"][aria-label*="Kanban"], [role="radiogroup"]';

async function reflowIssues(p) {
    return p.evaluate((scrollers) => {
        const vw = document.documentElement.clientWidth;
        const pageOverflow = document.documentElement.scrollWidth > vw + 1;
        const clipped = [...document.querySelectorAll('main button, main a, main input, main textarea, main h1')]
            .filter((el) => el.offsetParent !== null && !el.closest(scrollers) && !el.closest('[class*="overflow-x-auto"]'))
            .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > vw + 1 || r.left < -1); })
            .map((el) => `${el.tagName}:${(el.getAttribute('aria-label') || el.textContent || el.name || '').trim().slice(0, 25)}`);
        return { pageOverflow, clipped: clipped.slice(0, 5) };
    }, SCROLLERS);
}

for (const id of KEY_PAGES) {
    for (const [label, width, height] of [['zoom 400% (320px)', 320, 640], ['zoom 200% (640px)', 640, 800], ['landscape 844×390', 844, 390]]) {
        test.describe(`${id} ${label}`, () => {
            test.use({ storageState: (page(id).role ? storageFor(page(id).role) : { cookies: [], origins: [] }), viewport: { width, height } });

            test(`${id} · ${label}: konten reflow tanpa scroll horizontal halaman`, async ({ page: p }) => {
                await openPage(p, page(id));
                expect(await reflowIssues(p)).toEqual({ pageOverflow: false, clipped: [] });
            });
        });
    }
}

for (const id of ['customer-invoices', 'ppc-kanban', 'finance-receipts-index', 'customer-quotations-show-pending']) {
    test.describe(`${id} touch`, () => {
        test.use({ storageState: (page(id).role ? storageFor(page(id).role) : { cookies: [], origins: [] }), viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

        test(`${id}: target sentuh ≥ 24 px (WCAG 2.5.8) dan seluruh kontrol ≥ 40 px pada pointer kasar`, async ({ page: p }) => {
            await openPage(p, page(id));
            const sizes = await p.evaluate(() => [...document.querySelectorAll('main button, main a[class*="inline-flex"], header button')]
                .filter((el) => el.offsetParent !== null)
                .map((el) => { const r = el.getBoundingClientRect(); return { name: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 25), w: Math.round(r.width), h: Math.round(r.height) }; }));
            expect(sizes.filter((s) => s.w < 24 || s.h < 24)).toEqual([]);
            expect(sizes.filter((s) => s.h < 40)).toEqual([]);
        });
    });
}

test.describe('reduced motion', () => {
    test.use({ storageState: storageFor('customer'), viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });

    for (const id of ['landing', 'customer-dashboard', 'customer-quotations-index']) {
        test(`${id}: tidak ada animasi/transisi panjang saat prefers-reduced-motion`, async ({ page: p }) => {
            await openPage(p, page(id));
            const long = await p.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
                const cs = getComputedStyle(el);
                const max = (v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.includes('ms') ? 1 : 1000)));
                return (cs.animationName !== 'none' && max(cs.animationDuration) > 10 && cs.animationIterationCount === 'infinite') || el.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity);
            }).length);
            expect(long).toBe(0);
        });
    }
});

test.describe('keyboard-only', () => {
    test.use({ storageState: storageFor('staff_finance'), viewport: { width: 1280, height: 900 } });

    test('skip link pertama, fokus terlihat, urutan fokus mengikuti urutan visual', async ({ page: p }) => {
        await openPage(p, page('finance-receipts-index'));
        await p.keyboard.press('Tab');
        await expect(p.locator(':focus')).toHaveText(/Lewati ke konten/i);
        await p.keyboard.press('Enter');
        const positions = [];
        const inMainCount = await p.evaluate(() => [...document.querySelectorAll('main a[href], main button:not([disabled]), main input, main [tabindex="0"]')].filter((el) => el.offsetParent !== null && el.tabIndex >= 0).length);
        for (let i = 0; i < Math.min(12, inMainCount); i++) {
            await p.keyboard.press('Tab');
            await p.waitForTimeout(300);
            const info = await p.evaluate(() => {
                const el = document.activeElement; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
                return { tag: el.tagName + ':' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20), inMain: !!el.closest('main'), top: Math.round(r.top + scrollY), visible: cs.outlineStyle !== 'none' || /\d+px \d+px \d+px [1-9]/.test(cs.boxShadow) };
            });
            positions.push(info);
        }
        expect(positions.every((x) => x.inMain), JSON.stringify(positions)).toBe(true);
        expect(positions.filter((x) => !x.visible).map((x) => x.tag), 'fokus tidak terlihat').toEqual([]);
        const tops = positions.map((x) => x.top);
        expect(tops.every((t, i) => i === 0 || t >= tops[i - 1] - 80), JSON.stringify(positions)).toBe(true);
    });
});
