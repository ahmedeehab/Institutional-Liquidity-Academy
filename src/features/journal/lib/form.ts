/**
 * The entry editor's form (React Hook Form with Zod, Blueprint §15.1): what each field holds while it is typed (numbers
 * and times as text), the checks on submit, and the conversions between a stored entry and the form.
 */

import type { Bias, Direction, LiquidityClass, MarketCondition, PdArrayType, TimeframeId } from '@/engines/core';
import { zonedWallToUtc, zoneOffsetAt } from '@/engines/core/zones';
import type { ExitReason } from '@/engines/execution/types';
import { SETUP_GRADES } from '@/engines/grading/types';
import { averagePrice, totalQuantity, type JOURNAL_SESSIONS } from '@/engines/journal/derive';
import type { EntryTiming, JournalEntryData, JournalFill, ReviewStatus, StopPlacement } from '@/engines/journal/types';
import type { JournalRuleInput } from '@/engines/playbook/journal';
import type { TradeKind } from '@/engines/statistics/types';

export const MAX_NOTES = 20_000;
export const MAX_FILLS = 20;
export const MAX_TARGETS = 5;
export const MAX_RULE_BREAKS = 20;
const EPSILON = 1e-9;

// ---- Text ⇄ values ---------------------------------------------------------------------------------------

/** A number typed in a field ("1.0850", "1,0850", " 2 "); null when empty, NaN when unreadable. */
export function readField(value: string | undefined): number | null {
  const clean = (value ?? '').trim().replace(/\s/g, '');
  if (!clean) return null;
  const normalised = /^-?\d+,\d+$/.test(clean) ? clean.replace(',', '.') : clean.replace(/,/g, '');
  const number = Number(normalised);
  return Number.isFinite(number) ? number : Number.NaN;
}

/** An instant as a datetime-local value in a zone: "2026-12-16T09:30". */
export function toLocalInput(time: number, timeZone: string): string {
  return new Date(time + zoneOffsetAt(time, timeZone)).toISOString().slice(0, 16);
}

/** A datetime-local value in a zone as an instant; null when it does not read. */
export function fromLocalInput(value: string, timeZone: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const wall = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  );
  return Number.isNaN(wall) ? null : zonedWallToUtc(wall, timeZone);
}

const formatNumber = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value) ? '' : String(Number(value.toPrecision(12)));

// ---- The form's shape ---------------------------------------------------------------------------------

/** A fill as typed: price, size and a datetime-local time. */
export type FillValues = {
  price: string;
  quantity: string;
  time: string;
};

/**
 * The editor's values, as the fields hold them (numbers and times as text, empty choices as ''). The Zod schema that
 * checks them on submit is in `form-schema.ts`, loaded with the first check so the page opens without Zod.
 */
// A type alias, not an interface: React Hook Form needs the implicit index signature to read field paths.
export type EntryFormValues = {
  kind: TradeKind;
  instrument: string;
  direction: Direction;
  cancelled: boolean;
  at: string;
  entries: FillValues[];
  exits: FillValues[];
  stopLoss: string;
  targets: { price: string }[];
  pointValue: string;
  riskAmount: string;
  riskPercent: string;
  fees: string;
  currency: string;
  session: '' | (typeof JOURNAL_SESSIONS)[number];
  conditions: MarketCondition[];
  htfBias: '' | Bias;
  drawOnLiquidity: string;
  triggerClassification: '' | LiquidityClass;
  pdArray: '' | PdArrayType;
  timeframes: TimeframeId[];
  stopPlacement: '' | StopPlacement;
  entryTiming: '' | EntryTiming;
  playbookVersionId: string;
  checklist: Record<string, boolean>;
  plannedR: string;
  maeR: string;
  mfeR: string;
  exitReason: '' | ExitReason;
  preTradeState: string;
  emotions: string[];
  ruleBreaks: string[];
  confidence: '' | '1' | '2' | '3' | '4' | '5';
  tags: string[];
  mistakes: string[];
  conceptIds: string[];
  notes: string;
  reviewStatus: ReviewStatus;
  reviewNotes: string;
  lessonsLearned: string;
};

