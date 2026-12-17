/**
 * Market-data CSV import: decoding, delimiters and headers, the column guess for common exports, every timestamp
 * format and time zones (with daylight saving), row checks and repairs, sorting and duplicates, the base timeframe,
 * gaps that are not weekends, chunking and the checksum.
 */

import { describe, expect, it } from 'vitest';
import {
  checksumBars,
  chunkBars,
  decodeCsv,
  detectTimeFormat,
  detectTimeframe,
  findGaps,
  guessColumns,
  parseOhlcv,
  readCsv,
  type OhlcvMapping,
} from '@/engines/importers';
import { zonedWallToUtc } from '@/engines/core/zones';
import { checkBars, readCsvFile, releaseCsvFile } from '@/workers/import-client';

const mapping = (table: ReturnType<typeof readCsv>, patch: Partial<OhlcvMapping> = {}): OhlcvMapping => ({
  columns: guessColumns(table),
  timeFormat: 'auto',
  timeZone: 'UTC',
  priceScale: 1,
  decimalSeparator: table.dialect.decimalSeparator,
  ...patch,
});

describe('reading files', () => {
  it('decodes UTF-8, UTF-16 with a byte-order mark, and Windows-1252', () => {
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...'a,b'].flatMap((char) => [char.charCodeAt(0), 0])]);
    expect(decodeCsv(utf16.buffer)).toEqual({ text: 'a,b', encoding: 'utf-16le' });
    expect(decodeCsv(new TextEncoder().encode('é,1').buffer).encoding).toBe('utf-8');
    expect(decodeCsv(new Uint8Array([0xe9, 0x2c, 0x31]).buffer)).toEqual({ text: 'é,1', encoding: 'windows-1252' });
  });

  it('reads a MetaTrader export: tab-separated, bracketed header, separate date and time', () => {
    const text = [
      '<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>',
      '2025.01.14\t09:30:00\t1.02512\t1.02530\t1.02500\t1.02521\t120\t0\t2',
      '2025.01.14\t09:31:00\t1.02521\t1.02540\t1.02515\t1.02533\t98\t0\t2',
    ].join('\n');
    const table = readCsv(text);
    expect(table.dialect).toMatchObject({ delimiter: '\t', hasHeader: true, decimalSeparator: '.' });
    expect(guessColumns(table)).toEqual({
      date: 'DATE',
      time: 'TIME',
      open: 'OPEN',
      high: 'HIGH',
      low: 'LOW',
      close: 'CLOSE',
      volume: 'TICKVOL',
    });
    const result = parseOhlcv(table, mapping(table));
    expect(result.timeFormat).toBe('ymd');
    expect(result.bars.length).toBe(2);
    expect(result.bars.t[0]).toBe(Date.UTC(2025, 0, 14, 9, 30));
    expect(result.bars.v[1]).toBe(98);
    expect(result.baseTimeframe).toBe('M1');
  });

  it('reads a headerless HistData file by position, with compact timestamps and semicolons', () => {
    const text = '20250114 170000;1.02512;1.02530;1.02500;1.02521;0\n20250114 170100;1.02521;1.02540;1.02515;1.02533;0';
    const table = readCsv(text);
    expect(table.dialect).toMatchObject({ delimiter: ';', hasHeader: false });
    expect(guessColumns(table)).toMatchObject({ time: 'Column 1', open: 'Column 2', close: 'Column 5' });
    const result = parseOhlcv(table, mapping(table, { timeZone: 'America/New_York' }));
    expect(result.timeFormat).toBe('compact');
    expect(result.bars.t[0]).toBe(Date.UTC(2025, 0, 14, 22, 0));
  });

  it('reads European decimals and unix seconds', () => {
    const text =
      'time;open;high;low;close\n1736865000;1,0251;1,0253;1,0250;1,0252\n1736865060;1,0252;1,0254;1,0251;1,0253';
    const table = readCsv(text);
    expect(table.dialect.decimalSeparator).toBe(',');
    const result = parseOhlcv(table, mapping(table));
    expect(result.timeFormat).toBe('unix-s');
    expect(result.bars.o[0]).toBe(1.0251);
    expect(result.bars.t[1]).toBe(1736865060000);
  });
});

