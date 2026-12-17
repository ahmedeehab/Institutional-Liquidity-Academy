import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** The Liquidity Library against the production build: index, concept tabs, examples, practice, compare, glossary. */

test('library index lists all 56 concepts and filters them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/');
  await expect(page.getByRole('heading', { level: 1, name: 'Liquidity Library' })).toBeVisible();
  await expect(page.getByText('56 concepts', { exact: true })).toBeVisible();
  await page.getByRole('group', { name: 'Classification' }).getByRole('button', { name: 'Reclaim' }).click();
  await expect(page.getByText(/^\d+ of 56 concepts$/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Liquidity Reclaims/ })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Search the library').fill('inverse');
  await expect(page.getByRole('link', { name: /Engineered Inverse Fair Value Gaps/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('examples tab generates a chart for any archetype and condition', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/liquidity-sweeps/examples/');
  await expect(page.getByRole('img', { name: /Liquidity Sweeps: Clean example/ })).toBeVisible();
  await expect(page.getByText(/All \d+ steps/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('QA passed')).toBeVisible();

  await page.getByRole('tab', { name: 'Failed' }).click();
  await expect(page).toHaveURL(/archetype=failed/);
  await expect(page.getByRole('img', { name: /Failed example/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByText(/Step 1 of \d+/)).toBeVisible();

  // A deep link opens the same cell.
  await page.goto('/concepts/liquidity-sweeps/examples/?archetype=trap&condition=news&seed=123');
  await expect(page.getByRole('img', { name: /Trap example in a news-driven market/ })).toBeVisible();
  await expect(page.getByText('seed 123')).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('every concept tab renders', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  const concept = '/concepts/false-breakouts/';
  await page.goto(concept);
  await expect(page.getByRole('heading', { level: 1, name: 'False Breakouts' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Definition' })).toBeVisible();
  for (const [tab, check] of [
    ['mechanics', 'Confirmation'],
    ['classification', 'Failure characteristics'],
    ['conditions', 'Behaviour'],
    ['mtf', 'What each timeframe does'],
    ['compare', 'Reclaim vs Breakout'],
    ['practice', 'Self-check'],
  ] as const) {
    await page.goto(`${concept}${tab}/`);
    await expect(page.getByText(check, { exact: true }).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('practice checks an answer and explains it', async ({ page }) => {
  await createProfile(page);
  await page.goto('/concepts/liquidity-reclaims/practice/');
  const first = page.getByRole('listitem').filter({ hasText: 'What separates a reclaim from a sweep?' });
  await first.getByRole('button', { name: /closes beyond the level before returning inside/ }).click();
  await first.getByRole('button', { name: 'Check' }).click();
  await expect(first.getByText('Correct')).toBeVisible();
  await expect(page.getByText('1 of 1 correct')).toBeVisible();
});

test('compare, conditions and glossary pages', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/compare/');
  await page.getByRole('link', { name: /Sweep vs Grab/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sweep vs Grab' })).toBeVisible();
  await expect(page.getByText('Failure conditions').first()).toBeVisible();

  await page.goto('/conditions/');
  await page.getByRole('link', { name: /Liquidity crisis/ }).click();
  await expect(page.getByRole('heading', { name: 'How every concept behaves here' })).toBeVisible();

  await page.goto('/glossary/');
  await page.getByLabel('Search the glossary').fill('IFVG');
  await page.getByRole('link', { name: /Inverse fair value gap/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Inverse fair value gap/ })).toBeVisible();
  expect(errors).toEqual([]);
});
