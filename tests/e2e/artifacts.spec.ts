import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page } from '@playwright/test';
import { collectErrors, createProfile } from './helpers';

/**
 * Phase 14 against the production build, on desktop and on a phone: a guide is generated from a template, previewed,
 * saved to the library and downloaded as a real PDF; a checklist exports as Markdown, ZIP and an artifact package
 * that imports back; Share hands the PDF to the system share sheet; the history and the export manager record it all.
 */

async function save(page: Page, click: () => Promise<void>): Promise<{ download: Download; bytes: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  const path = await download.path();
  return { download, bytes: readFileSync(path) };
}

test('a guide is generated, previewed, saved and downloaded as a PDF', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/artifacts/');
  await expect(page.getByRole('heading', { level: 1, name: 'Artifacts' })).toBeVisible();
  await page.getByRole('link', { name: 'All 31 templates', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Artifact templates' })).toBeVisible();
  await page.getByRole('link', { name: 'Use the Silver Bullet Guide template' }).click();
  await expect(page.getByPlaceholder('One hour, one gap, one target')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Chosen concepts, in chapter order' }).getByRole('listitem')).toHaveCount(
    6,
  );

  await page.getByTestId('generate-artifact').click();
  await expect(page.getByText('Saved as revision 1.')).toBeVisible({ timeout: 60_000 });
  const preview = page.getByTestId('artifact-preview');
  await expect(preview.getByRole('heading', { level: 1, name: 'Silver Bullet', exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(preview.getByRole('heading', { name: 'Smart money narrative' }).first()).toBeVisible();
  await expect(preview.locator('svg.chart').first()).toBeVisible();

  const { download, bytes } = await save(page, () => page.getByTestId('export-pdf').click());
  expect(download.suggestedFilename()).toBe('the-silver-bullet-guide.pdf');
  expect(bytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
  expect(bytes.subarray(-6).toString('latin1')).toContain('%%EOF');
  const pages = Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(bytes.toString('latin1'))?.[1]);
  expect(pages).toBeGreaterThan(20);
  await expect(page.getByText(/Saved the-silver-bullet-guide\.pdf/)).toBeVisible();

  await page.goto('/artifacts/library/');
  const card = page.getByTestId('artifact-card').filter({ hasText: 'The Silver Bullet Guide' });
  await expect(card).toBeVisible();
  await expect(card.getByText(`${pages} pages`)).toBeVisible();
  await card.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page.getByTestId('artifact-title')).toHaveText('The Silver Bullet Guide');
  await expect(page.getByRole('list', { name: 'Revisions, newest first' }).getByText('Revision 1')).toBeVisible();

  await page.goto('/artifacts/exports/');
  await expect(
    page.getByRole('list', { name: 'Exports, newest first' }).getByText('the-silver-bullet-guide.pdf'),
  ).toBeVisible();
  await page.goto('/artifacts/history/');
  await expect(page.getByText('Generated', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a checklist exports as Markdown, ZIP and a package that imports back', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'Formats are the same on every device; the phone run covers the PDF.');
  test.slow();
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/artifacts/builder/?template=trading-checklist');
  await page.getByLabel('Title', { exact: true }).fill('My morning checklist');
  await page.getByTestId('generate-artifact').click();
  await expect(page.getByText('Saved as revision 1.')).toBeVisible({ timeout: 60_000 });
  await expect(
    page.getByTestId('artifact-preview').getByRole('heading', { level: 1, name: 'The A+ gates' }),
  ).toBeVisible();

  const markdown = await save(page, () => page.getByTestId('export-markdown').click());
  expect(markdown.download.suggestedFilename()).toBe('my-morning-checklist.md');
  expect(markdown.bytes.toString('utf8')).toContain('# My morning checklist');
  expect(markdown.bytes.toString('utf8')).toContain('- [ ] **Gate:**');

  const zip = await save(page, () => page.getByTestId('export-zip').click());
  expect(zip.bytes.subarray(0, 2).toString('latin1')).toBe('PK');

  const json = await save(page, () => page.getByTestId('export-json').click());
  expect(json.download.suggestedFilename()).toBe('my-morning-checklist.ila-artifact.json');
  const pkg = JSON.parse(json.bytes.toString('utf8')) as { format: string; artifact: { templateId: string } };
  expect(pkg.format).toBe('ila-artifact');
  expect(pkg.artifact.templateId).toBe('trading-checklist');

  await page.goto('/artifacts/library/');
  await page.getByTestId('import-package-input').setInputFiles({
    name: 'my-morning-checklist.ila-artifact.json',
    mimeType: 'application/json',
    buffer: json.bytes,
  });
  await expect(page).toHaveURL(/\/artifacts\/view\/\?id=/);
  await expect(page.getByText('Imported', { exact: true }).first()).toBeVisible();
  await page.goto('/artifacts/library/');
  await expect(page.getByTestId('artifact-card').filter({ hasText: 'My morning checklist' })).toHaveCount(2);

  // The export manager: both artifacts in one ZIP, then a past export rebuilt byte for byte.
  await page.goto('/artifacts/exports/');
  await page.getByText('Select all (2)').click();
  const bundle = await save(page, () => page.getByTestId('export-selected').click());
  expect(bundle.download.suggestedFilename()).toMatch(/^artifacts-\d{4}-\d{2}-\d{2}\.zip$/);
  expect(bundle.bytes.subarray(0, 2).toString('latin1')).toBe('PK');
  const log = page.getByRole('list', { name: 'Exports, newest first' });
  const again = await save(page, () =>
    log
      .getByRole('listitem')
      .filter({ hasText: 'my-morning-checklist.md' })
      .getByRole('button', { name: 'Download again' })
      .click(),
  );
  expect(again.bytes.equals(markdown.bytes)).toBe(true);
  await expect(page.getByText('Identical, byte for byte, to the file exported before.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Share hands the PDF to the system share sheet and the export log records it', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  // Headless browsers have no share sheet: stand in for the one Android and iOS open, and record what it was given.
  await page.addInitScript(() => {
    const shared: { name: string; type: string; size: number; head: string; title: string | undefined }[] = [];
    Object.assign(window, { __shared: shared });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data?: ShareData) => Array.isArray(data?.files) && data.files.every((file) => file instanceof File),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        for (const file of data.files ?? []) {
          const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()));
          shared.push({ name: file.name, type: file.type, size: file.size, head, title: data.title });
        }
      },
    });
  });
  await createProfile(page);
  await page.goto('/artifacts/builder/?template=trading-checklist');
  await page.getByLabel('Title', { exact: true }).fill('Checklist to share');
  await page.getByTestId('generate-artifact').click();
  await expect(page.getByText('Saved as revision 1.')).toBeVisible({ timeout: 60_000 });

  await page.getByTestId('share-pdf').click();
  await expect(page.getByText('Shared checklist-to-share.pdf')).toBeVisible();
  const shared = await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared);
  expect(shared).toEqual([
    {
      name: 'checklist-to-share.pdf',
      type: 'application/pdf',
      size: expect.any(Number),
      head: '%PDF-1.7',
      title: 'Checklist to share',
    },
  ]);

  await page.goto('/artifacts/exports/');
  const entry = page
    .getByRole('list', { name: 'Exports, newest first' })
    .getByRole('listitem')
    .filter({ hasText: 'checklist-to-share.pdf' });
  await expect(entry.getByText(/ · shared /)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a concept page offers its PDF guide, preselected', async ({ page }) => {
  const errors = collectErrors(page);
  await createProfile(page);
  await page.goto('/concepts/judas-swing/');
  await page.getByRole('link', { name: 'PDF guide' }).click();
  await expect(page).toHaveURL(/\/artifacts\/builder\/\?template=session-guide&concepts=judas-swing/);
  const chosen = page.getByRole('list', { name: 'Chosen concepts, in chapter order' });
  await expect(chosen.getByRole('listitem')).toHaveCount(1);
  await expect(chosen.getByText('Judas Swing')).toBeVisible();
  expect(errors).toEqual([]);
});