/** The figures in the form, read leniently (for the live summary while typing). */
export function formFills(
  fills: readonly { price: string; quantity: string; time: string }[],
  timeZone: string,
): JournalFill[] {
  const result: JournalFill[] = [];
  for (const fill of fills) {
    const price = readField(fill.price);
    const quantity = readField(fill.quantity);
    const time = fromLocalInput(fill.time, timeZone);
    if (price !== null && quantity !== null && time !== null && price > 0 && quantity > 0)
      result.push({ price, quantity, time });
  }
  return result;
}

/**
 * The form's checks across fields: readable numbers and times, exits that do not exceed the entries, a stop on the
 * losing side of the entry and targets on the winning side.
 */
export function validateEntryForm(values: EntryFormValues, timeZone: string): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const positive = (path: string, text: string, label: string, required = false) => {
    const value = readField(text);
    if (value === null) {
      if (required) issues.push({ path, message: `Enter the ${label}.` });
    } else if (Number.isNaN(value) || value <= 0) issues.push({ path, message: `Enter a ${label} above zero.` });
    return value;
  };
  const checkFills = (name: 'entries' | 'exits') =>
    values[name].forEach((fill, index) => {
      positive(`${name}.${index}.price`, fill.price, 'price', true);
      positive(`${name}.${index}.quantity`, fill.quantity, 'size', true);
      if (fromLocalInput(fill.time, timeZone) === null)
        issues.push({ path: `${name}.${index}.time`, message: 'Enter the date and time.' });
    });
  checkFills('entries');
  checkFills('exits');
  const entries = formFills(values.entries, timeZone);
  const exits = formFills(values.exits, timeZone);
  if (values.exits.length > 0 && values.entries.length === 0)
    issues.push({ path: 'exits', message: 'Add the entry before the exit.' });
  if (totalQuantity(exits) > totalQuantity(entries) + EPSILON)
    issues.push({ path: 'exits', message: 'The exits add up to more than the size entered.' });
  const firstEntry = entries.length > 0 ? Math.min(...entries.map((fill) => fill.time)) : null;
  exits.forEach((fill, index) => {
    if (firstEntry !== null && fill.time < firstEntry)
      issues.push({ path: `exits.${index}.time`, message: 'An exit cannot come before the first entry.' });
  });
  if (values.entries.length === 0 && fromLocalInput(values.at, timeZone) === null)
    issues.push({ path: 'at', message: 'Enter the date and time.' });

  const average = averagePrice(entries);
  const sign = values.direction === 'long' ? 1 : -1;
  const stop = positive('stopLoss', values.stopLoss, 'stop');
  if (stop !== null && !Number.isNaN(stop) && stop > 0 && average !== null && (average - stop) * sign <= 0)
    issues.push({
      path: 'stopLoss',
      message:
        values.direction === 'long'
          ? 'For a long, the stop sits below the entry.'
          : 'For a short, the stop sits above the entry.',
    });
  values.targets.forEach((target, index) => {
    const price = positive(`targets.${index}.price`, target.price, 'target');
    if (price !== null && !Number.isNaN(price) && price > 0 && average !== null && (price - average) * sign <= 0)
      issues.push({
        path: `targets.${index}.price`,
        message:
          values.direction === 'long'
            ? 'For a long, targets sit above the entry.'
            : 'For a short, targets sit below the entry.',
      });
  });
  positive('pointValue', values.pointValue, 'point value');
  const risk = readField(values.riskAmount);
  if (risk !== null && (Number.isNaN(risk) || risk < 0))
    issues.push({ path: 'riskAmount', message: 'Enter an amount of zero or more.' });
  const percent = readField(values.riskPercent);
  if (percent !== null && (Number.isNaN(percent) || percent < 0 || percent > 100))
    issues.push({ path: 'riskPercent', message: 'Enter a percentage from 0 to 100.' });
  if (Number.isNaN(readField(values.fees))) issues.push({ path: 'fees', message: 'Enter the fees as a number.' });
  const planned = readField(values.plannedR);
  if (planned !== null && (Number.isNaN(planned) || planned <= 0 || planned > 100))
    issues.push({ path: 'plannedR', message: 'Enter a reward above zero, in R.' });
  for (const name of ['maeR', 'mfeR'] as const) {
    const value = readField(values[name]);
    if (value !== null && (Number.isNaN(value) || value < 0 || value > 1_000))
      issues.push({ path: name, message: 'Enter an excursion of zero or more, in R.' });
  }
  return issues;
}

