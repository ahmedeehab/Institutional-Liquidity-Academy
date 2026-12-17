import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/** Getting around on every screen size: the Learn hub, the link up a level on phones, and filters kept on back. */

const LIBRARIES: [string, string, RegExp][] = [
  ['Liquidity library', '/concepts/', /Liquidity Library/],
  ['Price action library', '/price-action/', /Price Action Library/],
  ['Inducement library', '/inducement/', /Inducement Library/],
  ['Sessions, SMT and timeframes', '/sessions/', /Sessions, SMT and Timeframes/],
  ['Entry models', '/entry-models/', /Entry Models/],
  ['A+ trade models', '/a-plus-models/', /A\+ Trade Models/],
];

test('the Learn page leads to every library, the reference pages and the tracks', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/learn/');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  const libraries = page.getByRole('region', { name: 'Libraries' });
  for (const [label, path] of LIBRARIES)
    await expect(libraries.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', path);
  await expect(libraries.getByRole('link', { name: 'Pre-trade checklist' })).toHaveAttribute(
    'href',
    '/a-plus-models/checklist/',
  );
  const reference = page.getByRole('region', { name: 'Across the libraries' });
  for (const label of ['Compare', 'Market conditions', 'Glossary'])
    await expect(reference.getByRole('link', { name: new RegExp(`^${label}`) })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Curriculum' }).getByRole('link')).toHaveCount(10);

  for (const [label, path, heading] of LIBRARIES) {
    await page.goto('/learn/');
    await page.getByRole('region', { name: 'Libraries' }).getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path.replace(/\+/g, '\\+')}$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the Trade Lab leads to the simulator and replay, and its tabs move between them', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  // The navigation's Trade Lab entry: the sidebar on desktops, the bottom bar on phones.
  await page
    .getByRole('link', { name: /^Trade Lab/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/chart\/$/);
  const tabs = page.getByRole('navigation', { name: 'Workspace' });
  await expect(tabs.getByRole('link', { name: 'Chart Lab' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('combobox', { name: 'Concept' })).toBeVisible();

  await tabs.getByRole('link', { name: 'Replay' }).click();
  await expect(page).toHaveURL(/\/replay\/$/);
  await expect(
    page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Replay' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Simulator' }).click();
  await expect(page).toHaveURL(/\/simulator\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Simulator' })).toBeVisible();

  await page.goto('/');
  await page
    .getByRole('link', { name: /^Simulator/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/simulator\/$/);
  expect(errors).toEqual([]);
});

test('on a phone, the top bar links one level up', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Breadcrumbs do this on wider screens');
  await createProfile(page);
  await page.goto('/a-plus-models/checklist/');
  await page.getByRole('link', { name: 'Up to A+ trade models' }).click();
  await expect(page).toHaveURL(/\/a-plus-models\/$/);
  await page.getByRole('link', { name: 'Up to Learn' }).click();
  await expect(page).toHaveURL(/\/learn\/$/);
  await expect(page.getByRole('link', { name: /^Up to / })).toHaveCount(0);
});

test('library filters and the glossary search survive the back button', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/a-plus-models/');
  await page.getByRole('group', { name: 'Family' }).getByRole('button', { name: 'Killzone model' }).click();
  await page.getByLabel('Search the library').fill('silver');
  await expect(page.getByText('1 of 20 concepts', { exact: true })).toBeVisible();
  await page
    .getByRole('link', { name: /A\+ Silver Bullet/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/concepts\/a-plus-silver-bullet\/$/);
  await page.goBack();
  await expect(page.getByText('1 of 20 concepts', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Search the library')).toHaveValue('silver');

  await page.goto('/glossary/');
  // Text typed before the page hydrates is not seen by React; type until the search reaches the URL.
  await expect(async () => {
    await page.getByLabel('Search the glossary').fill('grade');
    await expect(page).toHaveURL(/\/glossary\/\?q=grade$/, { timeout: 1_000 });
  }).toPass();
  await page.getByRole('link', { name: /^Setup grade/ }).click();
  await expect(page).toHaveURL(/\/glossary\/setup-grade\/$/);
  await page.goBack();
  await expect(page.getByLabel('Search the glossary')).toHaveValue('grade');
  expect(errors).toEqual([]);
});