describe('timestamps', () => {
  it('detects each format, and tells day-first from month-first', () => {
    expect(detectTimeFormat(['2025-01-14T09:30:00Z'])).toBe('ymd');
    expect(detectTimeFormat(['1736865000000'])).toBe('unix-ms');
    expect(detectTimeFormat(['14.01.2025 09:30', '15.01.2025 09:30'])).toBe('dmy');
    expect(detectTimeFormat(['01/14/2025 09:30'])).toBe('mdy');
    expect(detectTimeFormat(['02/03/2025 09:30'])).toBe('mdy');
    expect(detectTimeFormat(['02.03.2025 09:30'])).toBe('dmy');
    expect(detectTimeFormat(['yesterday'])).toBeNull();
  });

  it('places wall-clock times in their zone, through daylight saving changes', () => {
    expect(zonedWallToUtc(Date.UTC(2025, 0, 14, 9, 30), 'America/New_York')).toBe(Date.UTC(2025, 0, 14, 14, 30));
    expect(zonedWallToUtc(Date.UTC(2025, 6, 14, 9, 30), 'America/New_York')).toBe(Date.UTC(2025, 6, 14, 13, 30));
    expect(zonedWallToUtc(Date.UTC(2025, 6, 14, 0, 0), 'Europe/Athens')).toBe(Date.UTC(2025, 6, 13, 21, 0));
    // A time with its own offset ignores the zone.
    const table = readCsv('time,open,high,low,close\n2025-01-14T09:30:00+02:00,1,1,1,1');
    expect(parseOhlcv(table, mapping(table, { timeZone: 'Asia/Tokyo' })).bars.t[0]).toBe(Date.UTC(2025, 0, 14, 7, 30));
  });
});

describe('checks', () => {
  it('reports unreadable rows, repairs bars that do not contain their open and close, and drops duplicates', () => {
    const text = [
      'time,open,high,low,close,volume',
      '2025-01-14 09:32,1.2,1.3,1.1,1.25,5',
      '2025-01-14 09:30,1.2,1.3,1.1,1.25,5',
      'not a time,1.2,1.3,1.1,1.25,5',
      '2025-01-14 09:31,1.2,1.21,1.1,1.25,5',
      '2025-01-14 09:33,1.2,1.0,1.1,1.05,5',
      '2025-01-14 09:30,9,9,9,9,9',
      '2025-01-14 09:34,abc,1.3,1.1,1.25,5',
    ].join('\n');
    const table = readCsv(text);
    const result = parseOhlcv(table, mapping(table));
    expect(result.errorCount).toBe(3);
    expect(result.errors.map((error) => error.row)).toEqual([4, 6, 8]);
    expect(result.errors[0]!.message).toMatch(/Can’t read the time/);
    expect(result.errors[1]!.message).toMatch(/high 1 is below the low/);
    expect(result.errors[2]!.message).toMatch(/open “abc” is not a price/);
    expect(result.repaired).toBe(1);
    expect(result.duplicates).toBe(1);
    expect([...result.bars.t]).toEqual([0, 1, 2].map((minute) => Date.UTC(2025, 0, 14, 9, 30 + minute)));
    expect(result.bars.o[0]).toBe(1.2);
    expect(result.bars.h[1]).toBe(1.25);
  });

  it('needs the price and time columns and a known zone', () => {
    const table = readCsv('alpha,beta\n1,2');
    expect(parseOhlcv(table, mapping(table)).errors[0]!.message).toMatch(/Choose the open column/);
    const priced = readCsv('time,open,high,low,close\n2025-01-14 09:30,1,1,1,1');
    expect(parseOhlcv(priced, mapping(priced, { timeZone: 'Mars/Olympus' })).errors[0]!.message).toMatch(
      /Unknown time zone/,
    );
  });

  it('scales integer-encoded prices', () => {
    const table = readCsv('time,open,high,low,close\n2025-01-14 09:30,102512,102530,102500,102521');
    expect(parseOhlcv(table, mapping(table, { priceScale: 0.00001 })).bars.c[0]).toBeCloseTo(1.02521, 10);
  });
});

