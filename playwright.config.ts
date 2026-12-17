import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (`npm run build`), served statically, so the
 * service worker and offline behaviour are exercised exactly as users get them.
 *
 *   npm run build && npm run test:e2e
 *
 * Set PLAYWRIGHT_CHANNEL=chrome to use an installed Google Chrome instead of Playwright's Chromium.
 */
const PORT = 3100;
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: `npx serve out --listen ${PORT} --no-port-switching --no-request-logging --config ../serve.json`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
