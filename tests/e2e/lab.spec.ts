import { expect, test, type Page } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * The Learning Lab against the production build: the home and a lab's guide, a whole run played with the keyboard
 * and form fields only, a run resumed after a reload and reviewed round by round, and one round of each other lab.
 */

const chart = (page: Page) => page.getByRole('img', { name: /chart up to/ });

async function answerMap(page: Page) {
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  const price = page.getByRole('textbox', { name: 'Price' });
  await price.fill((await price.getAttribute('placeholder')) ?? '1');
  await price.press('Enter');
  await expect(page.getByText('(1)', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Check my map' }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toBeVisible();
}

test('the lab home lists five labs, and a guide starts a run from a concept', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/learn/');
  await page
    .getByRole('link', { name: /^Learning lab/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/lab\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Learning lab' })).toBeVisible();
  for (const lab of ['Map the liquidity', 'Read the take', 'Call the draw', 'Plan the trade', 'Grade the setup'])
    await expect(page.getByRole('link', { name: lab, exact: true })).toBeVisible();
  await expect(page.getByText('Your runs will appear here')).toBeVisible();

  // A concept's practice tab links to the labs it supports, with the concept preselected.
  await page.goto('/concepts/liquidity-sweeps/practice/');
  await page
    .getByRole('region', { name: 'Practise it in the Learning lab' })
    .getByRole('link', { name: 'Read the take' })
    .click();
  await expect(page).toHaveURL(/\/lab\/classify\/\?concept=liquidity-sweeps$/);
  if (!isMobile) {
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'Learning lab' })).toBeVisible();
  }
  await expect(page.getByRole('radio', { name: 'One concept' })).toBeChecked();
  await page.getByRole('button', { name: 'Start the run' }).click();
  await expect(page).toHaveURL(
    /\/lab\/play\/\?lab=classify&scope=concept%3Aliquidity-sweeps&level=foundation&rounds=5&seed=\d+$/,
  );
  await expect(page.getByRole('heading', { name: 'Read the take' })).toBeVisible();
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('a whole run, resumed after a reload, then reviewed round by round', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/lab/play/?lab=map&level=standard&rounds=5&seed=777');
  await expect(page.getByText('Round 1 of 5')).toBeVisible();
  await answerMap(page);
  await page.getByRole('button', { name: 'Next round' }).click();
  await expect(page.getByText('Round 2 of 5')).toBeVisible();

  // The same link resumes the run where it was left.
  await page.reload();
  await expect(page.getByText('Round 2 of 5')).toBeVisible({ timeout: 20_000 });
  for (let round = 2; round <= 5; round++) {
    await answerMap(page);
    await page.getByRole('button', { name: round === 5 ? 'See your results' : 'Next round' }).click();
  }
  await expect(page.getByText('Run complete')).toBeVisible();
  const results = page.getByRole('region', { name: 'Run results' });
  await expect(results.getByRole('list', { name: 'Rounds' }).getByRole('listitem')).toHaveCount(5);

  await results.getByRole('link', { name: 'Review the rounds' }).click();
  await expect(page).toHaveURL(/\/lab\/run\/\?id=/);
  await expect(page.getByRole('heading', { name: 'Map the liquidity' })).toBeVisible();
  await page.getByRole('button', { name: /^Round 3:/ }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toBeVisible({ timeout: 20_000 });

  // The run is listed on the lab's home.
  await page.goto('/lab/');
  await expect(page.getByRole('list', { name: 'Finished runs' }).getByRole('link')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('one round of each other lab, answered through the form', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);

  await page.goto('/lab/play/?lab=classify&rounds=5&seed=11');
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('radio', { name: /^Sweep/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Show all' }).click();
  await page.getByRole('radio', { name: /^Grab/ }).check();
  const pools = page.getByRole('radiogroup', { name: 'Which pool did it take?' });
  if (await pools.count()) await pools.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Check my reading' }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toContainText(/The take was a|You read the take/);

  await page.goto('/lab/play/?lab=draw&rounds=5&seed=12');
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('radiogroup', { name: 'Where is price drawn next?' }).getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Call the draw' }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toBeVisible();
  await page.getByRole('button', { name: 'Show all' }).click();

  await page.goto('/lab/play/?lab=plan&rounds=5&seed=13');
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  const last = Number((await page.getByText(/^Last price /).textContent())!.replace(/[^0-9.]/g, '').replace(/\.$/, ''));
  const long = await page
    .getByText(/plan a/)
    .filter({ hasText: 'long' })
    .count();
  const step = last * 0.001;
  await page.getByRole('textbox', { name: 'Entry' }).fill(String(last));
  await page.getByRole('textbox', { name: 'Stop' }).fill(String(long ? last - step : last + step));
  await page.getByRole('textbox', { name: 'Target' }).fill(String(long ? last + 2 * step : last - 2 * step));
  await expect(page.getByText('Reward 2.0 R.')).toBeVisible();
  await page.getByRole('button', { name: 'Check my plan' }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toContainText('How a plan plays out is not scored');

  await page.goto('/lab/play/?lab=grade&rounds=5&seed=14');
  await expect(chart(page)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('checkbox', { name: /^Takes liquidity in a killzone/ }).check();
  await expect(page.getByText(/^Your ticks grade/)).toContainText('1 of 13');
  await page.getByRole('button', { name: 'Grade it' }).click();
  await expect(page.getByRole('region', { name: 'Round score' })).toContainText('Factors read like the rubric');
  expect(errors).toEqual([]);
});

test('a broken link explains itself', async ({ page }) => {
  await page.goto('/lab/play/?lab=chart');
  await expect(page.getByRole('heading', { name: 'This link does not start a run' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to the lab' })).toHaveAttribute('href', '/lab/');
});
