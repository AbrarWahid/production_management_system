import { defineConfig } from '@playwright/test';
import { BASE_URL, E2E_ENV, PORT } from './tests/e2e/support/env.mjs';

const desktop = { viewport: { width: 1440, height: 900 } };
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };

export default defineConfig({
    testDir: './tests/e2e',
    snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
    outputDir: './test-results',
    globalSetup: './tests/e2e/support/global-setup.mjs',
    fullyParallel: true,
    workers: 4,
    retries: 0,
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
    timeout: 60_000,
    expect: {
        toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixelRatio: 0.002 },
    },
    use: {
        baseURL: BASE_URL,
        locale: 'id-ID',
        timezoneId: 'Asia/Jakarta',
        colorScheme: 'light',
        trace: 'retain-on-failure',
    },
    projects: [
        { name: 'smoke', testMatch: /smoke\.spec\.js/, use: desktop },
        { name: 'desktop', testMatch: /visual\.spec\.js/, use: desktop },
        { name: 'mobile', testMatch: /visual\.spec\.js/, use: mobile },
        { name: 'print', testMatch: /print\.spec\.js/, use: { viewport: { width: 1280, height: 1600 } } },
        { name: 'quality', testMatch: /(a11y|a11y-final|keyboard|components|responsive|shell|public|dashboard|finance|dpb|ppc-logistik|customer|profile|print-toolbar)\.spec\.js/, use: desktop },
        ...(process.env.PERF ? [{ name: 'perf', testMatch: /perf\.audit\.js/, use: desktop, workers: 1 }] : []),
        { name: 'mutation', testMatch: /mutation\.spec\.js/, use: desktop, dependencies: ['smoke', 'desktop', 'mobile', 'print', 'quality'] },
    ],
    webServer: {
        command: `php artisan serve --host=127.0.0.1 --port=${PORT} --no-reload`,
        url: `${BASE_URL}/up`,
        env: { ...process.env, ...E2E_ENV },
        reuseExistingServer: false,
        timeout: 60_000,
        stdout: 'ignore',
        stderr: 'pipe',
    },
});
