import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * v1.0 against the production build: the sixth library and its concepts, the study guide of a concept page, a daily
 * quiz to its result, a flashcard review, search, a lesson marked complete, the settings and the Chart Lab.
 */

test('the sessions library lists its fourteen concepts and a concept page carries the study guide', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/sessions/');
  await expect(page.getByRole('heading', { level: 1, name: 'Sessions, SMT and Timeframes' })).toBeVisible();
  await expect(page.getByText('14 concepts', { exact: true })).toBeVisible();
  await page.goto('/concepts/judas-swing/');
  await expect(page.getByRole('heading', { name: 'Institutional objective' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Smart money narrative' })).toBeVisible();
  const study = page.getByRole('region', { name: 'Ten ways to study it' });
  for (const label of [
    'Bullish example',
    'Bearish example',
    'Failed example',
    'Trap example',
    'Risk management example',
  ])
    await expect(study.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Real-market example' })).toBeVisible();
  const risk = page.getByRole('region', { name: 'Risk management example' });
  await expect(risk.getByText('Position size')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a daily quiz is answered to its result, and a flashcard is reviewed', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/practice/quizzes/play/?id=daily');
  await expect(page.getByText('Question 1 of 10')).toBeVisible({ timeout: 30_000 });
  const firstAnswer = page
    .getByRole('radio')
    .or(page.getByRole('checkbox'))
    .or(page.getByRole('button', { name: 'True' }));
  await firstAnswer.first().click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByText(/^(Correct|Not quite)$/)).toBeVisible();
  await page.getByRole('button', { name: 'End quiz' }).click();
  await expect(page).toHaveURL(/\/practice\/quizzes\/result\/\?attempt=/, { timeout: 30_000 });
  await expect(page.getByText(/^Daily quiz, /)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Review every question' })).toBeVisible();

  await page.goto('/practice/flashcards/');
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
  await page.goto('/practice/flashcards/review/?deck=library:sessions');
  await page.getByRole('button', { name: /Show answer/ }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByText(/^1 reviewed/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('search finds concepts and terms, and a lesson can be completed', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/search/?q=change%20in%20state%20of%20delivery');
  const concepts = page.getByRole('region', { name: 'Concepts' });
  await expect(concepts.getByRole('link', { name: /Change in State of Delivery/ }).first()).toBeVisible({
    timeout: 30_000,
  });

  await page.goto('/learn/time-sessions-and-delivery-models/core-ict-models/cisd/');
  await expect(page.getByRole('heading', { name: 'Change in State of Delivery (CISD)' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Checkpoint' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark lesson complete' }).click();
  await expect(page.getByText('Lesson completed')).toBeVisible();
  await page.goto('/learn/time-sessions-and-delivery-models/core-ict-models/');
  await expect(page.getByText(/^1 of 7 done$/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('settings save a preference and the Chart Lab draws any concept', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/settings/');
  await page.getByRole('combobox', { name: 'Daily goal' }).click();
  await page.getByRole('option', { name: '30 minutes' }).click();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Daily goal' })).toHaveText('30 minutes');

  await page.goto('/chart/?concept=smt-divergence');
  await expect(page.getByRole('combobox', { name: 'Concept' })).toHaveText('SMT Divergence');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
