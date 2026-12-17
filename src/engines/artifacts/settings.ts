/**
 * What the learner customizes in the builder: title, author and introduction, the concepts, which parts of each
 * concept a guide includes, the period a report covers, the playbook, quiz and card options, and the look of the page.
 * Settings are stored with every artifact and normalized on the way in, so an older or imported artifact always
 * yields valid settings.
 */

import { addDays, dayOf, isMonthKey, isoWeekOf, isoWeekStart, monthEnd, monthOf, monthStart } from '../progress/dates';
import type { IsoDate } from '../core';
import { TEMPLATES, type ArtifactTemplateId } from './catalog';
import { ACCENTS, DEFAULT_RENDER_OPTIONS, PAGE_SIZES, TYPE_SCALES, type RenderOptions } from './types';

export const GUIDE_PARTS = [
  'overview',
  'objective',
  'narrative',
  'figure',
  'mechanics',
  'examples',
  'conditions',
  'timeframes',
  'real-market',
  'risk',
  'model',
  'mistakes',
  'key-points',
  'questions',
  'flashcards',
  'notes',
] as const;
export type GuidePart = (typeof GUIDE_PARTS)[number];

export const GUIDE_PART_LABELS: Record<GuidePart, string> = {
  overview: 'Definition and profile',
  objective: 'Institutional objective',
  narrative: 'Smart money narrative',
  figure: 'Chart of the clean example',
  mechanics: 'Mechanics, step by step',
  examples: 'Ten study examples',
  conditions: 'Behaviour in 14 market conditions',
  timeframes: 'Multi-timeframe roles',
  'real-market': 'Real-market walkthrough',
  risk: 'Risk management example',
  model: 'Model card and A+ gates',
  mistakes: 'Failures, misconceptions and lookalikes',
  'key-points': 'Key points',
  questions: 'Practice questions with answers',
  flashcards: 'Flashcards',
  notes: 'My notes and writing space',
};

export const DEPTHS = ['summary', 'standard', 'complete'] as const;
export type Depth = (typeof DEPTHS)[number];

export const DEPTH_LABELS: Record<Depth, string> = {
  summary: 'Summary: about a page per concept',
  standard: 'Standard: the teaching parts',
  complete: 'Complete: everything',
};

export const DEPTH_PARTS: Record<Depth, GuidePart[]> = {
  summary: ['overview', 'objective', 'figure', 'key-points'],
  standard: [
    'overview',
    'objective',
    'narrative',
    'figure',
    'mechanics',
    'examples',
    'real-market',
    'risk',
    'model',
    'mistakes',
    'key-points',
  ],
  complete: [...GUIDE_PARTS],
};

export const PACKAGE_PARTS = ['guide', 'notes', 'quiz', 'flashcards', 'checklist'] as const;
export type PackagePart = (typeof PACKAGE_PARTS)[number];

export const PACKAGE_PART_LABELS: Record<PackagePart, string> = {
  guide: 'Guide chapters',
  notes: 'Study notes',
  quiz: 'Quiz with answer key',
  flashcards: 'Flashcards',
  checklist: 'Checklists for the models',
};

