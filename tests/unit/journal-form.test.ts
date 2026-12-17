import { describe, expect, it } from 'vitest';
import { deriveEntry, newEntryData, type JournalEntryData } from '@/engines/journal';
import { entryFormSchema } from '@/features/journal/lib/form-schema';
import {
  entryToForm,
  formToEntry,
  fromLocalInput,
  readField,
  toLocalInput,
  validateEntryForm,
  type EntryFormValues,
} from '@/features/journal/lib/form';
import { compactQuery, journalQuery, readJournalQuery } from '@/features/journal/lib/url';
import { bestMapping, readMappings } from '@/features/journal/lib/mappings';
import { readCustomTags } from '@/features/journal/lib/tags';
import { markdownToText, parseMarkdown, parseInline, safeHref } from '@/lib/markdown';
import type { JournalCsvMapping } from '@/engines/importers/types';

const T = Date.UTC(2026, 11, 16, 14, 30);
const ZONE = 'Africa/Cairo';

function entry(overrides: Partial<JournalEntryData> = {}): JournalEntryData {
  return deriveEntry({
    ...newEntryData({ instrument: 'EURUSD', currency: 'USD', at: T }),
    entries: [{ price: 1.08, quantity: 1, time: T }],
    exits: [{ price: 1.084, quantity: 1, time: T + 3_600_000 }],
    stopLoss: 1.078,
    targets: [1.086],
    ...overrides,
  });
}

describe('the entry form', () => {
  it('reads typed numbers and local times', () => {
    expect(readField('1,0850')).toBe(1.085);
    expect(readField(' 2 ')).toBe(2);
    expect(readField('')).toBeNull();
    expect(readField('abc')).toBeNaN();
    expect(toLocalInput(T, ZONE)).toBe('2026-12-16T16:30');
    expect(fromLocalInput('2026-12-16T16:30', ZONE)).toBe(T);
    expect(fromLocalInput('16/12/2026', ZONE)).toBeNull();
  });

  it('round-trips an entry through the form', () => {
    const original = entry({
      mistakes: ['fomo'],
      notes: '## Plan',
      context: { ...entry().context, conditions: ['news'] },
    });
    const values = entryToForm(original, ZONE);
    expect(entryFormSchema.safeParse(values).success).toBe(true);
    const back = deriveEntry(formToEntry(values, original, { timeZone: ZONE, playbookId: null, grade: null }));
    expect(back.entries).toEqual(original.entries);
    expect(back.exits).toEqual(original.exits);
    expect(back.outcome.rMultiple).toBe(original.outcome.rMultiple);
    expect(back.context.conditions).toEqual(['news']);
    expect(back.mistakes).toEqual(['fomo']);
    expect(back.notes).toBe('## Plan');
  });

  it('checks fills, sizes, the stop’s side and targets across fields', () => {
    const values: EntryFormValues = {
      ...entryToForm(entry(), ZONE),
      exits: [{ price: '1.084', quantity: '2', time: '2026-12-16T15:00' }],
      stopLoss: '1.09',
      targets: [{ price: '1.07' }],
      riskPercent: '140',
    };
    const paths = validateEntryForm(values, ZONE).map((issue) => issue.path);
    expect(paths).toEqual(
      expect.arrayContaining(['exits', 'exits.0.time', 'stopLoss', 'targets.0.price', 'riskPercent']),
    );
    expect(validateEntryForm(entryToForm(entry(), ZONE), ZONE)).toEqual([]);
    // A plan needs its time.
    expect(validateEntryForm({ ...entryToForm(entry({ entries: [], exits: [] }), ZONE), at: '' }, ZONE)[0]?.path).toBe(
      'at',
    );
  });

  it('keeps a cancelled trade cancelled and un-cancels it', () => {
    const values = { ...entryToForm(entry(), ZONE), cancelled: true };
    expect(deriveEntry(formToEntry(values, entry(), { timeZone: ZONE, playbookId: null, grade: null })).status).toBe(
      'cancelled',
    );
    const cancelled = { ...entry(), status: 'cancelled' as const };
    expect(
      deriveEntry(
        formToEntry({ ...values, cancelled: false }, cancelled, { timeZone: ZONE, playbookId: null, grade: null }),
      ).status,
    ).toBe('closed');
  });
});

