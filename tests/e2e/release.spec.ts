import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * The final release checks that no other spec covers: every class comparison end to end, every section reachable by
 * tapping on a phone, and Chrome's own installability check for the PWA.
 */

const CLASS_PAIRS: [string, string, string][] = [
  ['Sweep vs Grab', 'Sweep', 'Grab'],
  ['Sweep vs Reclaim', 'Sweep', 'Reclaim'],
  ['Sweep vs Breakout', 'Sweep', 'Breakout'],
  ['Grab vs Reclaim', 'Grab', 'Reclaim'],
  ['Grab vs Breakout', 'Grab', 'Breakout'],
  ['Reclaim vs Breakout', 'Reclaim', 'Breakout'],
];

const DIMENSIONS = [
  'Smart money objective',
  'Candle behavior',
  'Structure behavior',
  'Liquidity objective',
  'Confirmation',
  'Invalidation',
  'Entry',
  'Stop placement',
  'Target logic',
  'Failure conditions',
];

test('sweep, grab, reclaim and breakout compare pairwise: both examples drawn and ten dimensions filled', async ({
  page,
}) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  for (const [title, a, b] of CLASS_PAIRS) {
    await page.goto('/compare/');
    await page.getByRole('link', { name: new RegExp(`^${title}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    for (const side of [a, b]) {
      const example = page.getByRole('region', { name: `${side} example` });
      await expect(example.getByRole('img', { name: /Clean example/ })).toBeVisible({ timeout: 20_000 });
      await expect(example.getByText('QA passed')).toBeVisible({ timeout: 20_000 });
      await expect(
        page
          .getByRole('region', { name: `${side} concepts` })
          .getByRole('link')
          .first(),
      ).toBeVisible();
    }
    const dimensions = page.getByRole('region', { name: 'Ten dimensions' });
    for (const label of DIMENSIONS) await expect(dimensions.getByText(label, { exact: true })).toBeVisible();
    // Every cell (ten dimensions, two classes) holds its own text.
    const filled = await dimensions
      .locator('div.contents > div:nth-child(2), div.contents > div:nth-child(3)')
      .evaluateAll((cells) => cells.filter((cell) => cell.querySelector('p, ul, ol') !== null).length);
    expect(filled).toBe(20);
  }
  expect(errors).toEqual([]);
});

test('every kind of lesson draws a generated market: orientation, a concept and market conditions', async ({
  page,
}) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  for (const [path, chart] of [
    ['/learn/market-mechanics-and-structure/orientation/how-the-academy-works/', /Complex example/],
    ['/learn/market-mechanics-and-structure/market-structure/internal-bos/', /Clean example/],
    ['/learn/market-conditions/trend-and-range-conditions/condition-sideways/', /example/],
    ['/learn/market-conditions/volatility-and-event-conditions/condition-volatile/', /example/],
  ] as const) {
    await page.goto(path);
    const example = page.getByRole('region', { name: /^See it on a chart/ });
    await expect(example.getByRole('img', { name: chart })).toBeVisible({ timeout: 20_000 });
    await expect(example.getByText('QA passed')).toBeVisible({ timeout: 20_000 });
  }
  expect(errors).toEqual([]);
});

test('autofill and password-manager keydown events without a key raise no error, and shortcuts work around them', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // Chrome's autofill and password managers send keydown events that carry no key: plain Events, or empty ones.
  const autofill = (target: string) =>
    page
      .locator(target)
      .first()
      .evaluate((element) => {
        element.dispatchEvent(new Event('keydown', { bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
        window.dispatchEvent(new Event('keydown'));
      });
  await page.goto('/');
  await expect(page).toHaveURL(/\/onboarding\/$/);
  await autofill('input');
  await page.getByLabel('Profile name').fill('Sarah');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();

  // A sequence survives an autofill event in the middle: G, the event, then L still opens Learn.
  await page.keyboard.press('g');
  await autofill('body');
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/\/learn\/$/);
  await autofill('body');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Each hub of the bottom bar, the sections it must link to, and a heading that proves the tap arrived. */
const HUBS: { tab: string; path: RegExp; sections: [string, RegExp][] }[] = [
  {
    tab: 'Home',
    path: /\/$/,
    sections: [
      ['/progress/', /^Progress$/],
      ['/artifacts/', /^Artifacts$/],
    ],
  },
  {
    tab: 'Learn',
    path: /\/learn\/$/,
    sections: [
      ['/concepts/', /Liquidity Library/],
      ['/price-action/', /Price Action Library/],
      ['/inducement/', /Inducement Library/],
      ['/sessions/', /Sessions, SMT and Timeframes/],
      ['/entry-models/', /Entry Models/],
      ['/a-plus-models/', /A\+ Trade Models/],
      ['/lab/', /^Learning lab$/],
      ['/compare/', /^Compare/],
      ['/conditions/', /Market Conditions/i],
      ['/glossary/', /^Glossary$/],
    ],
  },
  {
    tab: 'Practice',
    path: /\/practice\/$/,
    sections: [
      ['/practice/quizzes/', /^Quizzes$/],
      ['/practice/flashcards/', /^Flashcards$/],
      ['/practice/drills/', /^Drills$/],
    ],
  },
  {
    tab: 'Trade Lab',
    path: /\/chart\/$/,
    sections: [
      ['/replay/', /^Replay$/],
      ['/simulator/', /^Simulator$/],
    ],
  },
  {
    tab: 'Journal',
    path: /\/journal\/$/,
    sections: [
      ['/journal/analytics/', /^Journal analytics$/],
      ['/journal/review/', /\d{4}$/],
      ['/playbooks/', /^Playbooks$/],
    ],
  },
];

test('on a phone, every section is reached by tapping: bottom bar, hub pages and the account sheet', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Wider screens list every section in the sidebar');
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  const bar = page.getByRole('navigation', { name: 'Main' });
  for (const hub of HUBS) {
    for (const [path, heading] of hub.sections) {
      // Each tap path starts from Home, the way the app opens.
      await page.goto('/');
      await bar.getByRole('link', { name: hub.tab }).click();
      await expect(page).toHaveURL(hub.path);
      // Any visible link counts (the Trade Lab's tabs sit above its workspace, outside the main region).
      const link = page.locator(`a[href="${path}"]`).filter({ visible: true }).first();
      await expect(link, `${hub.tab} links to ${path}`).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${path.replace(/\+/g, '\\+')}$`));
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
  }
  // The Trade Lab's workspaces have no bottom bar; their header leads back out.
  await page.goto('/replay/');
  await page.getByRole('link', { name: 'Back to Trade Lab' }).click();
  await expect(page).toHaveURL(/\/chart\/$/);
  await page.getByRole('link', { name: 'Back to Home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(bar).toBeVisible();

  for (const [name, heading] of [
    ['Profile', /^Profile$/],
    ['Settings', /^Settings$/],
    ['Data and storage', /Data and storage/],
    ['About', /^About$/],
    ['Risk disclaimer', /disclaimer/i],
  ] as const) {
    await page.getByRole('button', { name: 'Account and settings' }).click();
    await page
      .getByRole('dialog')
      .getByRole('link', { name: new RegExp(`^${name}`) })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the PWA passes Chrome’s installability check', async ({ playwright, browserName, isMobile }, info) => {
  test.skip(browserName !== 'chromium' || isMobile, 'The check is Chrome’s own; one run is enough');
  const baseURL = info.project.use.baseURL ?? 'http://localhost:3100';
  // Chrome refuses installation in incognito-like contexts, so this runs in a profile of its own.
  const profile = mkdtempSync(join(tmpdir(), 'ila-pwa-'));
  const context = await playwright.chromium.launchPersistentContext(profile, {
    channel: process.env.PLAYWRIGHT_CHANNEL,
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    const cdp = await context.newCDPSession(page);
    await page.goto(`${baseURL}/onboarding/`);
    const worker = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return { scope: registration.scope, script: registration.active?.scriptURL ?? null };
    });
    expect(worker).toEqual({ scope: `${baseURL}/`, script: `${baseURL}/sw.js` });
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.url).toBe(`${baseURL}/manifest.webmanifest`);
    expect(manifest.errors).toEqual([]);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