// ---- Entry ⇄ form ---------------------------------------------------------------------------------------

/** The form's values for an entry. */
export function entryToForm(entry: JournalEntryData, timeZone: string): EntryFormValues {
  const fill = (item: JournalFill) => ({
    price: formatNumber(item.price),
    quantity: formatNumber(item.quantity),
    time: toLocalInput(item.time, timeZone),
  });
  return {
    kind: entry.kind,
    instrument: entry.instrument,
    direction: entry.direction,
    cancelled: entry.status === 'cancelled',
    at: toLocalInput(entry.openedAt, timeZone),
    entries: entry.entries.map(fill),
    exits: entry.exits.map(fill),
    stopLoss: formatNumber(entry.stopLoss),
    targets: entry.targets.map((price) => ({ price: formatNumber(price) })),
    pointValue: formatNumber(entry.pointValue),
    riskAmount: formatNumber(entry.riskAmount),
    riskPercent: formatNumber(entry.riskPercent),
    fees: entry.outcome.fees ? formatNumber(entry.outcome.fees) : '',
    currency: entry.currency,
    session: (entry.context.session ?? '') as EntryFormValues['session'],
    conditions: [...entry.context.conditions],
    htfBias: entry.context.htfBias ?? '',
    drawOnLiquidity: entry.context.drawOnLiquidity ?? '',
    triggerClassification: entry.context.triggerClassification ?? '',
    pdArray: entry.context.pdArray ?? '',
    timeframes: [...entry.context.timeframes],
    stopPlacement: entry.context.stopPlacement ?? '',
    entryTiming: entry.context.entryTiming ?? '',
    playbookVersionId: entry.plan.playbookVersionId ?? '',
    checklist: { ...entry.plan.checklist },
    plannedR: formatNumber(entry.plan.plannedR),
    maeR: formatNumber(entry.outcome.maeR),
    mfeR: formatNumber(entry.outcome.mfeR),
    exitReason: entry.outcome.exitReason ?? '',
    preTradeState: entry.psychology.preTradeState ?? '',
    emotions: [...entry.psychology.emotions],
    ruleBreaks: [...entry.psychology.ruleBreaks],
    confidence:
      entry.psychology.confidence === null
        ? ''
        : (String(entry.psychology.confidence) as EntryFormValues['confidence']),
    tags: [...entry.tags],
    mistakes: [...entry.mistakes],
    conceptIds: [...entry.conceptIds],
    notes: entry.notes,
    reviewStatus: entry.review.status,
    reviewNotes: entry.review.notes,
    lessonsLearned: entry.review.lessonsLearned,
  };
}

const orNull = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);

/**
 * The entry a submitted form describes, over the entry it edits (which keeps what the form does not show: its source,
 * scenario and pictures). The setup grade comes from `grade` (the rubric's verdict on the checklist).
 */
