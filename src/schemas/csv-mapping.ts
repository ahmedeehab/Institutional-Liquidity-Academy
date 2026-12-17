/** Saved CSV mapping profiles for journal and market-data imports. */

import * as z from './zod';
import { OHLCV_TIME_FORMATS } from '@/engines/importers/options';
import {
  IMPORT_TRADE_KINDS,
  JOURNAL_IMPORT_FIELDS,
  OHLCV_IMPORT_FIELDS,
  REQUIRED_JOURNAL_FIELDS,
  type JournalCsvMapping,
  type MarketDataCsvMapping,
} from '@/engines/importers/types';
import type { Assert, Same } from './assert';
import { TimeframeIdSchema } from './primitives';

const CsvDialectSchema = z.strictObject({
  delimiter: z.enum([',', ';', '\t', '|']),
  hasHeader: z.boolean(),
  decimalSeparator: z.enum(['.', ',']),
  encoding: z.enum(['utf-8', 'utf-16le', 'windows-1252']),
});

const DateTimeFormatSchema = z.strictObject({ pattern: z.string().min(1), timeZone: z.string().min(1) });

const words = z.array(z.string().trim().min(1).max(40)).max(20);

export const JournalCsvMappingSchema = z
  .strictObject({
    id: z.string().min(1).max(80),
    name: z.string().trim().min(1).max(60),
    columns: z.partialRecord(z.enum(JOURNAL_IMPORT_FIELDS), z.string().min(1).max(200)),
    timeFormat: z.enum(OHLCV_TIME_FORMATS),
    timeZone: z.string().min(1).max(64),
    decimalSeparator: z.enum(['.', ',']),
    directionValues: z.strictObject({ long: words.min(1), short: words.min(1) }),
    defaultKind: z.enum(IMPORT_TRADE_KINDS),
    account: z.string().trim().max(60),
    currency: z.string().trim().min(1).max(8),
  })
  .superRefine((mapping, ctx) => {
    for (const required of REQUIRED_JOURNAL_FIELDS) {
      if (mapping.columns[required] === undefined) {
        ctx.addIssue({ code: 'custom', path: ['columns', required], message: `column for "${required}" is required` });
      }
    }
  });

export const MarketDataCsvMappingSchema = z
  .strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    dialect: CsvDialectSchema,
    dateTime: DateTimeFormatSchema,
    columns: z.partialRecord(z.enum(OHLCV_IMPORT_FIELDS), z.string().min(1)),
    timeframe: TimeframeIdSchema,
    instrument: z.string().min(1),
    priceScale: z.number().positive(),
  })
  .superRefine((mapping, ctx) => {
    for (const required of ['open', 'high', 'low', 'close'] as const) {
      if (mapping.columns[required] === undefined) {
        ctx.addIssue({ code: 'custom', path: ['columns', required], message: `column for "${required}" is required` });
      }
    }
    if (mapping.columns.time === undefined && mapping.columns.date === undefined) {
      ctx.addIssue({ code: 'custom', path: ['columns'], message: 'map a time or date column' });
    }
  });

type _Journal = Assert<Same<z.output<typeof JournalCsvMappingSchema>, JournalCsvMapping>>;
type _Market = Assert<Same<z.output<typeof MarketDataCsvMappingSchema>, MarketDataCsvMapping>>;
