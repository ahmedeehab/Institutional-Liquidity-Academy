import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** The Price Action Library against the production build: index, concept pages, lookalike comparisons, navigation. */

test('price action index lists 37 concepts in four families and filters them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/price-action/');
  await expect(page.getByRole('heading', { level: 1, name: 'Price Action Library' })).toBeVisible();
  await expect(page.getByText('37 concepts', { exact: true })).toBeVisible();
  for (const family of ['Market structure', 'Candle behavior', 'Price delivery array', 'Price pattern'])
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${family}`) })).toBeVisible();

  await page.getByRole('group', { name: 'Family' }).getByRole('button', { name: 'Price pattern' }).click();
  await expect(page.getByText('7 of 37 concepts', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Search the library').fill('QML');
  await expect(page.getByRole('link', { name: /Quasimodo \(QM\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a price action concept sits under its library and draws its pattern', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/head-and-shoulders/');
  await expect(page.getByRole('heading', { level: 1, name: 'Head and Shoulders' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Price pattern' })).toHaveAttribute('href', '/price-action/');
  if (!isMobile) {
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'Price action library' })).toBeVisible();
  }

  await page.goto('/concepts/head-and-shoulders/examples/');
  await expect(page.getByRole('img', { name: /Head and Shoulders: Clean example/ })).toBeVisible();
  await expect(page.getByText(/All \d+ steps/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('QA passed')).toBeVisible();
  expect(errors).toEqual([]);
});

test('lookalike comparisons: on the compare page, their own page and the concept tab', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/compare/');
  await expect(page.getByRole('heading', { name: 'Lookalikes', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /^Triangles vs Wedges/ }).click();
  await expect(page).toHaveURL(/\/compare\/triangles-vs-wedges\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Triangles vs Wedges' })).toBeVisible();
  await expect(page.getByText('A flat side breaks; a sloped pair sweeps.')).toBeVisible();
  await expect(page.getByText('Failure conditions').first()).toBeVisible();
  await expect(page.getByText('Throw-over that holds.').first()).toBeVisible();

  await page.goto('/concepts/triangles/compare/');
  await expect(page.getByRole('heading', { name: 'Lookalike: Wedges' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lookalike: Flags and Pennants' })).toBeVisible();
  await expect(page.getByText('Compared by class')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the navigation leads to both libraries', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is a desktop surface');
  await createProfile(page);
  await page.goto('/learn/');
  await page.getByRole('link', { name: 'Price action library' }).first().click();
  await expect(page).toHaveURL(/\/price-action\/$/);
  await page.getByRole('link', { name: 'Liquidity library' }).first().click();
  await expect(page).toHaveURL(/\/concepts\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Liquidity Library' })).toBeVisible();
});

test('a shared example link survives the first visit, and an old link says its chart may differ', async ({ page }) => {
  const errors = collectErrors(page);
  const link = '/concepts/quasimodo/examples/?archetype=trap&condition=news&seed=123';
  await page.goto(link);
  await expect(page).toHaveURL(/\/onboarding\/\?next=/);
  await page.getByLabel('Profile name').fill('Sarah');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page).toHaveURL(/\/concepts\/quasimodo\/examples\/\?archetype=trap&condition=news&seed=123/);
  await expect(page.getByRole('img', { name: /Trap example in a news-driven market/ })).toBeVisible();
  await expect(page.getByText('seed 123')).toBeVisible({ timeout: 15_000 });
  // The viewer stamps the generator version into the link; an older stamp shows a notice.
  await expect(page).toHaveURL(/gv=\d+\.\d+\.\d+/);
  await page.goto('/concepts/quasimodo/examples/?archetype=clean&condition=bull&seed=5&gv=1.5.0');
  await expect(page.getByText(/this link was made with 1\.5\.0/)).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});
