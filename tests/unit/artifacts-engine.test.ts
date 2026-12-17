/**
 * The artifact engine (Phase 14): the PDF writer produces valid, deterministic PDF 1.7 (header, objects at the offsets
 * the cross-reference table gives, page count, outline, metadata, text, Flate streams), lays out every block type
 * across pages, and the HTML, Markdown, CSV, ZIP and package exports carry the same document.
 */

import { inflateSync } from 'node:zlib';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { conceptBundle, scenarioInputs } from '@/content-runtime/library.server';
import { cleanExample } from '@/content-runtime/study-guide';
import { barScale, barShapes, figureShapes, niceTicks } from '@/engines/artifacts/charts';
import { exportFile, packageOf, sha256, type ExportSource } from '@/engines/artifacts/export';
import { chartFigure } from '@/engines/artifacts/figure';
import { contentBlocks, contentInlines } from '@/engines/artifacts/from-content';
import { encodeWinAnsi, pdfLiteral, pdfTextString } from '@/engines/artifacts/pdf/encoding';
import { measureText } from '@/engines/artifacts/pdf/fonts';
import { layoutDocument } from '@/engines/artifacts/pdf/layout';
import { renderPdf } from '@/engines/artifacts/pdf/render';
import { ankiText, toCsv } from '@/engines/artifacts/render/csv';
import { htmlParts, renderHtml } from '@/engines/artifacts/render/html';
import { renderMarkdown } from '@/engines/artifacts/render/markdown';
import { defaultSettings, normalizeSettings, resolvePeriod } from '@/engines/artifacts/settings';
import { fileStem, markdownBlocks, markdownInline, wordCount } from '@/engines/artifacts/text';
import { DEFAULT_RENDER_OPTIONS, type ArtifactDocument, type ChartFigure } from '@/engines/artifacts/types';
import { ArtifactPackageSchema } from '@/schemas/artifact';

const T0 = Date.UTC(2026, 11, 16, 17, 0);
const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

const figure: ChartFigure = {
  instrument: 'EURUSD',
  timeframe: 'M15',
  precision: 5,
  bars: Array.from({ length: 60 }, (_, index) => {
    const open = 1.08 + Math.sin(index / 5) * 0.002;
    const close = open + (index % 2 === 0 ? 0.0004 : -0.0003);
    return [open, Math.max(open, close) + 0.0002, Math.min(open, close) - 0.0002, close] as [
      number,
      number,
      number,
      number,
    ];
  }),
  levels: [{ price: 1.0775, from: 5, to: null, label: 'Sell-side liquidity', tone: 'bear', dashed: true }],
  zones: [{ top: 1.0812, bottom: 1.0806, from: 30, to: 50, label: 'Fair value gap', tone: 'bull' }],
  markers: [{ at: 20, price: 1.0779, position: 'below', label: 'Sweep', tone: 'bull' }],
  segments: [],
  bands: [{ from: 10, to: 25, label: 'London killzone' }],
};

