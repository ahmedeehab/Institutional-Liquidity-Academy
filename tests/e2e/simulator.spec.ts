import { expect, test, type Page } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * The simulator against the production build: a free replay traded with a market order, resumed after a reload and
 * ended into its debrief; a guided scenario stopping at the story's turns; a prop challenge played into its second
 * day; a gauntlet's clock running on its own; and a backtest of CSV data imported in the page. The replay page starts
 * the same sessions.
 */

const chart = (page: Page) => page.getByRole('img', { name: /chart at/ });

async function setUp(page: Page, mode: RegExp) {
  await page.goto('/simulator/');
  await page.getByRole('button', { name: mode }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

async function start(page: Page, label = 'Start') {
  await page.getByRole('dialog').getByRole('button', { name: label, exact: true }).click();
  await expect(page).toHaveURL(/\/simulator\/session\/\?id=[0-9a-f-]+$/);
  await expect(chart(page)).toBeVisible({ timeout: 30_000 });
}

async function bid(page: Page): Promise<number> {
  const text = (await page.locator('p', { hasText: /^Bid/ }).first().textContent()) ?? '';
  return Number(text.replace(/[^0-9.]/g, ''));
}

async function openTab(page: Page, name: string) {
  await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}

test('a free replay: a market order, a reload, the end and the debrief', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/simulator/');
  await expect(page.getByRole('heading', { level: 1, name: 'Simulator' })).toBeVisible();
  for (const mode of ['Free replay', 'Guided scenario', 'Prop challenge', 'Gauntlet', 'Backtest', 'Decision drill'])
    await expect(page.getByRole('heading', { level: 3, name: mode })).toBeVisible();
  await expect(page.getByText('No sessions yet.')).toBeVisible();

  await setUp(page, /free replay/i);
  await page.getByRole('radio', { name: 'One library' }).click();
  await start(page);
  await expect(page.getByText(/New York/).first()).toBeVisible();

  // The clock: one bar, then on to the next session.
  const before = await page
    .getByText(/ New York$/)
    .first()
    .textContent();
  await page.getByRole('button', { name: 'Play one bar' }).click();
  await page.getByRole('button', { name: 'Skip to the next session' }).click();
  await expect(page.getByText(/ New York$/).first()).not.toHaveText(before ?? '');

  // A market buy with a stop and a target a few spreads away.
  await openTab(page, 'Trade');
  await page.getByRole('combobox', { name: 'Order type' }).click();
  await page.getByRole('option', { name: 'Market' }).click();
  const price = await bid(page);
  const step = price > 1000 ? 25 : price > 100 ? 2.5 : 0.0012;
  const digits = price > 1000 ? 2 : price > 100 ? 2 : 5;
  await page.getByRole('textbox', { name: 'Stop loss' }).fill((price - step).toFixed(digits));
  await page.getByRole('textbox', { name: 'Target 1' }).fill((price + 2 * step).toFixed(digits));
  await expect(page.getByText(/risking \$[\d,.]+ \(\d\.\d\d%\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Buy at market' }).click();
  await openTab(page, 'Position');
  await expect(page.getByText(/^Long$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close the position at the market' })).toBeVisible();

  // The session resumes where it was after a reload.
  await page.waitForTimeout(500);
  await page.reload();
  await expect(chart(page)).toBeVisible({ timeout: 30_000 });
  await openTab(page, 'Position');
  await expect(page.getByText(/^Long$/)).toBeVisible();
  await page.getByRole('button', { name: 'Close the position at the market' }).click();
  await expect(page.getByText('No open position.')).toBeVisible();
  await expect(page.getByText(/Long · market 1/)).toBeVisible();

  // Ending opens the way to the debrief.
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('button', { name: 'End the session' }).click();
  await page.getByRole('link', { name: 'Open the debrief' }).click();
  await expect(page).toHaveURL(/\/simulator\/debrief\/\?id=/);
  await expect(page.getByRole('heading', { name: 'Process and outcome' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: /Trade 1: long/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Process checks' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Journal draft in Markdown' })).toHaveValue(/^# Free replay/);

  // The trade goes to the journal in one tap, with its context and a snapshot of the chart.
  await page.getByRole('button', { name: 'Journal trade 1' }).click();
  await page.getByRole('link', { name: 'Open trade 1 in the journal' }).click();
  await expect(page).toHaveURL(/\/journal\/entry\/\?id=/);
  await expect(page.getByRole('combobox', { name: 'Kind' })).toHaveText('Simulated');
  await expect(page.getByRole('button', { name: /Open screenshot 1: The trade on the chart/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(
    /Captured from the simulator session/,
  );

  // The session is listed on the home, finished.
  await page.goto('/simulator/');
  await expect(page.getByRole('link', { name: 'Debrief' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a guided scenario stops at each turn of the story', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await setUp(page, /guided scenario/i);
  await start(page);
  await expect(page.getByRole('button', { name: 'Levels' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('combobox', { name: 'Speed' }).click();
  await page.getByRole('option', { name: '16 bars/s' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const card = page.getByRole('region', { name: 'What just happened' });
  await expect(card).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await card.getByRole('button', { name: 'Continue' }).click();
  await expect(card).toBeHidden();
  expect(errors).toEqual([]);
});

test('a prop challenge runs a trading day at a time under its rules', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await setUp(page, /prop challenge/i);
  await expect(page.getByRole('combobox', { name: 'Challenge rules' })).toHaveText('One-step evaluation');
  await start(page);
  await expect(page.getByText('Day 1 of 5')).toBeVisible();
  await openTab(page, 'Account');
  await expect(page.getByRole('heading', { name: 'One-step evaluation' })).toBeVisible();
  for (const gauge of ['Daily loss', 'Trailing drawdown', 'Profit target', 'Trading days'])
    await expect(page.getByText(gauge, { exact: true })).toBeVisible();

  // Too much risk for the rules is refused.
  await openTab(page, 'Trade');
  const price = await bid(page);
  const step = price > 1000 ? 25 : price > 100 ? 2.5 : 0.0012;
  const digits = price > 100 ? 2 : 5;
  await page.getByRole('combobox', { name: 'Order type' }).click();
  await page.getByRole('option', { name: 'Market' }).click();
  await page.getByRole('textbox', { name: 'Stop loss' }).fill((price - step).toFixed(digits));
  await page.getByRole('textbox', { name: 'Target 1' }).fill((price + 2 * step).toFixed(digits));
  await page.getByRole('radio', { name: 'By size' }).click();
  await page.getByRole('textbox', { name: /Size in/ }).fill('500');
  await expect(page.getByText(/the rules allow 2% a trade/).first()).toBeVisible();

  // Play the day out on the hourly chart.
  await page.getByRole('radio', { name: '1h' }).click();
  await page.getByRole('combobox', { name: 'Speed' }).click();
  await page.getByRole('option', { name: '16 bars/s' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const done = page.getByRole('region', { name: 'Day 1 complete' });
  await expect(done).toBeVisible({ timeout: 60_000 });
  await done.getByRole('button', { name: 'Day 2' }).click();
  await expect(page.getByText('Day 2 of 5')).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('a gauntlet plays on its own', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await setUp(page, /gauntlet/i);
  await start(page);
  await expect(page.getByText('Live: no pausing')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play one bar' })).toBeDisabled();
  const progress = page.getByRole('progressbar', { name: /of the market played/ });
  const first = await progress.getAttribute('aria-label');
  await expect(progress).not.toHaveAttribute('aria-label', first ?? '', { timeout: 15_000 });
  expect(errors).toEqual([]);
});

/** Three days of 1-minute EURUSD bars in a MetaTrader-style export. */
function csv(): string {
  const lines = ['<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>'];
  let price = 1.085;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let minute = 0; minute < 3 * 1440; minute++) {
    const time = new Date(Date.UTC(2025, 2, 4, 0, minute));
    const open = price;
    const close = open + random() * 0.0004;
    const high = Math.max(open, close) + Math.abs(random()) * 0.0002;
    const low = Math.min(open, close) - Math.abs(random()) * 0.0002;
    price = close;
    const date = time.toISOString().slice(0, 10).replaceAll('-', '.');
    const clock = time.toISOString().slice(11, 16);
    lines.push(
      [date, clock, open, high, low, close, 10]
        .map((value) => (typeof value === 'number' && value < 10 ? value.toFixed(5) : String(value)))
        .join('\t'),
    );
  }
  return lines.join('\n');
}

test('a backtest of imported CSV data, from the replay page', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/simulator/');
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import market data' });
  await dialog.getByLabel('CSV file of bars').setInputFiles({
    name: 'EURUSD_M1.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv()),
  });
  await expect(dialog.getByText('4,320 rows')).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByRole('combobox', { name: 'Instrument' })).toHaveText(/EURUSD/);
  await dialog.getByRole('button', { name: 'Check the bars' }).click();
  await expect(dialog.getByText('1-minute bars')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/EURUSD · M1 · 4,320 bars/)).toBeVisible();

  await page.goto('/replay/');
  await page.getByRole('tab', { name: 'Your data' }).click();
  await page.getByRole('tabpanel').getByRole('button', { name: 'Start the replay' }).click();
  await expect(page).toHaveURL(/\/simulator\/session\/\?id=/);
  await expect(chart(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/2025-03-0\d/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Skip an hour' }).click();
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('button', { name: 'End the session' }).click();
  await page.getByRole('link', { name: 'Open the debrief' }).click();
  await expect(page.getByText('No trades were taken.').first()).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