export function formToEntry(
  values: EntryFormValues,
  base: JournalEntryData,
  options: { timeZone: string; playbookId: string | null; grade: JournalEntryData['plan']['grade'] },
): JournalEntryData {
  const entries = formFills(values.entries, options.timeZone).sort((a, b) => a.time - b.time);
  const exits = formFills(values.exits, options.timeZone).sort((a, b) => a.time - b.time);
  const at = fromLocalInput(values.at, options.timeZone) ?? base.openedAt;
  const confidence = values.confidence === '' ? null : (Number(values.confidence) as 1 | 2 | 3 | 4 | 5);
  return {
    ...base,
    kind: values.kind,
    status: values.cancelled ? 'cancelled' : base.status === 'cancelled' ? 'planned' : base.status,
    instrument: values.instrument.trim().toUpperCase(),
    direction: values.direction,
    entries,
    exits,
    openedAt: entries[0]?.time ?? at,
    stopLoss: orNull(readField(values.stopLoss)),
    targets: values.targets
      .map((target) => orNull(readField(target.price)))
      .filter((price): price is number => price !== null && price > 0),
    pointValue: orNull(readField(values.pointValue)),
    riskAmount: orNull(readField(values.riskAmount)),
    riskPercent: orNull(readField(values.riskPercent)),
    currency: values.currency.trim().toUpperCase(),
    context: {
      session: values.session === '' ? null : values.session,
      conditions: [...values.conditions],
      htfBias: values.htfBias === '' ? null : values.htfBias,
      drawOnLiquidity: values.drawOnLiquidity.trim() || null,
      triggerClassification: values.triggerClassification === '' ? null : values.triggerClassification,
      pdArray: values.pdArray === '' ? null : values.pdArray,
      timeframes: [...values.timeframes],
      stopPlacement: values.stopPlacement === '' ? null : values.stopPlacement,
      entryTiming: values.entryTiming === '' ? null : values.entryTiming,
    },
    plan: {
      playbookVersionId: values.playbookVersionId || null,
      checklist: { ...values.checklist },
      grade: options.grade !== null && SETUP_GRADES.includes(options.grade) ? options.grade : null,
      plannedR: orNull(readField(values.plannedR)),
    },
    outcome: {
      ...base.outcome,
      fees: orNull(readField(values.fees)) ?? 0,
      maeR: orNull(readField(values.maeR)),
      mfeR: orNull(readField(values.mfeR)),
      exitReason: values.exitReason === '' ? null : values.exitReason,
    },
    psychology: {
      preTradeState: values.preTradeState.trim() || null,
      emotions: [...values.emotions],
      ruleBreaks: values.ruleBreaks.map((item) => item.trim()).filter(Boolean),
      confidence,
    },
    review: {
      ...base.review,
      status: values.reviewStatus,
      notes: values.reviewNotes,
      lessonsLearned: values.lessonsLearned,
    },
    notes: values.notes,
    playbookId: values.playbookVersionId ? options.playbookId : null,
    conceptIds: [...values.conceptIds],
    mistakes: [...values.mistakes],
    tags: [...values.tags],
  };
}

/** What the playbook's rules can read from the form as it stands (for the plan's rule check while typing). */
export function formRuleInput(
  values: Pick<
    EntryFormValues,
    | 'direction'
    | 'at'
    | 'entries'
    | 'riskPercent'
    | 'conceptIds'
    | 'conditions'
    | 'htfBias'
    | 'triggerClassification'
    | 'pdArray'
    | 'entryTiming'
    | 'stopPlacement'
    | 'plannedR'
  >,
  timeZone: string,
): JournalRuleInput | null {
  const first = formFills(values.entries, timeZone).sort((a, b) => a.time - b.time)[0];
  const openedAt = first?.time ?? fromLocalInput(values.at, timeZone);
  if (openedAt === null) return null;
  return {
    direction: values.direction,
    openedAt,
    riskPercent: orNull(readField(values.riskPercent)),
    conceptIds: [...values.conceptIds],
    context: {
      conditions: [...values.conditions],
      htfBias: values.htfBias === '' ? null : values.htfBias,
      triggerClassification: values.triggerClassification === '' ? null : values.triggerClassification,
      pdArray: values.pdArray === '' ? null : values.pdArray,
      entryTiming: values.entryTiming === '' ? null : values.entryTiming,
      stopPlacement: values.stopPlacement === '' ? null : values.stopPlacement,
    },
    plan: { plannedR: orNull(readField(values.plannedR)) },
  };
}
