import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** The A+ Trade Models library against the production build: index, grading card, scorecard, practice, checklist. */

test('A+ models index lists 20 models in four families and filters them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/a-plus-models/');
  await expect(page.getByRole('heading', { level: 1, name: 'A+ Trade Models' })).toBeVisible();
  await expect(page.getByText('20 concepts', { exact: true })).toBeVisible();
  for (const family of [
    'Higher-timeframe reversals',
    'Trend continuations',
    'Killzone and time models',
    'Confluence stacks',
  ])
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${family}`) })).toBeVisible();

  await page.getByRole('group', { name: 'Family' }).getByRole('button', { name: 'Killzone model' }).click();
  await expect(page.getByText('5 of 20 concepts', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Search the library').fill('silver');
  await expect(page.getByRole('link', { name: /A\+ Silver Bullet/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Pre-trade checklist/ })).toHaveAttribute(
    'href',
    '/a-plus-models/checklist/',
  );
  expect(errors).toEqual([]);
});

test('an A+ model names what makes it A+, and grades its examples', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/a-plus-silver-bullet/');
  await expect(page.getByRole('heading', { level: 1, name: 'A+ Silver Bullet' })).toBeVisible();
  if (!isMobile) {
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'A+ trade models' })).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'What makes it A+' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Silver Bullet', exact: true })).toHaveAttribute(
    'href',
    '/concepts/silver-bullet/',
  );
  await expect(page.getByText('AM silver bullet', { exact: true })).toBeVisible();

  await page.goto('/concepts/a-plus-silver-bullet/examples/');
  const card = page.getByRole('region', { name: 'Setup grade' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByTitle('Grade A+')).toBeVisible();
  await expect(card.getByText('Every gate met')).toBeVisible();
  await expect(card.getByRole('listitem')).toHaveCount(12);

  await page.goto('/concepts/a-plus-silver-bullet/examples/?archetype=trap');
  await expect(card.getByTitle('Grade B')).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText('Gate missed: Takes liquidity in a killzone', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('practice asks for the grade of a setup and explains it factor by factor', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/a-plus-silver-bullet/practice/');
  const question = page
    .getByRole('listitem')
    .filter({ hasText: 'This model also needs its take in the AM silver bullet.' });
  await expect(question.getByRole('img').first()).toBeVisible({ timeout: 15_000 });
  await question.getByRole('group', { name: 'Grade' }).getByRole('button', { name: 'B', exact: true }).click();
  await question.getByRole('button', { name: 'Check' }).click();
  await expect(question.getByText('Correct')).toBeVisible();
  await expect(question.getByText(/outside the model’s window \(AM silver bullet\)/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the pre-trade checklist grades a setup as it is ticked', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/a-plus-models/checklist/');
  await expect(page.getByRole('heading', { level: 1, name: 'Pre-trade checklist' })).toBeVisible();
  const summary = page.getByRole('complementary', { name: 'Your grade' });
  await expect(summary.getByTitle('Grade C: no trade')).toBeVisible();
  for (const factor of [
    'Trades with the daily bias',
    'Aims at a real draw',
    'Takes liquidity in a killzone',
    'Takes meaningful liquidity',
    'Displacement confirms the turn',
    'Enters in discount (premium for shorts)',
    'Pays at least 2 R',
    'Clears the inducement first',
    'Two reasons at the entry',
    'Pays 3 R or more',
  ])
    await page.getByRole('checkbox', { name: factor }).check();
  await expect(summary.getByTitle('Grade A+')).toBeVisible();
  await expect(summary.getByText('11 of 13 points')).toBeVisible();

  await page.getByLabel('Grading for').selectOption({ label: 'A+ Unicorn with SMT' });
  await expect(summary.getByTitle('Grade B')).toBeVisible();
  await expect(summary.getByText('SMT confirms the take')).toBeVisible();
  await page.getByRole('checkbox', { name: 'SMT confirms the take' }).check();
  await expect(summary.getByTitle('Grade A+')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the navigation leads to the A+ library', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is a desktop surface');
  await createProfile(page);
  await page.goto('/learn/');
  await page.getByRole('link', { name: 'A+ trade models' }).first().click();
  await expect(page).toHaveURL(/\/a-plus-models\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'A+ Trade Models' })).toBeVisible();
});