function sampleDocument(chapters = 3): ArtifactDocument {
  return {
    version: 1,
    templateId: 'liquidity-guide',
    label: 'Liquidity Guide',
    title: 'Liquidity (A → B) “quoted” & <tagged>',
    subtitle: 'Pools, sweeps and the draw',
    author: 'Ada',
    createdAt: T0,
    timeZone: 'Africa/Cairo',
    summary: 'A guide.',
    facts: [{ label: 'Concepts', value: String(chapters) }],
    sections: Array.from({ length: chapters }, (_, index) => [
      {
        id: `c${index}`,
        title: `Chapter ${index + 1}`,
        level: 1 as const,
        blocks: [
          {
            type: 'paragraph' as const,
            content: [{ text: 'Buy-side liquidity ', bold: true }, { text: 'rests above highs. '.repeat(40) }],
          },
          {
            type: 'list' as const,
            ordered: true,
            items: [[{ text: 'Mark the pool' }], [{ text: 'Wait for the sweep' }]],
          },
          {
            type: 'checklist' as const,
            items: [{ text: 'Killzone', checked: true, gate: true, detail: 'London or New York' }],
          },
          {
            type: 'table' as const,
            columns: [{ label: 'Condition' }, { label: 'Reliability', align: 'right' as const }],
            rows: Array.from({ length: 70 }, (_, row) => [`Condition ${row}`, 'High']),
            caption: 'Long table',
          },
          {
            type: 'callout' as const,
            tone: 'tip' as const,
            title: 'Remember',
            content: [[{ text: 'Liquidity is the fuel.' }]],
          },
          { type: 'figure' as const, title: 'Clean example', caption: 'Generated teaching market.', figure },
          {
            type: 'stats' as const,
            items: [
              { label: 'Win rate', value: '54%' },
              { label: 'Expectancy', value: '+0.4R', tone: 'bull' as const },
            ],
          },
          {
            type: 'bars' as const,
            title: 'R by setup',
            items: [
              { label: 'Silver bullet', value: 2.5, display: '+2.5R' },
              { label: 'Unicorn', value: -1, display: '-1.0R' },
            ],
          },
          {
            type: 'line' as const,
            title: 'Equity',
            unit: 'R',
            points: [
              { label: 'a', value: 0 },
              { label: 'b', value: 2 },
              { label: 'c', value: 1 },
            ],
          },
          {
            type: 'cards' as const,
            cards: [{ front: 'What is BSL?', back: 'Buy stops above highs.', tag: 'Liquidity' }],
          },
          {
            type: 'qa' as const,
            showAnswers: true,
            items: [
              {
                question: 'Window?',
                options: ['A. 10:00', 'B. 08:30'],
                answer: 'A. 10:00',
                explanation: 'AM window.',
                tag: 'SB',
              },
            ],
          },
          { type: 'lines' as const, count: 3, label: 'Notes' },
          { type: 'rule' as const },
        ],
      },
      {
        id: `c${index}-s`,
        title: `Section ${index + 1}.1`,
        level: 2 as const,
        blocks: [{ type: 'facts' as const, items: [{ label: 'Bias', value: 'Bullish' }] }],
      },
    ]).flat(),
    datasets: [
      {
        id: 'flashcards',
        title: 'Flashcards',
        fileName: 'flashcards',
        columns: ['Front', 'Back', 'Tags', 'Card'],
        rows: [['What is BSL?', 'Buy stops, "above" highs', 'liquidity', 'c1']],
      },
    ],
    contentVersion: '1.0.0',
  };
}

const source = (document: ArtifactDocument): ExportSource => ({
  document,
  render: DEFAULT_RENDER_OPTIONS,
  title: 'Liquidity Guide',
  tags: ['test'],
  settings: { version: 1 },
  appVersion: '1.0.0',
  now: T0,
});

/** Checks the cross-reference table: every in-use entry points at "n 0 obj". */
function checkXref(pdf: string) {
  const startxref = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdf)?.[1]);
  expect(pdf.slice(startxref, startxref + 4)).toBe('xref');
  const header = /xref\n0 (\d+)\n/.exec(pdf.slice(startxref))!;
  const count = Number(header[1]);
  const entries = pdf
    .slice(startxref + header[0].length)
    .split('\n')
    .slice(0, count);
  entries.slice(1).forEach((line, index) => {
    const offset = Number(line.slice(0, 10));
    expect(pdf.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
  });
  return count;
}

