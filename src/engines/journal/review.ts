/**
 * The review workflow (Blueprint §15.1): a daily and a weekly review, each a note keyed by its day or ISO week, that
 * starts from a template with the period's numbers and the liquidity questions: which pool was targeted, was it
 * engineered, where was the trap.
 */

import type { IsoDate, UtcMs } from '../core';
import { formatR } from '../core/format';
import { summarize } from '../statistics/summary';
import type { TradeSample } from '../statistics/types';
import type { JournalEntryLike } from './types';

const DAY = 86_400_000;

export const REVIEW_PERIODS = ['day', 'week'] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];

export interface ReviewKey {
  period: ReviewPeriod;
  /** "2026-12-16" for a day, "2026-W51" for a week. */
  value: string;
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** The note owner id of a review: "day:2026-12-16" or "week:2026-W51". */
export function reviewOwnerId(key: ReviewKey): string {
  return `${key.period}:${key.value}`;
}

export function parseReviewOwnerId(ownerId: string): ReviewKey | null {
  const [period, value] = ownerId.split(':');
  if (period === 'day' && value && isDate(value)) return { period, value };
  if (period === 'week' && value && /^\d{4}-W\d{2}$/.test(value) && weekDays(value).length === 7)
    return { period, value };
  return null;
}

/** The ISO week of a date: "2026-W51". */
export function isoWeekOf(date: IsoDate): string {
  const day = Date.parse(`${date}T00:00:00Z`);
  const weekday = ((new Date(day).getUTCDay() + 6) % 7) + 1; // Monday 1 … Sunday 7
  const thursday = new Date(day + (4 - weekday) * DAY);
  const year = thursday.getUTCFullYear();
  const firstThursday = Date.UTC(year, 0, 1 + ((4 - new Date(Date.UTC(year, 0, 1)).getUTCDay() + 7) % 7));
  const week = 1 + Math.round((thursday.getTime() - firstThursday) / (7 * DAY));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The seven dates of an ISO week, Monday first; empty for a week that does not exist. */
export function weekDays(week: string): IsoDate[] {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return [];
  const year = Number(match[1]);
  const number = Number(match[2]);
  const january4 = Date.UTC(year, 0, 4);
  const monday = january4 - ((new Date(january4).getUTCDay() + 6) % 7) * DAY + (number - 1) * 7 * DAY;
  const days = Array.from({ length: 7 }, (_, index) => new Date(monday + index * DAY).toISOString().slice(0, 10));
  return isoWeekOf(days[0]!) === week ? days : [];
}

export function shiftDate(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function shiftWeek(week: string, weeks: number): string {
  const monday = weekDays(week)[0];
  return monday ? isoWeekOf(shiftDate(monday, weeks * 7)) : week;
}

/** "Wednesday 16 December 2026"; "Week 51 · 14–20 December 2026". */
export function reviewTitle(key: ReviewKey, locale?: string): string {
  if (key.period === 'day') {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(Date.parse(`${key.value}T00:00:00Z`));
  }
  const days = weekDays(key.value);
  const format = (date: IsoDate, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(Date.parse(`${date}T00:00:00Z`));
  const first = days[0]!;
  const last = days[6]!;
  const range =
    first.slice(0, 7) === last.slice(0, 7)
      ? `${format(first, { day: 'numeric' })}–${format(last, { day: 'numeric', month: 'long', year: 'numeric' })}`
      : `${format(first, { day: 'numeric', month: 'short' })} – ${format(last, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return `Week ${Number(key.value.slice(-2))} · ${range}`;
}

/** The figures a review's template opens with. */
export interface PeriodFigures {
  entries: number;
  closed: number;
  netR: number;
  winRate: number | null;
  /** Mistakes by how often they were tagged, the most frequent first. */
  mistakes: { tag: string; count: number }[];
  ruleBreaks: number;
  unreviewed: number;
  sessions: { session: string; trades: number; netR: number }[];
}

export function periodFigures(entries: readonly JournalEntryLike[], samples: readonly TradeSample[]): PeriodFigures {
  const summary = summarize(samples);
  const mistakes = new Map<string, number>();
  for (const entry of entries) for (const tag of entry.mistakes) mistakes.set(tag, (mistakes.get(tag) ?? 0) + 1);
  const sessions = new Map<string, { session: string; trades: number; netR: number }>();
  for (const sample of samples) {
    const session = sample.dimensions.session;
    if (typeof session !== 'string') continue;
    const row = sessions.get(session) ?? { session, trades: 0, netR: 0 };
    row.trades++;
    row.netR += sample.rMultiple;
    sessions.set(session, row);
  }
  return {
    entries: entries.length,
    closed: samples.length,
    netR: samples.reduce((sum, sample) => sum + sample.rMultiple, 0),
    winRate: summary.n > 0 ? summary.winRate.rate : null,
    mistakes: [...mistakes.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count),
    ruleBreaks: entries.reduce((sum, entry) => sum + entry.psychology.ruleBreaks.length, 0),
    unreviewed: entries.filter((entry) => entry.status === 'closed' && entry.review.status === 'unreviewed').length,
    sessions: [...sessions.values()].sort((a, b) => b.trades - a.trades),
  };
}

/** The questions every review asks about liquidity, then about the trader. */
export const LIQUIDITY_PROMPTS = [
  'Which pool was targeted? Name the draw on liquidity and whether price reached it.',
  'Was it engineered? What built the pool (equal highs or lows, a trendline, inducement) and who was trapped there?',
  'Where was the trap? Where did the obvious traders enter, and where were their stops taken?',
] as const;

export const PROCESS_PROMPTS = [
  'Did I wait for the take and the shift before entering?',
  'Was my stop beyond the sweep’s extreme, where the setup is proved wrong?',
  'Did I trade only in my session windows, away from high-impact news?',
] as const;

const percent = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

function figuresBlock(figures: PeriodFigures, labelOf: (id: string) => string): string[] {
  const lines = [
    `- Entries: ${figures.entries} (${figures.closed} closed with a result)`,
    `- Net: ${formatR(figures.netR)} · win rate ${figures.closed >= 10 ? percent(figures.winRate) : `— (${figures.closed} of 10 trades needed)`}`,
  ];
  if (figures.sessions.length > 0)
    lines.push(
      `- By session: ${figures.sessions.map((row) => `${row.session} ${row.trades} (${formatR(row.netR)})`).join(', ')}`,
    );
  if (figures.mistakes.length > 0)
    lines.push(
      `- Mistakes tagged: ${figures.mistakes
        .slice(0, 5)
        .map((row) => `${labelOf(row.tag)} ×${row.count}`)
        .join(', ')}`,
    );
  if (figures.ruleBreaks > 0) lines.push(`- Rule breaks: ${figures.ruleBreaks}`);
  if (figures.unreviewed > 0) lines.push(`- Entries still to review: ${figures.unreviewed}`);
  return lines;
}

const prompts = (items: readonly string[]) => items.flatMap((item) => [`**${item}**`, '', '']);

/** A daily review's opening Markdown: the day's figures, then the liquidity and process questions. */
export function dailyTemplate(figures: PeriodFigures, labelOf: (id: string) => string = (id) => id): string {
  return [
    '## The day in numbers',
    '',
    ...figuresBlock(figures, labelOf),
    '',
    '## Liquidity',
    '',
    ...prompts(LIQUIDITY_PROMPTS),
    '## Process',
    '',
    ...prompts(PROCESS_PROMPTS),
    '## Tomorrow',
    '',
    '**One thing to repeat:**',
    '',
    '',
    '**One thing to change:**',
    '',
  ].join('\n');
}

/** A weekly review's opening Markdown: the week's figures, the patterns behind them, and next week's focus. */
export function weeklyTemplate(figures: PeriodFigures, labelOf: (id: string) => string = (id) => id): string {
  return [
    '## The week in numbers',
    '',
    ...figuresBlock(figures, labelOf),
    '',
    '## Liquidity',
    '',
    ...prompts([
      'Which pools did price draw to this week, and which of my trades were aimed at them?',
      'Which liquidity was engineered before it was taken, and did I see it in advance?',
      'Where was I the one trapped? Which entries sat where the crowd’s stops were?',
    ]),
    '## Patterns',
    '',
    ...prompts([
      'Which session paid me, and which cost me?',
      'Which mistake cost the most R, and what rule would have stopped it?',
      'Did my playbook rules hold, or did I drift from them?',
    ]),
    '## Next week',
    '',
    '**Focus:**',
    '',
    '',
    '**Rule to protect:**',
    '',
  ].join('\n');
}

/** Bounds of a period in a zone, as instants [from, to). */
export function periodRange(key: ReviewKey, startOfDay: (date: IsoDate) => UtcMs): { from: UtcMs; to: UtcMs } {
  if (key.period === 'day') return { from: startOfDay(key.value), to: startOfDay(shiftDate(key.value, 1)) };
  const days = weekDays(key.value);
  return { from: startOfDay(days[0]!), to: startOfDay(shiftDate(days[6]!, 1)) };
}
