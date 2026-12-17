import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * Progress tracking against the production build: a concept opened and a self-check question answered are recorded,
 * the tracker unlocks the first achievements, and the progress page shows them with the quiz history, the concept's
 * level and the weekly view, where the daily goal is changed; home and the profile page show the same record.
 */

test('learning is recorded and shown on the progress page, home and the profile', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByTestId('today-streak')).toHaveText('0-day streak');

  await page.goto('/concepts/liquidity-reclaims/practice/');
  const first = page.getByRole('listitem').filter({ hasText: 'What separates a reclaim from a sweep?' });
  await first.getByRole('button', { name: /closes beyond the level before returning inside/ }).click();
  await first.getByRole('button', { name: 'Check' }).click();
  await expect(first.getByText('Correct')).toBeVisible();

  // The view and the answer unlock the first two achievements (the tracker runs in the background).
  await page.goto('/progress/?view=achievements');
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  await expect(page.getByTestId('achievement-count')).toHaveText(/^2 of 35 unlocked/, { timeout: 30_000 });
  const learning = page.getByRole('region', { name: 'Learning' });
  await expect(learning.getByText('First steps')).toBeVisible();
  await expect(learning.getByText(/^Unlocked /).first()).toBeVisible();

  await page.getByRole('tab', { name: 'Quizzes' }).click();
  await expect(page).toHaveURL(/view=practice/);
  await expect(page.getByText('Liquidity Reclaims: self-check')).toBeVisible();
  await expect(page.getByText(/In progress/)).toBeVisible();

  await page.getByRole('tab', { name: 'Mastery' }).click();
  await page.getByRole('textbox', { name: 'Find a concept' }).fill('Liquidity Reclaims');
  const row = page.getByRole('row').filter({ hasText: 'Liquidity Reclaims' });
  await expect(row.getByText('Practising')).toBeVisible();
  await expect(row.getByText('1/1')).toBeVisible();

  await page.getByRole('tab', { name: 'Weekly & monthly' }).click();
  await expect(page.getByRole('heading', { name: /^Week \d+:/ })).toBeVisible();
  await page.getByRole('combobox', { name: 'Daily goal' }).click();
  await page.getByRole('option', { name: '45 minutes' }).click();
  await expect(page.getByText('Daily goal set to 45 minutes')).toBeVisible();

  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByText(/to your 45-minute goal/)).toBeVisible();
  await expect(page.getByRole('img', { name: /^Domain mastery:/ })).toBeVisible();

  await page.goto('/profile/');
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sarah' })).toBeVisible();
  await expect(page.getByText('2 / 35')).toBeVisible();

  await page.goto('/');
  await expect(page.getByText('Goal 45 minutes a day')).toBeVisible();
  expect(errors).toEqual([]);
});
