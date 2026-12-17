import { expect, type Page } from '@playwright/test';

/** First run: onboarding from the home page, then back on the dashboard with a profile. */
export async function createProfile(page: Page, name = 'Sarah') {
  await page.goto('/');
  await expect(page).toHaveURL(/\/onboarding\/$/);
  await page.getByLabel('Profile name').fill(name);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
}

/** Collects uncaught page errors and console errors; a test ends with `expect(errors).toEqual([])`. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}