describe('PDF writer', () => {
  it('writes valid PDF 1.7 with a correct cross-reference table, pages, outline and metadata', () => {
    const result = renderPdf(sampleDocument(), { ...DEFAULT_RENDER_OPTIONS, compress: false });
    const pdf = latin1(result.bytes);
    expect(pdf.startsWith('%PDF-1.7\n')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(checkXref(pdf)).toBeGreaterThan(20);
    expect(pdf).toContain(`/Count ${result.pages}`);
    expect(result.pages).toBeGreaterThan(6);
    expect(pdf).toContain('/Type /Outlines');
    expect(pdf).toContain('/PageMode /UseOutlines');
    expect(pdf).toContain('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
    expect(pdf).toContain(`/Title ${pdfTextString('Liquidity (A → B) “quoted” & <tagged>')}`);
    expect(pdf).toContain('/CreationDate (D:20261216170000Z)');
    expect(pdf).toContain('(Buy-side liquidity ');
    expect(pdf).toContain('(Contents)');
    expect(pdf).toContain(`(Page 3 of ${result.pages})`);
    expect(pdf).toMatch(/\/Subtype \/Link .*\/Dest \[\d+ 0 R \/XYZ/);
    expect(result.missingCharacters).toBe(0);
  });

  it('is deterministic and compresses page content with Flate', () => {
    const a = renderPdf(sampleDocument(), DEFAULT_RENDER_OPTIONS).bytes;
    const b = renderPdf(sampleDocument(), DEFAULT_RENDER_OPTIONS).bytes;
    expect(Buffer.compare(Buffer.from(a), Buffer.from(b))).toBe(0);
    const pdf = latin1(a);
    checkXref(pdf);
    const match = /<< \/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/.exec(pdf)!;
    const start = match.index + match[0].length;
    const content = inflateSync(Buffer.from(a.slice(start, start + Number(match[1])))).toString('latin1');
    expect(content).toMatch(/BT \/F\d [\d.]+ Tf/);
    expect(a.length).toBeLessThan(
      renderPdf(sampleDocument(), { ...DEFAULT_RENDER_OPTIONS, compress: false }).bytes.length,
    );
  });

  it('breaks long tables across pages and repeats their header', () => {
    const layout = layoutDocument(sampleDocument(1), { ...DEFAULT_RENDER_OPTIONS, chapterBreaks: true });
    const headerPages = layout.pages.filter((page) =>
      page.ops.some((op) => op.k === 'text' && String.fromCharCode(...op.codes) === 'Condition' && op.font === 'bold'),
    );
    expect(headerPages.length).toBeGreaterThanOrEqual(2);
    for (const page of layout.pages)
      for (const op of page.ops)
        if (op.k === 'text') {
          expect(op.y).toBeGreaterThan(0);
          expect(op.y).toBeLessThan(layout.height);
        }
  });

  it('lays out on A4 and Letter, and the type scale changes the length', () => {
    const a4 = layoutDocument(sampleDocument(2), DEFAULT_RENDER_OPTIONS);
    const letter = layoutDocument(sampleDocument(2), { ...DEFAULT_RENDER_OPTIONS, pageSize: 'letter' });
    expect([a4.width, a4.height]).toEqual([595.28, 841.89]);
    expect([letter.width, letter.height]).toEqual([612, 792]);
    const large = layoutDocument(sampleDocument(2), { ...DEFAULT_RENDER_OPTIONS, typeScale: 'large' });
    expect(large.pages.length).toBeGreaterThan(a4.pages.length);
    expect(a4.outline.map((entry) => entry.title)).toEqual(['Chapter 1', 'Chapter 2']);
    expect(a4.outline[0]?.children.map((entry) => entry.title)).toEqual(['Section 1.1']);
    const plain = layoutDocument(sampleDocument(2), { ...DEFAULT_RENDER_OPTIONS, cover: false, toc: false });
    expect(plain.pages.length).toBeLessThan(a4.pages.length);
    expect(plain.pages[0]?.kind).toBe('body');
  });

  it('encodes WinAnsi, falls back to ASCII and counts what it cannot draw', () => {
    expect(encodeWinAnsi('café').codes).toEqual([99, 97, 102, 0xe9]);
    expect(encodeWinAnsi('… – — • “”').codes).toEqual([0x85, 32, 0x96, 32, 0x97, 32, 0x95, 32, 0x93, 0x94]);
    expect(String.fromCharCode(...encodeWinAnsi('A → B ≥ C').codes)).toBe('A -> B >= C');
    expect(encodeWinAnsi('ő').codes).toEqual([111]);
    const arabic = encodeWinAnsi('سيولة');
    expect(arabic.missing).toBe(5);
    expect(pdfLiteral([40, 41, 92, 0xe9])).toBe('(\\(\\)\\\\\\351)');
    expect(renderPdf({ ...sampleDocument(1), summary: 'ملاحظاتي' }, DEFAULT_RENDER_OPTIONS).missingCharacters).toBe(8);
  });

  it('measures with the Helvetica metrics', () => {
    expect(measureText('A', 'regular', 1000)).toBe(667);
    expect(measureText('A', 'bold', 1000)).toBe(722);
    expect(measureText('iii', 'mono', 10)).toBeCloseTo(18);
  });
});

describe('charts', () => {
  it('picks round ticks', () => {
    expect(niceTicks(1.0772, 1.0838, 5).ticks).toEqual([1.078, 1.08, 1.082]);
    expect(niceTicks(0, 10, 5).step).toBe(2);
  });

  it('draws the candles, levels, zones, bands and markers of a figure', () => {
    const set = figureShapes(figure, 480, 220);
    const rects = set.shapes.filter((shape) => shape.kind === 'rect');
    expect(rects.length).toBeGreaterThanOrEqual(60);
    expect(set.shapes.some((shape) => shape.kind === 'text' && shape.text === 'Sweep')).toBe(true);
    expect(set.shapes.some((shape) => shape.kind === 'text' && shape.text === 'London killzone')).toBe(true);
    for (const shape of set.shapes) if (shape.kind === 'rect') expect(shape.x).toBeGreaterThanOrEqual(0);
  });

  it('keeps one scale for bars split across pages, negative values included', () => {
    const items = [
      { label: 'a', value: 2, display: '+2R' },
      { label: 'b', value: -1, display: '-1R' },
    ];
    const scale = barScale(items, 400);
    const whole = barShapes(items, 400, 8, scale);
    const second = barShapes(items.slice(1), 400, 8, scale);
    const width = (set: typeof whole, index: number) => set.shapes.filter((shape) => shape.kind === 'rect')[index]!;
    expect(width(second, 0)).toEqual({ ...width(whole, 1), y: width(second, 0).y });
  });

  it('builds a figure from a generated scenario', () => {
    const bundle = conceptBundle('silver-bullet')!;
    const clean = cleanExample(bundle, scenarioInputs());
    const built = chartFigure(clean.scenario!, clean.timeframe)!;
    expect(built.bars.length).toBeGreaterThan(20);
    expect(built.bars.length).toBeLessThanOrEqual(110);
    expect(built.levels.some((level) => level.label === 'Entry')).toBe(true);
    for (const [open, high, low, close] of built.bars) {
      expect(high).toBeGreaterThanOrEqual(Math.max(open, close) - 1e-9);
      expect(low).toBeLessThanOrEqual(Math.min(open, close) + 1e-9);
    }
  });
});

describe('text and content', () => {
  it('reads inline Markdown and directives', () => {
    expect(markdownInline('A **bold** and *em* `code` [link](https://example.com) :concept[OB]{#order-block}')).toEqual(
      [
        { text: 'A ' },
        { text: 'bold', bold: true },
        { text: ' and ' },
        { text: 'em', italic: true },
        { text: ' ' },
        { text: 'code', code: true },
        { text: ' ' },
        { text: 'link', href: 'https://example.com' },
        { text: ' ' },
        { text: 'OB' },
      ],
    );
    expect(markdownInline('[inside](/concepts/x/)')).toEqual([{ text: 'inside' }]);
  });

  it('reads learner Markdown into blocks', () => {
    const blocks = markdownBlocks(
      '# Plan\n\nTrade **London**.\n\n- one\n- two\n\n1. first\n\n- [x] done\n- [ ] open\n\n> quoted\n\n---',
    );
    expect(blocks.map((block) => block.type)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'checklist',
      'callout',
      'rule',
    ]);
    expect(blocks[4]).toEqual({
      type: 'checklist',
      items: [
        { text: 'done', checked: true },
        { text: 'open', checked: false },
      ],
    });
  });

  it('converts compiled content, keeping emphasis and dropping internal links', () => {
    const bundle = conceptBundle('silver-bullet')!;
    const definition = contentBlocks(bundle.md.definition);
    expect(definition[0]?.type).toBe('paragraph');
    const runs = contentInlines(bundle.md.definition);
    expect(runs.some((run) => run.bold)).toBe(true);
    expect(runs.every((run) => !run.href)).toBe(true);
    expect(runs.map((run) => run.text).join('')).not.toContain('\n');
  });

  it('counts words and makes file names', () => {
    expect(wordCount(sampleDocument(1))).toBeGreaterThan(100);
    expect(fileStem('The Liquidity Guide: pools & sweeps!')).toBe('the-liquidity-guide-pools-sweeps');
    expect(fileStem('سيولة')).toBe('سيولة');
    expect(fileStem('***')).toBe('artifact');
  });
});

describe('other formats', () => {
  it('renders standalone, escaped HTML with scoped styles and SVG charts', () => {
    const html = renderHtml(sampleDocument(1), DEFAULT_RENDER_OPTIONS);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('&lt;tagged&gt;');
    expect(html).not.toContain('<tagged>');
    expect(html).toContain('<svg class="chart"');
    expect(html).toContain('<main class="ila-doc">');
    const { css } = htmlParts(sampleDocument(1), DEFAULT_RENDER_OPTIONS);
    expect(css).toContain('.ila-doc :is(h1,h2,h3,h4,h5)');
    expect(css.split('\n').filter((line) => line.startsWith('.ila-doc') || line.startsWith('@')).length).toBe(
      css.split('\n').filter(Boolean).length,
    );
  });

  it('renders Markdown with tables, task lists and escaped pipes', () => {
    const markdown = renderMarkdown({
      ...sampleDocument(1),
      sections: [
        {
          id: 'a',
          title: 'A',
          level: 1,
          blocks: [
            { type: 'table', columns: [{ label: 'x' }, { label: 'y', align: 'right' }], rows: [['a|b', '1']] },
            { type: 'checklist', items: [{ text: 'done', checked: true }] },
          ],
        },
      ],
    });
    expect(markdown).toContain('| x | y |\n| --- | ---: |\n| a\\|b | 1 |');
    expect(markdown).toContain('- [x] done');
    expect(markdown).toContain('## A');
  });

  it('writes RFC 4180 CSV with a byte order mark and guards formulas', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 'say "hi"'],
          ['=1+1', 'ok'],
        ],
      ),
    ).toBe('﻿a,b\r\n"x,y","say ""hi"""\r\n\'=1+1,ok\r\n');
    expect(ankiText([{ front: 'Q\tone', back: 'A\nline', tags: 'liquidity' }])).toBe(
      '#separator:tab\n#html:false\n#tags column:3\nQ one\tA line\tliquidity\n',
    );
  });

  it('exports every format, and the ZIP carries all of them', () => {
    const document = sampleDocument(1);
    const pdf = exportFile(source(document), 'pdf');
    expect(pdf.name).toBe('liquidity-guide.pdf');
    expect(latin1(pdf.bytes.slice(0, 5))).toBe('%PDF-');
    expect(exportFile(source(document), 'csv').name).toBe('liquidity-guide-flashcards.csv');
    const zip = unzipSync(exportFile(source(document), 'zip').bytes);
    expect(Object.keys(zip).sort()).toEqual([
      'liquidity-guide/data/anki-import.txt',
      'liquidity-guide/data/flashcards.csv',
      'liquidity-guide/liquidity-guide.html',
      'liquidity-guide/liquidity-guide.ila-artifact.json',
      'liquidity-guide/liquidity-guide.md',
      'liquidity-guide/liquidity-guide.pdf',
    ]);
    expect(strFromU8(zip['liquidity-guide/data/anki-import.txt']!)).toContain('What is BSL?\tBuy stops');
    expect(() => exportFile(source({ ...document, datasets: [] }), 'csv')).toThrow(/no data table/);
  });

  it('packages an artifact that the import schema accepts, and rejects tampered ones', async () => {
    const pkg = JSON.parse(JSON.stringify(packageOf(source(sampleDocument(1))))) as unknown;
    expect(ArtifactPackageSchema.safeParse(pkg).success).toBe(true);
    const tampered = JSON.parse(JSON.stringify(pkg)) as {
      artifact: { document: { sections: { blocks: { type: string }[] }[] } };
    };
    tampered.artifact.document.sections[0]!.blocks[0]!.type = 'script';
    expect(ArtifactPackageSchema.safeParse(tampered).success).toBe(false);
    expect(ArtifactPackageSchema.safeParse({ format: 'other' }).success).toBe(false);
    expect(await sha256(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('settings', () => {
  const defaults = defaultSettings('journal-report', { now: T0, zone: 'Africa/Cairo', author: 'Ada', conceptIds: [] });

  it('fills settings from defaults and rejects what does not fit', () => {
    expect(normalizeSettings('journal-report', null, defaults)).toEqual(defaults);
    const normalized = normalizeSettings(
      'journal-report',
      {
        title: 'Mine',
        parts: ['overview', 'nonsense'],
        period: { kind: 'week', week: '2026-W99', days: -4 },
        render: { accent: 'teal', pageSize: 'tabloid' },
      },
      defaults,
    );
    expect(normalized.title).toBe('Mine');
    expect(normalized.parts).toEqual(['overview']);
    expect(normalized.period.kind).toBe('week');
    expect(normalized.period.week).toBe(defaults.period.week);
    expect(normalized.period.days).toBe(1);
    expect(normalized.render.accent).toBe('teal');
    expect(normalized.render.pageSize).toBe('a4');
  });

  it('resolves periods in the learner’s zone', () => {
    expect(resolvePeriod({ ...defaults.period, kind: 'week', week: '2026-W51' }, T0, 'UTC')).toMatchObject({
      start: '2026-12-14',
      end: '2026-12-20',
    });
    expect(resolvePeriod({ ...defaults.period, kind: 'month', month: '2026-02' }, T0, 'UTC')).toMatchObject({
      start: '2026-02-01',
      end: '2026-02-28',
      label: 'February 2026',
    });
    expect(
      resolvePeriod({ ...defaults.period, kind: 'days', days: 7 }, Date.UTC(2026, 11, 16, 23, 30), 'Africa/Cairo'),
    ).toMatchObject({ start: '2026-12-11', end: '2026-12-17' });
    expect(resolvePeriod({ ...defaults.period, kind: 'all' }, T0, 'UTC')).toMatchObject({ start: null, end: null });
  });
});
