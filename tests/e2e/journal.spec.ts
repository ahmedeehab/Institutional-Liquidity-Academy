import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * The journal against the production build: a trade logged by hand (the editor works out its result as it is typed,
 * with a marked-up screenshot, the A+ checklist's grade and tags), the list, filters, calendar, a daily review and
 * the exports; a platform's trade history imported with its mapping saved, imported again without duplicates, then
 * the analytics and an insight that opens the trades behind it; and an example chart journaled as an idea in one tap.
 */

/** A PNG of a few coloured bands, made here so the test needs no fixture file. */
function png(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const band = Math.floor((x / width) * 4);
      row[1 + x * 3] = [30, 200, 40, 220][band]!;
      row[2 + x * 3] = [40, 60, 180, 210][band]!;
      row[3 + x * 3] = [60, 70, 90, 50][band]!;
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function pick(page: Page, button: string, option: string) {
  await page.getByRole('button', { name: button }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await page.keyboard.press('Escape');
}

async function choose(page: Page, combobox: string, option: string) {
  await page.getByRole('combobox', { name: combobox }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('a trade logged by hand: worked out as typed, then listed, filtered, reviewed and exported', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/journal/');
  await expect(page.getByRole('heading', { level: 1, name: 'Journal' })).toBeVisible();
  await expect(page.getByText('Your journal is empty')).toBeVisible();
  await page.getByRole('link', { name: 'Log your first trade' }).click();
  await expect(page).toHaveURL(/\/journal\/entry\/\?id=new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New journal entry' })).toBeVisible();

  // The trade: a long with a stop 20 pips away, closed 40 pips up, 6 dollars of fees.
  await page.getByLabel('Instrument').fill('EURUSD');
  await page.getByRole('button', { name: 'Add an entry fill' }).click();
  const entries = page.getByRole('group', { name: 'Entries' });
  await entries.getByLabel('Price').fill('1.08');
  await entries.getByLabel('Size').fill('1');
  await page.getByRole('button', { name: 'Add an exit fill' }).click();
  await page.getByRole('group', { name: 'Exits' }).getByLabel('Price').fill('1.084');
  await page.getByLabel('Stop loss').fill('1.078');
  await page.getByRole('button', { name: 'Add a target' }).click();
  await page.getByRole('textbox', { name: 'Target 1' }).fill('1.086');
  await page.getByLabel('Fees').fill('6');
  const outcome = page.getByRole('region', { name: 'Outcome' });
  await expect(outcome.getByText('+1.97 R')).toBeVisible();
  await expect(outcome.getByText(/394\.00 net/)).toBeVisible();
  await expect(outcome.getByText('3.00 R')).toBeVisible();

  // Context, plan and psychology.
  await choose(page, 'Trigger classification', 'Sweep');
  await pick(page, 'Add conditions', 'Trending');
  await page.getByLabel('Draw on liquidity').fill('the Asian session high');
  for (const factor of ['Trades with the daily bias', 'Aims at a real draw', 'Takes meaningful liquidity'])
    await page.getByRole('checkbox', { name: new RegExp(factor) }).check();
  await expect(page.getByRole('region', { name: 'Plan' }).getByText(/% met/)).toBeVisible();
  await pick(page, 'Add emotions', 'Calm');

  // A screenshot, marked up with an arrow.
  await page
    .getByLabel('Screenshot files')
    .setInputFiles({ name: 'chart.png', mimeType: 'image/png', buffer: png(320, 180) });
  await expect(page.getByText(/Screenshot 1 · not saved yet/)).toBeVisible();
  await page.getByRole('button', { name: /Open screenshot 1/ }).click();
  await page.getByRole('button', { name: 'Mark up' }).click();
  const canvas = page.getByRole('img', { name: /The screenshot with 0 marks/ });
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('img', { name: /The screenshot with 1 mark$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Use this picture' }).click();
  await expect(page.getByRole('dialog', { name: 'Mark up the screenshot' })).toBeHidden();
  const viewer = page.getByRole('dialog', { name: 'Screenshot 1' });
  await viewer.getByLabel('Caption').fill('The sweep of the Asian high');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();

  // Notes in Markdown, previewed.
  await page
    .getByRole('textbox', { name: 'Notes', exact: true })
    .fill('## Plan\n\nWait for the **sweep**, then the shift.');
  await page.getByRole('region', { name: 'Notes' }).getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('region', { name: 'Notes' }).getByRole('heading', { name: 'Plan' })).toBeVisible();

  // The review.
  await page.getByRole('radio', { name: 'Reviewed' }).check();
  await pick(page, 'Add mistakes', 'Fear of missing out');
  await page.getByRole('button', { name: 'Add to journal' }).click();
  await expect(page).toHaveURL(/\/journal\/\?entry=[0-9a-f-]+$/);
  await expect(page.getByText('Entry added to your journal')).toBeVisible();
  await expect(page.getByText('1 entry', { exact: true })).toBeVisible();
  await expect(page.getByText('Long EURUSD').first()).toBeVisible();
  await expect(page.getByText('+1.97 R').first()).toBeVisible();

  // On a desktop the saved entry opens in the side drawer, with its details and actions.
  const drawer = page.getByRole('dialog', { name: 'Long EURUSD' });
  if (await drawer.isVisible()) {
    await expect(drawer.getByText('The sweep of the Asian high')).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Edit' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  }

  // Search and filters.
  await page
    .getByRole('searchbox', { name: 'Search the journal' })
    .or(page.getByLabel('Search the journal'))
    .fill('asian sweep');
  await expect(page.getByText('1 entry', { exact: true })).toBeVisible();
  await page.getByLabel('Search the journal').fill('nothing like it');
  await expect(page.getByText('No entry matches.')).toBeVisible();
  await page.getByLabel('Search the journal').fill('');
  await page.getByRole('button', { name: /^Filters/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter entries' });
  await sheet.getByRole('toolbar', { name: 'Outcome' }).getByRole('button', { name: 'Losses' }).click();
  await expect(sheet.getByText('0 entries match.', { exact: false })).toBeVisible();
  await sheet.getByRole('button', { name: 'Clear filters' }).click();
  await expect(sheet.getByText(/1 entry matches/)).toBeVisible();
  await page.keyboard.press('Escape');

  // A tag of one's own, added and removed.
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  const tags = page.getByRole('dialog', { name: 'Your tags' });
  await tags.getByLabel('Name').fill('London fakeout');
  await tags.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(tags.getByRole('listitem').filter({ hasText: 'London fakeout' })).toContainText('0 entries');
  await tags.getByRole('button', { name: 'Remove the tag London fakeout' }).click();
  await expect(tags.getByText('No tags of your own yet.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tags).toBeHidden();

  // The calendar shows today's result.
  await page.getByRole('tab', { name: 'Calendar' }).click();
  await expect(page.getByRole('button', { name: /1 closed, \+1\.97 R/ })).toBeVisible();

  // A daily review from the template, listed on the reviews tab.
  await page.getByRole('tab', { name: 'Reviews' }).click();
  await page.getByRole('link', { name: /Review today/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Start from the template' }).click();
  await expect(page.getByRole('textbox', { name: 'Daily review' })).toHaveValue(/Which pool was targeted\?/);
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByText('Review saved')).toBeVisible();
  await page.goto('/journal/?view=reviews');
  await expect(page.getByRole('heading', { name: 'Past reviews' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Daily · edited/ })).toBeVisible();

  // Exports: CSV, then the print view.
  await page.getByRole('tab', { name: 'Entries' }).click();
  await page.getByRole('button', { name: 'Export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'CSV for spreadsheets' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^journal-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await new Promise<string>((resolve, reject) => {
    void file.createReadStream().then((stream) => {
      let text = '';
      stream.on('data', (part: Buffer) => (text += part.toString('utf8')));
      stream.on('end', () => resolve(text));
      stream.on('error', reject);
    });
  });
  expect(csv).toContain('r_multiple');
  expect(csv).toContain('1.97');
  expect(csv).toContain('Fear of missing out');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'Print view' }).click();
  await expect(page).toHaveURL(/\/journal\/print\//);
  await expect(page.getByRole('heading', { name: 'Trading journal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Long EURUSD' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'The sweep of the Asian high' })).toBeVisible();
  expect(errors).toEqual([]);
});

/** A MetaTrader 5 position report: 20 trades in the London session (15 won), 10 in Asia (all lost). */
function tradeReport(): string {
  const lines = ['Time,Position,Symbol,Type,Volume,Price,S / L,T / P,Time,Price,Commission,Swap,Profit'];
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = (time: number) => {
    const date = new Date(time);
    return `${date.getUTCFullYear()}.${pad(date.getUTCMonth() + 1)}.${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00`;
  };
  for (let index = 0; index < 30; index++) {
    const day = Date.UTC(2026, 10, 2 + index);
    const asia = index >= 20;
    // London: 03:00 New York (08:00 UTC); Asia: 20:00 New York (01:00 UTC the next day).
    const open = day + (asia ? 25 : 8) * 3_600_000;
    const won = !asia && index % 4 !== 3;
    lines.push(
      [
        stamp(open),
        9000 + index,
        'EURUSD',
        'buy',
        '1.00',
        '1.08000',
        '1.07800',
        '1.08400',
        stamp(open + 2 * 3_600_000),
        won ? '1.08400' : '1.07800',
        '0.00',
        '0.00',
        won ? '400.00' : '-200.00',
      ].join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

test('a trade history imported once, its mapping kept, then analytics and an insight', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/journal/import/');
  await expect(page.getByRole('heading', { level: 1, name: 'Import trades' })).toBeVisible();
  const report = { name: 'ReportHistory.csv', mimeType: 'text/csv', buffer: Buffer.from(tradeReport()) };
  await page.getByLabel('Trade report (CSV)').setInputFiles(report);
  await expect(page.getByText(/30 rows, 13 columns/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('combobox', { name: 'Close time' })).toHaveText('Time (2)');
  await page.getByRole('button', { name: 'Check the trades' }).click();
  await expect(page.getByText('30 new')).toBeVisible();
  await page.getByRole('button', { name: 'Import 30 trades' }).click();
  await expect(page.getByText('30 trades imported').first()).toBeVisible();

  // The same file again: the saved mapping fits it and nothing is added twice.
  await page.getByLabel('Trade report (CSV)').setInputFiles(report);
  await expect(page.getByText(/The saved mapping “ReportHistory” fits it/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Check the trades' }).click();
  await expect(page.getByText('30 already in the journal')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import 0 trades' })).toBeDisabled();

  // Analytics: the summary with its sample, and the session leak.
  await page.goto('/journal/analytics/');
  await expect(page.getByRole('heading', { level: 1, name: 'Journal analytics' })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Summary' });
  await expect(summary.getByText('30', { exact: true })).toBeVisible();
  await expect(summary.getByText('15 won · 15 lost · 0 scratch')).toBeVisible();
  await expect(summary.getByText(/n = 30 · 95% range/)).toBeVisible();
  const insights = page.getByRole('region', { name: 'Insights' });
  await expect(insights.getByText('Losses cluster outside your session windows')).toBeVisible();
  await expect(insights.getByText('Early entry: not enough trades yet')).toBeVisible();
  await choose(page, 'Break the results down by', 'Weekday');
  await expect(page.getByRole('table', { name: /Results by weekday/ })).toBeVisible();
  await insights.getByRole('link', { name: 'See the trades behind it' }).first().click();
  await expect(page).toHaveURL(/\/journal\/\?window=outside/);
  await expect(page.getByText('10 of 30 entries')).toBeVisible();
  expect(errors).toEqual([]);
});

test('an example chart journaled as an idea in one tap', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/liquidity-sweeps/examples/');
  await expect(page.getByRole('img', { name: /chart/i }).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Journal as an idea' }).click();
  await expect(page.getByText('The example was added to your journal as an idea')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'In your journal' }).click();
  await expect(page).toHaveURL(/\/journal\/entry\/\?id=/);
  await expect(page.getByRole('combobox', { name: 'Kind' })).toHaveText('Idea');
  await expect(page.getByRole('button', { name: /Open screenshot 1/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(
    /An idea from the Liquidity Sweeps examples/,
  );
  expect(errors).toEqual([]);
});