export const PERIOD_KINDS = ['all', 'week', 'month', 'days', 'range'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

export interface PeriodSetting {
  kind: PeriodKind;
  /** ISO week, e.g. "2026-W51". */
  week: string;
  /** Month, e.g. "2026-12". */
  month: string;
  /** The last N days, today included. */
  days: number;
  from: IsoDate;
  to: IsoDate;
}

export const CARD_SOURCES = ['all', 'learning', 'due'] as const;
export type CardSource = (typeof CARD_SOURCES)[number];

export const CARD_SOURCE_LABELS: Record<CardSource, string> = {
  all: 'Every academy card of the chosen concepts',
  learning: 'Only the cards I have started, with their next review',
  due: 'Only the cards due in the next 7 days',
};

export const CARD_LAYOUT_LABELS: Record<'cut-out' | 'list' | 'both', string> = {
  'cut-out': 'Cards to cut out and fold',
  list: 'A list to revise from',
  both: 'Both',
};

export const ANSWER_KEY_LABELS: Record<'end' | 'inline' | 'none', string> = {
  end: 'Answer key at the end',
  inline: 'Answer under each question',
  none: 'No answers (a test)',
};

export const CARD_LAYOUTS = ['cut-out', 'list', 'both'] as const;
export type CardLayout = (typeof CARD_LAYOUTS)[number];

export const ANSWER_KEYS = ['end', 'inline', 'none'] as const;
export type AnswerKey = (typeof ANSWER_KEYS)[number];

export type ArtifactRender = Omit<RenderOptions, 'compress'>;

export const SETTINGS_VERSION = 1;

export interface ArtifactSettings {
  version: typeof SETTINGS_VERSION;
  /** Empty: the template's title. */
  title: string;
  subtitle: string;
  author: string;
  /** The learner's own introduction, in Markdown; printed first. */
  intro: string;
  conceptIds: string[];
  depth: Depth;
  parts: GuidePart[];
  period: PeriodSetting;
  playbookId: string | null;
  /** Questions per concept in quizzes (0: none). */
  questionsPerConcept: number;
  answerKey: AnswerKey;
  cardSource: CardSource;
  cardLayout: CardLayout;
  /** Trading checklist: add the checklists of the learner's own playbooks. */
  includePlaybooks: boolean;
  packageParts: PackagePart[];
  render: ArtifactRender;
}

export function defaultPeriod(templateId: ArtifactTemplateId, now: number, zone: string): PeriodSetting {
  const today = dayOf(now, zone);
  const kind: PeriodKind =
    templateId === 'weekly-review'
      ? 'week'
      : templateId === 'monthly-review'
        ? 'month'
        : templateId === 'progress-report'
          ? 'all'
          : 'days';
  return { kind, week: isoWeekOf(today), month: monthOf(today), days: 30, from: addDays(today, -29), to: today };
}

export function defaultSettings(
  templateId: ArtifactTemplateId,
  context: { now: number; zone: string; author: string; conceptIds: string[] },
): ArtifactSettings {
  const study = templateId === 'study-notes';
  const depth: Depth = study ? 'summary' : 'standard';
  const parts: GuidePart[] = study
    ? ['overview', 'objective', 'mechanics', 'mistakes', 'key-points', 'questions', 'notes']
    : templateId === 'pdf-playbook'
      ? ['overview', 'figure', 'model', 'real-market', 'risk', 'mistakes']
      : DEPTH_PARTS[depth];
  return {
    version: SETTINGS_VERSION,
    title: '',
    subtitle: '',
    author: context.author,
    intro: '',
    conceptIds: context.conceptIds,
    depth,
    parts,
    period: defaultPeriod(templateId, context.now, context.zone),
    playbookId: null,
    questionsPerConcept: templateId === 'learning-package' ? 4 : 2,
    answerKey: 'end',
    cardSource: 'all',
    cardLayout: 'both',
    includePlaybooks: true,
    packageParts: ['guide', 'notes', 'quiz', 'flashcards'],
    render: {
      pageSize: DEFAULT_RENDER_OPTIONS.pageSize,
      typeScale: DEFAULT_RENDER_OPTIONS.typeScale,
      accent: DEFAULT_RENDER_OPTIONS.accent,
      cover: true,
      toc: true,
      chapterBreaks: !study && templateId !== 'trading-checklist',
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
const text = (value: unknown, fallback: string, max: number) =>
  typeof value === 'string' ? value.slice(0, max) : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
const isDate = (value: unknown): value is IsoDate =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Settings from anything (stored, imported, or from the URL), filled in from the template's defaults. */
export function normalizeSettings(
  templateId: ArtifactTemplateId,
  raw: unknown,
  defaults: ArtifactSettings,
): ArtifactSettings {
  if (!isRecord(raw)) return defaults;
  const period = isRecord(raw.period) ? raw.period : {};
  const render = isRecord(raw.render) ? raw.render : {};
  const list = <T extends string>(value: unknown, allowed: readonly T[] | null, fallback: T[], max = 400): T[] =>
    Array.isArray(value)
      ? [
          ...new Set(
            value.filter(
              (item): item is T =>
                typeof item === 'string' && (allowed === null || (allowed as readonly string[]).includes(item)),
            ),
          ),
        ].slice(0, max)
      : fallback;
  const usesConcepts = TEMPLATES[templateId].controls.includes('concepts');
  return {
    version: SETTINGS_VERSION,
    title: text(raw.title, defaults.title, 160),
    subtitle: text(raw.subtitle, defaults.subtitle, 240),
    author: text(raw.author, defaults.author, 80),
    intro: text(raw.intro, defaults.intro, 20_000),
    conceptIds: usesConcepts ? list(raw.conceptIds, null, defaults.conceptIds, 200) : [],
    depth: pick(raw.depth, DEPTHS, defaults.depth),
    parts: list(raw.parts, GUIDE_PARTS, defaults.parts),
    period: {
      kind: pick(period.kind, PERIOD_KINDS, defaults.period.kind),
      week: typeof period.week === 'string' && isoWeekStart(period.week) ? period.week : defaults.period.week,
      month: typeof period.month === 'string' && isMonthKey(period.month) ? period.month : defaults.period.month,
      days:
        typeof period.days === 'number' && Number.isFinite(period.days)
          ? Math.min(3650, Math.max(1, Math.round(period.days)))
          : defaults.period.days,
      from: isDate(period.from) ? period.from : defaults.period.from,
      to: isDate(period.to) ? period.to : defaults.period.to,
    },
    playbookId:
      typeof raw.playbookId === 'string' && raw.playbookId ? raw.playbookId.slice(0, 80) : defaults.playbookId,
    questionsPerConcept:
      typeof raw.questionsPerConcept === 'number' && Number.isFinite(raw.questionsPerConcept)
        ? Math.min(10, Math.max(0, Math.round(raw.questionsPerConcept)))
        : defaults.questionsPerConcept,
    answerKey: pick(raw.answerKey, ANSWER_KEYS, defaults.answerKey),
    cardSource: pick(raw.cardSource, CARD_SOURCES, defaults.cardSource),
    cardLayout: pick(raw.cardLayout, CARD_LAYOUTS, defaults.cardLayout),
    includePlaybooks: bool(raw.includePlaybooks, defaults.includePlaybooks),
    packageParts: list(raw.packageParts, PACKAGE_PARTS, defaults.packageParts),
    render: {
      pageSize: pick(render.pageSize, PAGE_SIZES, defaults.render.pageSize),
      typeScale: pick(render.typeScale, TYPE_SCALES, defaults.render.typeScale),
      accent: pick(render.accent, ACCENTS, defaults.render.accent),
      cover: bool(render.cover, defaults.render.cover),
      toc: bool(render.toc, defaults.render.toc),
      chapterBreaks: bool(render.chapterBreaks, defaults.render.chapterBreaks),
    },
  };
}

export interface ResolvedPeriod {
  /** Inclusive first and last day; null for all time. */
  start: IsoDate | null;
  end: IsoDate | null;
  label: string;
}

const dayLabel = (day: IsoDate) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    Date.parse(`${day}T00:00:00Z`),
  );

/** The days a period setting covers, in the learner's zone. */
export function resolvePeriod(period: PeriodSetting, now: number, zone: string): ResolvedPeriod {
  const today = dayOf(now, zone);
  switch (period.kind) {
    case 'all':
      return { start: null, end: null, label: 'All time' };
    case 'week': {
      const start = isoWeekStart(period.week) ?? isoWeekStart(isoWeekOf(today))!;
      const end = addDays(start, 6);
      return {
        start,
        end,
        label: `Week ${period.week.slice(-2).replace(/^0/, '')} of ${period.week.slice(0, 4)} (${dayLabel(start)} to ${dayLabel(end)})`,
      };
    }
    case 'month': {
      const month = isMonthKey(period.month) ? period.month : monthOf(today);
      const start = monthStart(month);
      return {
        start,
        end: monthEnd(month),
        label: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
          Date.parse(`${start}T00:00:00Z`),
        ),
      };
    }
    case 'days': {
      const start = addDays(today, -(Math.max(1, period.days) - 1));
      return { start, end: today, label: `The last ${period.days} days (${dayLabel(start)} to ${dayLabel(today)})` };
    }
    case 'range': {
      const [start, end] = period.from <= period.to ? [period.from, period.to] : [period.to, period.from];
      return { start, end, label: `${dayLabel(start)} to ${dayLabel(end)}` };
    }
  }
}

/** True when the instant falls inside the period. */
export function inPeriod(time: number | null, period: ResolvedPeriod, zone: string): boolean {
  if (time === null) return false;
  if (period.start === null || period.end === null) return true;
  const day = dayOf(time, zone);
  return day >= period.start && day <= period.end;
}

/** The last 12 weeks and months, newest first, for the period pickers. */
export function recentPeriods(now: number, zone: string): { weeks: string[]; months: string[] } {
  const today = dayOf(now, zone);
  const weeks = Array.from({ length: 12 }, (_, index) => isoWeekOf(addDays(today, -7 * index)));
  const months: string[] = [];
  let day = today;
  for (let index = 0; index < 12; index += 1) {
    const month = monthOf(day);
    months.push(month);
    day = addDays(monthStart(month), -1);
  }
  return { weeks, months };
}

/** "Week 51, 2026" and "December 2026". */
export function weekLabel(week: string): string {
  const start = isoWeekStart(week);
  if (!start) return week;
  return `Week ${Number(week.slice(-2))} of ${week.slice(0, 4)} (from ${dayLabel(start)})`;
}

export function monthLabel(month: string): string {
  return isMonthKey(month)
    ? new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        Date.parse(`${month}-01T00:00:00Z`),
      )
    : month;
}
