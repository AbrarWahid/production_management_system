import { test } from '@playwright/test';
import fs from 'node:fs';
import { fx } from './support/pages.mjs';
import { storageFor } from './support/stabilize.mjs';

/**
 * Lab performance audit (opt-in: PERF=1 npx playwright test --project=perf).
 * Chromium, 4× CPU slowdown, slow-4G (150 ms RTT, 1.6 Mbps down, 750 kbps up), cache disabled,
 * 5 cold runs per page against `php artisan serve` + production build. Interaction latency is a
 * synthetic lab proxy from the Event Timing API — not field INP.
 */
const RUNS = 5;
const NET = process.env.PERF_NET !== 'off';
const OUT = `docs/redesign/evidence/phase-8/performance-${NET ? 'slow4g-cpu4x' : 'cpu4x'}.json`;
const PAGES = [
    { id: 'landing', role: null, path: () => '/', act: (p) => p.getByRole('button', { name: /Produksi Rekayasa/ }).first().click() },
    { id: 'dashboard-finance', role: 'staff_finance', path: () => '/dashboard', act: (p) => p.getByRole('link', { name: /Kuitansi/ }).first().hover() },
    { id: 'ppc-kanban', role: 'staff_ppc', path: () => '/ppc/job-sheets', act: (p) => p.getByRole('button', { name: /Mulai Produksi/ }).first().click() },
    { id: 'finance-invoices-create', role: 'staff_finance', path: () => `/finance/invoices/${fx('jobSheet.deliveredNoInvoice')}/create`, act: (p) => p.locator('#discount').fill('1000') },
    { id: 'customer-quotations-show', role: 'customer', path: () => `/quotations/${fx('quotation.pending')}`, act: (p) => p.getByRole('button', { name: 'Tolak Penawaran' }).click() },
    { id: 'customer-invoices', role: 'customer', path: () => '/customer/invoices', act: (p) => p.getByRole('radio', { name: /Lunas/ }).click() },
];

const results = {};
test.describe.configure({ mode: 'serial' });

for (const def of PAGES) {
    test.describe(def.id, () => {
        test.use({ storageState: storageFor(def.role), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

        test(`${def.id} × ${RUNS}`, async ({ page, context }) => {
            test.setTimeout(240_000);
            const runs = [];
            for (let i = 0; i < RUNS; i++) {
                const cdp = await context.newCDPSession(page);
                await cdp.send('Network.enable');
                await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
                if (NET) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                await page.addInitScript(() => {
                    window.__perf = { lcp: 0, cls: 0, longTasks: 0, longTaskMs: 0, events: [] };
                    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
                    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
                    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__perf.longTasks++; window.__perf.longTaskMs += e.duration - 50; } }).observe({ type: 'longtask', buffered: true });
                    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__perf.events.push(e.duration); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
                });
                await page.goto(def.path(), { waitUntil: 'networkidle' });
                await page.waitForTimeout(1500);
                await def.act(page).catch(() => {});
                await page.waitForTimeout(1200);
                const m = await page.evaluate(() => {
                    const res = performance.getEntriesByType('resource');
                    const nav = performance.getEntriesByType('navigation')[0];
                    const sum = (re) => res.filter((r) => re.test(r.name)).reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
                    return { ...window.__perf, js: sum(/\.js(\?|$)/), css: sum(/\.css(\?|$)/), html: nav?.transferSize ?? 0, interaction: Math.max(0, ...window.__perf.events) };
                });
                delete m.events;
                runs.push(m);
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
                await cdp.detach();
            }
            const median = (k) => { const v = runs.map((r) => r[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
            results[def.id] = Object.fromEntries(['lcp', 'cls', 'longTasks', 'longTaskMs', 'interaction', 'js', 'css', 'html'].map((k) => [k, median(k)]));
            results[def.id].runs = runs.length;
            fs.mkdirSync('docs/redesign/evidence/phase-8', { recursive: true });
            fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
            console.log('PERF', def.id, JSON.stringify(results[def.id]));
        });
    });
}