describe('the journal URL', () => {
  it('writes and reads the filter, with dates as local days', () => {
    const state = readJournalQuery(
      new URLSearchParams(
        'from=2026-12-01&to=2026-12-16&kind=live,bogus&window=outside&session=London&q=sweep&sort=best-r',
      ),
      ZONE,
    );
    expect(state.sort).toBe('best-r');
    expect(state.filter).toMatchObject({ kinds: ['live'], windows: ['outside'], sessions: ['London'], text: 'sweep' });
    expect(state.filter.from).toBe(Date.UTC(2026, 10, 30, 22, 0));
    expect(state.filter.to).toBe(Date.UTC(2026, 11, 16, 22, 0) - 1);
    expect(compactQuery(journalQuery(state, ZONE))).toEqual({
      q: 'sweep',
      from: '2026-12-01',
      to: '2026-12-16',
      kind: 'live',
      session: 'London',
      window: 'outside',
      sort: 'best-r',
    });
  });
});

describe('saved journal settings', () => {
  const mapping: JournalCsvMapping = {
    id: 'm1',
    name: 'MT5',
    columns: { symbol: 'Symbol', direction: 'Type', quantity: 'Volume', openTime: 'Time', entryPrice: 'Price' },
    timeFormat: 'auto',
    timeZone: 'UTC',
    decimalSeparator: '.',
    directionValues: { long: ['buy'], short: ['sell'] },
    defaultKind: 'live',
    account: '',
    currency: 'USD',
  };

  it('reads stored values through their schemas, dropping what does not fit', async () => {
    expect(await readMappings([mapping, { id: 'broken' }])).toEqual([]);
    expect(await readMappings([mapping])).toEqual([mapping]);
    expect(await readMappings(undefined)).toEqual([]);
    expect(readCustomTags([{ id: 'x', category: 'setup', label: 'X' }])).toHaveLength(1);
    expect(readCustomTags('nonsense')).toEqual([]);
  });

  it('picks the saved mapping whose columns the file has', () => {
    expect(bestMapping([mapping], ['Time', 'Symbol', 'Type', 'Volume', 'Price', 'Profit'])).toBe(mapping);
    expect(bestMapping([mapping], ['Date', 'Symbol'])).toBeNull();
  });
});

describe('notes in Markdown', () => {
  it('builds headings, lists, quotes, code and emphasis without passing HTML through', () => {
    const nodes = parseMarkdown('# Plan\n\n- **Draw**: the *Asian* high\n- `1.0850`\n\n> trap\n\n<script>x</script>');
    expect(nodes.map((node) => (node.type === 'element' ? node.tagName : node.type))).toEqual([
      'h3',
      'ul',
      'blockquote',
      'p',
    ]);
    const paragraph = nodes[3]!;
    expect(paragraph.type === 'element' && paragraph.children[0]).toEqual({
      type: 'text',
      value: '<script>x</script>',
    });
  });

  it('keeps links to web pages and the app only', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('/concepts/x/')).toBe('/concepts/x/');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('//evil.example')).toBeNull();
    expect(parseInline('[open](javascript:void0)')).toEqual([{ type: 'text', value: 'open' }]);
    // Anything that is not a well-formed link stays text.
    expect(parseInline('[open](javascript:alert(1))')).toEqual([
      { type: 'text', value: '[open](javascript:alert(1))' },
    ]);
    expect(parseInline('snake_case_name')).toEqual([{ type: 'text', value: 'snake_case_name' }]);
    expect(markdownToText('## Plan\n\n- **Draw** [high](/x)', 100)).toBe('Plan Draw high');
  });
});
