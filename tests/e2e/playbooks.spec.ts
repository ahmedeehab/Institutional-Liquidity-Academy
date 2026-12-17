import { expect, test, type Page } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * Playbooks against the production build: one started from a template, checked as it is edited, autosaved, saved as
 * version 1, scanned on generated markets, exported, imported back and printed; then the version in the journal's
 * plan (its rules checked against the entry) and in the simulator, whose ticket asks for its checklist and whose
 * debrief says which trades followed it.
 */

const NAME = 'Silver Bullet FVG';

/** A playbook from the Silver Bullet template, saved as version 1; ends on the builder. */
async function playbookFromTemplate(page: Page) {
  await page.goto('/playbooks/');
  await expect(page.getByRole('heading', { level: 1, name: 'Playbooks' })).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: NAME }).getByRole('link', { name: 'Use this template' }).click();
  await expect(page).toHaveURL(/\/playbooks\/edit\/\?id=[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.getByText('No problems: the playbook can be saved as a version.')).toBeVisible();
  await page.getByRole('button', { name: 'Save version 1' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'What changed' })).toHaveValue('First version.');
  await dialog.getByRole('button', { name: 'Save version 1' }).click();
  await expect(page.getByText('Version 1 saved')).toBeVisible();
  await expect(page.getByText(/^Version 1, no changes/)).toBeVisible();
}

test('a playbook from a template: edited, saved, scanned, exported, imported and printed', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/playbooks/');
  await expect(page.getByText('No playbook yet')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Templates' })).toBeVisible();

  await playbookFromTemplate(page);

  // An edit is checked at once and autosaved; an error blocks the next version until it is fixed.
  await page.getByRole('spinbutton', { name: 'Risk a trade' }).fill('12');
  await expect(page.getByRole('link', { name: '1 error', exact: true })).toBeVisible();
  await expect(page.getByText(/Draft saved · changes since version 1/)).toBeVisible();
  await page.getByRole('button', { name: 'Save version 2' }).click();
  await expect(page.getByRole('dialog').getByText('Fix the errors first')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('spinbutton', { name: 'Risk a trade' }).fill('0.75');
  await expect(page.getByText('No problems: the playbook can be saved as a version.')).toBeVisible();
  await page.getByRole('button', { name: 'Save version 2' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'What changed' })).toHaveValue(
    'Risk 0.5% → 0.75% a trade',
  );
  await page.getByRole('dialog').getByRole('button', { name: 'Save version 2' }).click();
  await expect(page.getByText('Version 2 saved')).toBeVisible();

  // The playbook's page: its rules in words, its versions, and a scan of generated markets.
  await page.getByRole('link', { name: 'Playbook page' }).click();
  await expect(page).toHaveURL(/\/playbooks\/view\/\?id=/);
  await expect(page.getByRole('heading', { level: 2, name: 'Rules' })).toBeVisible();
  await expect(page.getByText('Risk 0.5% → 0.75% a trade')).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Markets' }).getByRole('radio', { name: '24' }).click();
  await page.getByRole('button', { name: 'Scan this version' }).click();
  await expect(page.getByText(/^This scan: 24 generated markets/)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('Generated markets, not the real market')).toBeVisible();
  await expect(page.getByText('Baseline expectancy')).toBeVisible();
  // The scan is kept with the version.
  await page.reload();
  await expect(page.getByText(/^Last scan: 24 generated markets/)).toBeVisible({ timeout: 30_000 });

  // Exported with its versions, and imported back as a new playbook.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Export as JSON' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('silver-bullet-fvg-v2.playbook.json');
  const path = await file.path();
  await page.goto('/playbooks/');
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page).toHaveURL(/\/playbooks\/view\/\?id=/);
  await expect(page.getByText(`${NAME} was imported`)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Version shown' })).toHaveText('Version 2 (current)');
  await page.goto('/playbooks/');
  await expect(page.getByRole('link', { name: NAME, exact: true })).toHaveCount(2);

  // The print view.
  await page.getByRole('link', { name: NAME, exact: true }).first().click();
  await page.getByRole('link', { name: 'Print' }).click();
  await expect(page).toHaveURL(/\/playbooks\/print\/\?id=[0-9a-f-]+&version=2$/);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Checklist' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a playbook in the journal and the simulator', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await playbookFromTemplate(page);

  // The journal's plan: the version's checklist, and its rules checked against what the entry records.
  await page.goto('/journal/entry/?id=new');
  await page.getByRole('combobox', { name: 'Playbook' }).click();
  await page.getByRole('option', { name: `${NAME} v1` }).click();
  await expect(page.getByRole('heading', { name: `Rules of ${NAME} v1` })).toBeVisible();
  await expect(page.getByText(/met · \d+ failed · \d+ unknown/)).toBeVisible();

  // The simulator: a free replay traded by the playbook.
  await page.goto('/simulator/');
  await page.getByRole('button', { name: /free replay/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Trade by a playbook' }).click();
  await page.getByRole('option', { name: `${NAME} v1` }).click();
  await dialog.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page).toHaveURL(/\/simulator\/session\/\?id=[0-9a-f-]+$/);
  await expect(page.getByRole('img', { name: /chart at/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Skip to the next session' }).click();

  // The ticket asks for the checklist before an entry.
  await page.getByRole('tab', { name: /^Trade/ }).click();
  await expect(page.getByText(`${NAME} v1`)).toBeVisible();
  await page.getByRole('combobox', { name: 'Order type' }).click();
  await page.getByRole('option', { name: 'Market' }).click();
  const text = (await page.locator('p', { hasText: /^Bid/ }).first().textContent()) ?? '';
  const price = Number(text.replace(/[^0-9.]/g, ''));
  const step = price > 1000 ? 25 : price > 100 ? 2.5 : 0.0012;
  const digits = price > 100 ? 2 : 5;
  await page.getByRole('textbox', { name: 'Stop loss' }).fill((price - step).toFixed(digits));
  await page.getByRole('textbox', { name: 'Target 1' }).fill((price + 2 * step).toFixed(digits));
  await page.getByRole('button', { name: 'Buy at market' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Tick the playbook’s checklist first' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Place it against the plan' }).check();
  await page.getByRole('button', { name: 'Buy at market' }).click();
  await page.getByRole('tab', { name: /^Position/ }).click();
  await page.getByRole('button', { name: 'Close the position at the market' }).click();
  await expect(page.getByText('No open position.')).toBeVisible();

  // The debrief: the playbook's section, and the trade marked against the plan.
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('button', { name: 'End the session' }).click();
  await page.getByRole('link', { name: 'Open the debrief' }).click();
  await expect(page.getByRole('heading', { name: `Playbook: ${NAME} v1` })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('cell', { name: 'Against plan' })).toBeVisible();

  // Journaled, the trade counts in the version's simulator figures.
  await page.getByRole('button', { name: 'Journal trade 1' }).click();
  await expect(page.getByRole('link', { name: 'Open trade 1 in the journal' })).toBeVisible();
  await page.goto('/playbooks/');
  await page.getByRole('link', { name: NAME, exact: true }).click();
  await expect(page.getByRole('rowheader', { name: 'Simulator' })).toBeVisible();
  expect(errors).toEqual([]);
});