describe('timeframes, gaps and storage', () => {
  const minutes = (count: number, step: number, start = Date.UTC(2025, 0, 14)) =>
    Float64Array.from({ length: count }, (_, index) => start + index * step * 60_000);

  it('detects the base timeframe from the commonest spacing', () => {
    expect(detectTimeframe(minutes(100, 5))).toBe('M5');
    expect(detectTimeframe(minutes(100, 60))).toBe('H1');
    expect(detectTimeframe(minutes(100, 7))).toBeNull();
  });

  it('finds gaps but not weekends', () => {
    const friday = Date.UTC(2025, 0, 17, 21, 58);
    const times = Float64Array.from([
      friday,
      friday + 60_000,
      Date.UTC(2025, 0, 19, 22, 0),
      Date.UTC(2025, 0, 19, 22, 1),
      Date.UTC(2025, 0, 20, 3, 0),
    ]);
    expect(findGaps(times, 60_000)).toEqual([{ from: Date.UTC(2025, 0, 19, 22, 2), to: Date.UTC(2025, 0, 20, 3, 0) }]);
  });

  it('chunks bars and gives the same bars the same checksum', () => {
    const table = readCsv(
      ['time,open,high,low,close', ...Array.from({ length: 5 }, (_, i) => `2025-01-14 09:3${i},1,2,0.5,1.5`)].join(
        '\n',
      ),
    );
    const { bars } = parseOhlcv(table, mapping(table));
    const chunks = chunkBars(bars, 2);
    expect(chunks.map((chunk) => chunk.length)).toEqual([2, 2, 1]);
    expect(chunks[1]).toMatchObject({
      index: 1,
      start: Date.UTC(2025, 0, 14, 9, 32),
      end: Date.UTC(2025, 0, 14, 9, 33),
    });
    const again = parseOhlcv(table, mapping(table)).bars;
    expect(checksumBars(again)).toBe(checksumBars(bars));
    expect(checksumBars(bars)).toMatch(/^[0-9a-f]{16}$/);
    bars.c[4] = 1.6;
    expect(checksumBars(bars)).not.toBe(checksumBars(again));
  });
});

describe('the import client', () => {
  it('reads a file into a preview and checks its bars with their checksum (on the main thread without workers)', async () => {
    const lines = [
      'time,open,high,low,close',
      ...Array.from({ length: 8 }, (_, i) => `2025-01-14 09:3${i},1,2,0.5,1.5`),
    ];
    const preview = await readCsvFile(new Blob([lines.join('\n')], { type: 'text/csv' }));
    expect(preview).toMatchObject({ header: ['time', 'open', 'high', 'low', 'close'], rowCount: 8 });
    expect(preview.rows).toHaveLength(5);
    expect(preview.columns).toMatchObject({ time: 'time', open: 'open', close: 'close' });
    const checked = await checkBars({
      columns: preview.columns,
      timeFormat: 'auto',
      timeZone: 'UTC',
      priceScale: 1,
      decimalSeparator: preview.dialect.decimalSeparator,
    });
    expect(checked.result.bars.length).toBe(8);
    expect(checked.checksum).toBe(checksumBars(checked.result.bars));
    releaseCsvFile();
    await expect(
      checkBars({
        columns: preview.columns,
        timeFormat: 'auto',
        timeZone: 'UTC',
        priceScale: 1,
        decimalSeparator: '.',
      }),
    ).rejects.toThrow('Choose the file again.');
  });
});
