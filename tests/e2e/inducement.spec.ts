import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** The Inducement Library against the production build: index, concept pages, decoys and POIs, lookalikes, navigation. */

test('inducement index lists 23 concepts in four families and filters them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/inducement/');
  await expect(page.getByRole('heading', { level: 1, name: 'Inducement Library' })).toBeVisible();
  await expect(page.getByText('23 concepts', { exact: true })).toBeVisible();
  for (const family of ['Structural inducement', 'Liquidity pools as inducement', 'Points of interest', 'Trader traps'])
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${family}`) })).toBeVisible();

  await page.getByRole('group', { name: 'Family' }).getByRole('button', { name: 'POI inducement' }).click();
  await expect(page.getByText('5 of 23 concepts', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Search the library').fill('IDM');
  await expect(page.getByRole('link', { name: /Inducement \(IDM\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('an inducement concept sits under its library and draws its decoy', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/extreme-poi/');
  await expect(page.getByRole('heading', { level: 1, name: 'Extreme POI' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'POI inducement' })).toHaveAttribute('href', '/inducement/');
  if (!isMobile) {
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'Inducement library' })).toBeVisible();
  }

  await page.goto('/concepts/extreme-poi/examples/');
  await expect(page.getByRole('img', { name: /Extreme POI: Clean example/ })).toBeVisible();
  await expect(page.getByText(/All \d+ steps/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('QA passed')).toBeVisible();
  await expect(page.getByText(/a decoy/).first()).toBeAttached();
  expect(errors).toEqual([]);
});

test('inducement lookalikes: on the compare page and their own page', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/compare/');
  await expect(page.getByRole('heading', { name: 'Points of interest and decoys' })).toBeVisible();
  await page.getByRole('link', { name: /^Decisional POI vs Extreme POI/ }).click();
  await expect(page).toHaveURL(/\/compare\/decisional-poi-vs-extreme-poi\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Decisional POI vs Extreme POI' })).toBeVisible();
  await expect(page.getByText('Displacement from the first zone decides which one you trade.')).toBeVisible();

  await page.goto('/concepts/decisional-poi/compare/');
  await expect(page.getByRole('heading', { name: 'Lookalike: Extreme POI' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the navigation leads to the inducement library', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is a desktop surface');
  await createProfile(page);
  await page.goto('/learn/');
  await page.getByRole('link', { name: 'Inducement library' }).first().click();
  await expect(page).toHaveURL(/\/inducement\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Inducement Library' })).toBeVisible();
});
