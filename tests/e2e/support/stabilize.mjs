import { authState } from './env.mjs';

export const FROZEN_TIME = new Date('2026-12-01T09:00:00+07:00');

export const storageFor = (role) => (role ? authState(role) : { cookies: [], origins: [] });

/** Collects uncaught errors and failed responses so a page counts as "rendered" only when it is clean. */
export function watchPage(page) {
    const problems = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('response', (response) => {
        if (response.status() >= 500) {
            problems.push(`HTTP ${response.status()} ${response.url()}`);
        }
    });
    return problems;
}

export async function openPage(page, def) {
    await page.clock.setFixedTime(FROZEN_TIME);
    const response = await page.goto(def.path(), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    return response;
}

export async function currentComponent(page) {
    return page.evaluate(() => {
        const el = document.querySelector('[data-page]');
        if (el) {
            return JSON.parse(el.getAttribute('data-page')).component;
        }
        const script = document.querySelector('script[data-page]') ?? document.querySelector('script#app-page');
        return script ? JSON.parse(script.textContent).component : null;
    });
}

/** Scrolls every scroll container to trigger in-view animations, then returns to the top. */
export async function settle(page) {
    await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const scrollers = [document.scrollingElement, ...document.querySelectorAll('*')].filter((el) => {
            if (!el) return false;
            const style = el === document.scrollingElement ? null : getComputedStyle(el);
            const scrollable = el === document.scrollingElement || /(auto|scroll)/.test(style.overflowY);
            return scrollable && el.scrollHeight > el.clientHeight + 4;
        });
        for (const el of scrollers) {
            for (let y = 0; y <= el.scrollHeight; y += Math.max(200, el.clientHeight / 2)) {
                el.scrollTop = y;
                await wait(60);
            }
            el.scrollTop = 0;
        }
        await wait(600);
        const pending = () => [...document.querySelectorAll('[style*="opacity"]')]
            .some((el) => Number(getComputedStyle(el).opacity) < 1 && el.style.opacity !== '' && Number(el.style.opacity) < 1);
        for (let t = 0; t < 50 && pending(); t++) {
            await wait(100);
        }
        await wait(400);
    });
}

/**
 * The authenticated shell scrolls inside <main> (body is h-screen), so a plain
 * fullPage screenshot would stop at the viewport. Grow the viewport to the inner
 * content height (keeps sticky bars where users see them). Headless Chromium
 * stops painting very tall viewports, so beyond MAX_VIEWPORT the inner scroll
 * container and its ancestors are un-clipped instead. Restore after capture.
 */
const MAX_VIEWPORT = 4000;

export async function expandInnerScroll(page) {
    const original = page.viewportSize();
    const extra = await page.evaluate(() => {
        const doc = document.scrollingElement;
        if (doc.scrollHeight > window.innerHeight + 1) return 0;
        let max = 0;
        for (const el of document.querySelectorAll('*')) {
            if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) {
                max = Math.max(max, el.scrollHeight - el.clientHeight);
            }
        }
        return max;
    });
    if (extra === 0) return async () => {};

    if (original.height + extra <= MAX_VIEWPORT) {
        await page.setViewportSize({ width: original.width, height: original.height + extra });
        await page.waitForTimeout(400);
        return async () => page.setViewportSize(original);
    }

    await page.evaluate(() => {
        let target = null;
        let max = 0;
        for (const el of document.querySelectorAll('body *')) {
            const overflow = el.scrollHeight - el.clientHeight;
            if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && overflow > max) {
                max = overflow;
                target = el;
            }
        }
        for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
            el.setAttribute('data-e2e-unclip', '');
        }
        const style = document.createElement('style');
        style.id = 'e2e-unclip';
        style.textContent = '[data-e2e-unclip]{height:auto!important;max-height:none!important;overflow:visible!important}';
        document.head.appendChild(style);
    });
    await page.waitForTimeout(300);
    return async () => page.evaluate(() => {
        document.getElementById('e2e-unclip')?.remove();
        document.querySelectorAll('[data-e2e-unclip]').forEach((el) => el.removeAttribute('data-e2e-unclip'));
    });
}

export async function applyState(page, state) {
    if (state === 'rfq-modal') {
        await page.getByRole('heading', { name: 'Produksi Rekayasa' }).first().click();
        await page.getByRole('heading', { name: 'Detail Kebutuhan' }).waitFor();
        await page.waitForTimeout(600);
    }
    if (state === 'ppc-start-dialog') {
        await page.getByRole('button', { name: 'Mulai Produksi' }).first().click();
        await page.getByRole('alertdialog').waitFor();
        await page.waitForTimeout(400);
    }
}
