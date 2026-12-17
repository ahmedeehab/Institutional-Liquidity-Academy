import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** The Entry Models library against the production build: index, model cards, examples, lookalikes, navigation. */

test('entry models index lists 22 models in four families and filters them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/entry-models/');
  await expect(page.getByRole('heading', { level: 1, name: 'Entry Models' })).toBeVisible();
  await expect(page.getByText('22 concepts', { exact: true })).toBeVisible();
  for (const family of ['Core ICT models', 'PD array entries', 'Time and session models', 'Reversal and continuation'])
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${family}`) })).toBeVisible();

  await page.getByRole('group', { name: 'Family' }).getByRole('button', { name: 'Session model' }).click();
  await expect(page.getByText('5 of 22 concepts', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Search the library').fill('unicorn');
  await expect(page.getByRole('link', { name: /Unicorn Model/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('an entry model shows its model card and draws its unicorn', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/unicorn-model/');
  await expect(page.getByRole('heading', { level: 1, name: 'Unicorn Model' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Core ICT model' })).toHaveAttribute('href', '/entry-models/');
  if (!isMobile) {
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'Entry models' })).toBeVisible();
  }
  await expect(page.getByText('Model card', { exact: true })).toBeVisible();
  await expect(page.getByText('Limit order in the zone')).toBeVisible();
  await expect(page.getByText('2 to 5 R')).toBeVisible();

  await page.goto('/concepts/unicorn-model/examples/');
  await expect(page.getByRole('img', { name: /Unicorn Model: Clean example/ })).toBeVisible();
  await expect(page.getByText(/All \d+ steps/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('QA passed')).toBeVisible();
  await expect(page.getByText(/a fair value gap overlap/).first()).toBeAttached();
  expect(errors).toEqual([]);
});

test('entry model lookalikes: on the compare page and their own page', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/compare/');
  await expect(page.getByRole('heading', { name: 'Core ICT models' })).toBeVisible();
  await page.getByRole('link', { name: /^ICT 2022 Model vs Silver Bullet/ }).click();
  await expect(page).toHaveURL(/\/compare\/ict-2022-model-vs-silver-bullet\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ICT 2022 Model vs Silver Bullet' })).toBeVisible();
  await expect(page.getByText('Check the clock first.')).toBeVisible();

  await page.goto('/concepts/silver-bullet/compare/');
  await expect(page.getByRole('heading', { name: 'Lookalike: ICT 2022 Model' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the navigation leads to the entry models library', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is a desktop surface');
  await createProfile(page);
  await page.goto('/learn/');
  await page.getByRole('link', { name: 'Entry models' }).first().click();
  await expect(page).toHaveURL(/\/entry-models\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Entry Models' })).toBeVisible();
});
