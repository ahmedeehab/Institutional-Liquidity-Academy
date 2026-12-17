/**
 * The entry editor's Zod schema (Blueprint §15.1 entry editor: React Hook Form with Zod). It checks each field's
 * shape and length; the checks across fields (fills, sizes, the stop's side) are in `form.ts`. Loaded with the first
 * check, so the editor opens without Zod.
 */

import { LIQUIDITY_CLASSES, MARKET_CONDITIONS, PD_ARRAY_TYPES, TIMEFRAME_IDS } from '@/engines/core';
import { EXIT_REASONS } from '@/engines/execution/types';
import { JOURNAL_SESSIONS } from '@/engines/journal/derive';
import { ENTRY_TIMINGS, REVIEW_STATUSES, STOP_PLACEMENTS } from '@/engines/journal/types';
import { TRADE_KINDS } from '@/engines/statistics/types';
import type { Assert, Same } from '@/schemas/assert';
import * as z from '@/schemas/zod';
import { MAX_FILLS, MAX_NOTES, MAX_RULE_BREAKS, MAX_TARGETS, type EntryFormValues } from './form';

const fill = z.object({ price: z.string(), quantity: z.string(), time: z.string() });
const blankOr = <T extends readonly [string, ...string[]]>(values: T) => z.union([z.literal(''), z.enum(values)]);
const notes = z.string().max(MAX_NOTES, `Use at most ${MAX_NOTES.toLocaleString('en-US')} characters.`);

export const entryFormSchema = z.object({
  kind: z.enum(TRADE_KINDS),
  instrument: z
    .string()
    .trim()
    .min(1, 'Enter the instrument.')
    .max(24, 'Use at most 24 characters.')
    .regex(/^[A-Za-z0-9._/-]+$/, 'Use letters, digits, dots, slashes or dashes.'),
  direction: z.enum(['long', 'short']),
  cancelled: z.boolean(),
  at: z.string(),
  entries: z.array(fill).max(MAX_FILLS),
  exits: z.array(fill).max(MAX_FILLS),
  stopLoss: z.string(),
  targets: z.array(z.object({ price: z.string() })).max(MAX_TARGETS),
  pointValue: z.string(),
  riskAmount: z.string(),
  riskPercent: z.string(),
  fees: z.string(),
  currency: z.string().trim().min(1, 'Enter the currency.').max(8),
  session: blankOr(JOURNAL_SESSIONS),
  conditions: z.array(z.enum(MARKET_CONDITIONS)).max(MARKET_CONDITIONS.length),
  htfBias: blankOr(['bullish', 'bearish', 'neutral'] as const),
  drawOnLiquidity: z.string().max(200, 'Use at most 200 characters.'),
  triggerClassification: blankOr(LIQUIDITY_CLASSES),
  pdArray: blankOr(PD_ARRAY_TYPES),
  timeframes: z.array(z.enum(TIMEFRAME_IDS)).max(8),
  stopPlacement: blankOr(STOP_PLACEMENTS),
  entryTiming: blankOr(ENTRY_TIMINGS),
  playbookVersionId: z.string(),
  checklist: z.record(z.string(), z.boolean()),
  plannedR: z.string(),
  maeR: z.string(),
  mfeR: z.string(),
  exitReason: blankOr(EXIT_REASONS),
  preTradeState: z.string().max(500, 'Use at most 500 characters.'),
  emotions: z.array(z.string()).max(30),
  ruleBreaks: z.array(z.string().trim().min(1).max(160)).max(MAX_RULE_BREAKS),
  confidence: z.union([z.literal(''), z.enum(['1', '2', '3', '4', '5'])]),
  tags: z.array(z.string()).max(60),
  mistakes: z.array(z.string()).max(40),
  conceptIds: z.array(z.string()).max(40),
  notes,
  reviewStatus: z.enum(REVIEW_STATUSES),
  reviewNotes: notes,
  lessonsLearned: notes,
});

type _Values = Assert<Same<z.input<typeof entryFormSchema>, EntryFormValues>>;
