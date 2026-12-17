import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

test('first run sends the user to onboarding, then into the app', async ({ page }) => {
  const errors = collectErrors(page);
  // The preview server sends the production Content-Security-Policy (serve.json); nothing may break it.
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });

  await createProfile(page);
  await page.goto('/learn/');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('navigates the curriculum down to a lesson and back', async ({ page }) => {
  await createProfile(page);
  await page.goto('/learn/');
  await page
    .getByRole('link', { name: /Market Mechanics and Structure/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Market Mechanics and Structure' })).toBeVisible();
  await page.getByRole('link', { name: /Orientation/ }).click();
  await page.getByRole('link', { name: /How the academy works/ }).click();
  await expect(page.getByRole('heading', { name: 'How the academy works' }).first()).toBeVisible();
  await page.getByRole('link', { name: /Exit to Orientation/ }).click();
  await expect(page).toHaveURL(/\/learn\/market-mechanics-and-structure\/orientation\/$/);
});

test('keeps the chosen theme across reloads without a flash', async ({ page }) => {
  await createProfile(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByPlaceholder(/Search pages/).fill('light theme');
  await page.getByRole('option', { name: 'Use light theme' }).click();
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

  // Record the theme when the HTML has been parsed, before React hydrates: the pre-paint script
  // must already have applied it.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { themeAtParse?: string }).themeAtParse = document.documentElement.dataset.theme;
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { themeAtParse?: string }).themeAtParse)).toBe('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('command palette jumps to a concept', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard shortcut test runs on desktop');
  await createProfile(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByPlaceholder(/Search pages/).fill('liquidity sweeps');
  await page
    .getByRole('option', { name: /Liquidity Sweeps/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/concepts\/liquidity-sweeps\/$/);
  await expect(page.getByRole('navigation', { name: 'Concept sections' })).toBeVisible();
});

test('reads ?id= on static client routes', async ({ page }) => {
  await createProfile(page);
  await page.goto('/journal/entry/?id=new');
  await expect(page.getByRole('heading', { level: 1, name: 'New journal entry' })).toBeVisible();
});

test('works offline after the first visit', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Offline check runs once');
  await createProfile(page);
  // The first install claims this page; that is not an update, so no reload prompt may appear.
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 20_000 })
    .toBe(true);
  await page.waitForTimeout(300);
  await expect(page.getByText(/updated in another tab|new version of the academy/)).toHaveCount(0);

  await context.setOffline(true);
  await page.goto('/learn/');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  await page.goto('/concepts/engineered-breakers/practice/');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await context.setOffline(false);
});

test('backs up, deletes everything and restores from the data page', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'Backup round trip runs once');
  await createProfile(page, 'Sarah');
  await page.goto('/settings/data/');
  await expect(page.getByRole('heading', { level: 1, name: 'Data and storage' })).toBeVisible();

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/^ila-backup-[\d-]+\.ila-backup$/);
  const backupPath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(backupPath);
  await expect(page.locator('p', { hasText: 'Last backup:' })).toContainText('just now');

  await page.getByRole('button', { name: 'Delete all data…' }).click();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page).toHaveURL(/\/onboarding\/$/);

  await page.getByLabel('Profile name').fill('Temp');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();

  await page.goto('/settings/data/');
  // The storage meter renders after the page has loaded the device's storage estimate.
  await expect(page.getByRole('progressbar', { name: 'Share of the storage quota in use' })).toBeVisible();
  await page.getByLabel('Backup file').setInputFiles(backupPath);
  await expect(page.getByText('Sarah', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByText(/^Restored \d+ records$/)).toBeVisible();

  // The restored profile is back next to the new one.
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByPlaceholder(/Search pages/).fill('sarah');
  await expect(page.getByRole('option', { name: 'Switch to Sarah' })).toBeVisible();
});
