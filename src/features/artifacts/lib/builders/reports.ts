/**
 * Reports from the learner's own records: quizzes, learning progress, the simulator, the journal, and the weekly and
 * monthly reviews. Every number comes from the same engines the progress and journal pages use.
 */

import { DOMAIN_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { formatDay, formatMinutes, formatShortDay } from '@/engines/artifacts/dates';
import { inPeriod, resolvePeriod, type ArtifactSettings, type ResolvedPeriod } from '@/engines/artifacts/settings';
import { markdownBlocks, markdownText } from '@/engines/artifacts/text';
import type {
  ArtifactDataset,
  ArtifactSection,
  BarItem,
  Block,
  LinePoint,
  QaItem,
  StatItem,
} from '@/engines/artifacts/types';
import { DOMAIN_IDS, type IsoDate, type LibraryId } from '@/engines/core';
import { CLASS_LABELS, CONDITION_LABELS } from '@/engines/core/labels';
import { samplesOf } from '@/engines/journal/samples';
import { domainScores } from '@/engines/mastery/analysis';
import { computeMastery } from '@/engines/mastery/model';
import type { ConceptMastery, MasteryLevel } from '@/engines/mastery/types';
import { achievementStatuses } from '@/engines/progress/achievements';
import { legacyDays, streakSummary } from '@/engines/progress/activity';
import { dayOf, daysFrom, isoWeekOf, weekStartOf } from '@/engines/progress/dates';
import { progressFacts } from '@/engines/progress/facts';
import { dailyTotals, periodSummary } from '@/engines/progress/periods';
import type { DayTotals, PeriodRange, PeriodSummary } from '@/engines/progress/types';
import type { QuestionInstance } from '@/engines/quiz/types';
import { tradeAnalytics } from '@/engines/statistics/analytics';
import type { TradeAnalytics, TradeSample } from '@/engines/statistics/types';
import type { RecordsData } from '../sources';
import {
  chapter,
  documentOf,
  formatCount,
  formatMoney,
  formatPercent,
  formatR,
  heading,
  paragraph,
  ratio,
  section,
  type BuildContext,
  type BuildData,
  type Builder,
} from './common';

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  unseen: 'Not started',
  introduced: 'Introduced',
  practising: 'Practising',
  proficient: 'Proficient',
  mastered: 'Mastered',
  institutional: 'Institutional',
};

const QUIZ_MODE_LABELS: Record<string, string> = {
  practice: 'Practice',
  assessment: 'Assessment',
  placement: 'Placement',
  daily: 'Daily quiz',
  adaptive: 'Adaptive',
  'timed-exam': 'Timed exam',
  drill: 'Drill',
};

const SIM_MODE_LABELS: Record<string, string> = {
  'free-replay': 'Free replay',
  'guided-scenario': 'Guided scenario',
  'decision-drill': 'Decision drill',
  challenge: 'Prop challenge',
  gauntlet: 'Gauntlet',
  backtest: 'Backtest',
};

const AREA_LABELS: Record<string, string> = {
  library: 'Libraries and lessons',
  lab: 'Learning Lab',
  practice: 'Practice',
  simulator: 'Simulator and charts',
  journal: 'Journal',
  playbooks: 'Playbooks',
  progress: 'Progress',
  other: 'Elsewhere',
};

const NO_RECORDS =
  'Nothing recorded for this period yet. Records are kept on this device for the active profile; choose a longer period or come back after some practice.';

function emptyNote(): Block {
  return { type: 'callout', tone: 'note', title: 'No records', content: [[{ text: NO_RECORDS }]] };
}

function periodOf(settings: ArtifactSettings, context: BuildContext): ResolvedPeriod {
  return resolvePeriod(settings.period, context.now, context.zone);
}

const dateCell = (time: number | null, context: BuildContext) =>
  time === null ? '–' : formatShortDay(time, context.zone);

// ---- Quiz report ----------------------------------------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJ';

function instanceQa(item: QuestionInstance, tag: string): QaItem | null {
  const key = item.answerKey;
  const option = (id: string) => {
    const index = item.options.findIndex((candidate) => candidate.id === id);
    return index < 0 ? null : `${LETTERS[index] ?? '?'}. ${markdownText(item.options[index]!.text)}`;
  };
  const options = item.options.map((candidate, index) => `${LETTERS[index] ?? '?'}. ${markdownText(candidate.text)}`);
  switch (key.type) {
    case 'single-choice':
      return {
        question: markdownText(item.stem),
        options,
        answer: option(key.optionId) ?? '',
        explanation: markdownText(item.explanation),
        tag,
      };
    case 'multi-select':
      return {
        question: markdownText(item.stem),
        options,
        answer: key.optionIds.flatMap((id) => option(id) ?? []).join('; '),
        explanation: markdownText(item.explanation),
        tag,
      };
    case 'true-false':
      return {
        question: `True or false: ${markdownText(item.stem)}`,
        options: ['A. True', 'B. False'],
        answer: key.value ? 'A. True' : 'B. False',
        explanation: markdownText(item.explanation),
        tag,
      };
    default:
      return null;
  }
}

export const buildQuizReport: Builder = (settings, context, data) => {
  const period = periodOf(settings, context);
  const attempts = data.records.quizzes
    .filter((attempt) => attempt.result && inPeriod(attempt.finishedAt, period, context.zone))
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
  const sections: ArtifactSection[] = [];
  const title = (id: string) => context.conceptById.get(id)?.title ?? id;
  let answered = 0;
  let correct = 0;
  const byConcept = new Map<string, { correct: number; total: number }>();
  const byMode = new Map<string, { scores: number[]; passed: number; graded: number }>();
  const missed = new Map<string, QaItem>();
  for (const attempt of attempts) {
    const result = attempt.result!;
    for (const item of result.items) {
      answered += 1;
      if (item.correct) correct += 1;
    }
    for (const [conceptId, score] of Object.entries(result.conceptBreakdown)) {
      const row = byConcept.get(conceptId) ?? { correct: 0, total: 0 };
      row.correct += score.correct;
      row.total += score.total;
      byConcept.set(conceptId, row);
    }
    const mode = byMode.get(attempt.mode) ?? { scores: [], passed: 0, graded: 0 };
    mode.scores.push(result.score);
    if (result.passed !== null) {
      mode.graded += 1;
      if (result.passed) mode.passed += 1;
    }
    byMode.set(attempt.mode, mode);
    const instances = new Map(attempt.assembled.items.map((item) => [item.instanceId, item]));
    for (const response of result.items) {
      if (response.correct) continue;
      const instance = instances.get(response.instanceId);
      if (!instance) continue;
      const key = instance.questionId ?? `${instance.stem}`;
      if (missed.has(key)) continue;
      const qa = instanceQa(instance, attempt.assembled.title);
      if (qa) missed.set(key, qa);
    }
  }
  const scores = attempts.map((attempt) => attempt.result!.score);
  const graded = attempts.filter((attempt) => attempt.result!.passed !== null);
  const passed = graded.filter((attempt) => attempt.result!.passed);
  const summaryBlocks: Block[] = [
    paragraph(period.label, 'muted'),
    {
      type: 'stats',
      items: [
        { label: 'Quizzes finished', value: String(attempts.length) },
        {
          label: 'Average score',
          value: formatPercent(
            scores.length > 0 ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null,
          ),
        },
        {
          label: 'Pass rate',
          value: formatPercent(ratio(passed.length, graded.length)),
          detail: `${passed.length} of ${graded.length} graded quizzes`,
        },
        { label: 'Questions', value: String(answered), detail: `${formatPercent(ratio(correct, answered))} right` },
      ],
    },
  ];
  if (attempts.length > 1)
    summaryBlocks.push({
      type: 'line',
      title: 'Score per quiz',
      unit: '%',
      points: attempts.map((attempt) => ({
        label: dateCell(attempt.finishedAt, context),
        value: attempt.result!.score,
      })),
    });
  if (attempts.length === 0) summaryBlocks.push(emptyNote());
  sections.push(chapter('summary', 'Summary', summaryBlocks));
  if (attempts.length > 0) {
    sections.push(
      chapter('modes', 'By kind of quiz', [
        {
          type: 'table',
          columns: [
            { label: 'Kind' },
            { label: 'Quizzes', align: 'right' },
            { label: 'Average', align: 'right' },
            { label: 'Best', align: 'right' },
            { label: 'Passed', align: 'right' },
          ],
          rows: [...byMode.entries()].map(([mode, row]) => [
            QUIZ_MODE_LABELS[mode] ?? mode,
            String(row.scores.length),
            formatPercent(row.scores.reduce((sum, value) => sum + value, 0) / row.scores.length),
            formatPercent(Math.max(...row.scores)),
            row.graded > 0 ? `${row.passed} of ${row.graded}` : '–',
          ]),
        },
      ]),
    );
    const concepts = [...byConcept.entries()].filter(([, row]) => row.total > 0);
    const weakest = concepts
      .filter(([, row]) => row.total >= 2)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total || b[1].total - a[1].total)
      .slice(0, 12);
    sections.push(
      chapter('concepts', 'By concept', [
        {
          type: 'bars',
          title: 'Accuracy by concept (most answered first)',
          items: concepts
            .sort((a, b) => b[1].total - a[1].total)
            .slice(0, 24)
            .map(([id, row]): BarItem => {
              const value = (row.correct / row.total) * 100;
              return {
                label: title(id),
                value,
                display: `${Math.round(value)}% of ${row.total}`,
                tone: value >= 70 ? 'bull' : value < 50 ? 'bear' : 'warning',
              };
            }),
        },
        ...(weakest.length > 0
          ? [
              heading('Revise these first', 4),
              {
                type: 'table' as const,
                columns: [
                  { label: 'Concept', weight: 20 },
                  { label: 'Right', align: 'right' as const, weight: 6 },
                  { label: 'Accuracy', align: 'right' as const, weight: 6 },
                ],
                rows: weakest.map(([id, row]) => [
                  title(id),
                  `${row.correct} of ${row.total}`,
                  formatPercent((row.correct / row.total) * 100),
                ]),
              },
            ]
          : []),
      ]),
    );
    sections.push(
      chapter('attempts', 'Every quiz', [
        {
          type: 'table',
          columns: [
            { label: 'Date', weight: 8 },
            { label: 'Quiz', weight: 22 },
            { label: 'Kind', weight: 9 },
            { label: 'Score', align: 'right', weight: 6 },
            { label: 'Right', align: 'right', weight: 6 },
            { label: 'Result', weight: 6 },
          ],
          rows: [...attempts].reverse().map((attempt) => {
            const result = attempt.result!;
            const right = result.items.filter((item) => item.correct).length;
            return [
              dateCell(attempt.finishedAt, context),
              attempt.assembled.title,
              QUIZ_MODE_LABELS[attempt.mode] ?? attempt.mode,
              formatPercent(result.score),
              `${right} of ${result.items.length}`,
              result.passed === null ? '–' : result.passed ? 'Passed' : 'Not yet',
            ];
          }),
        },
      ]),
    );
    const questions = [...missed.values()].slice(0, 40);
    if (questions.length > 0)
      sections.push(
        chapter('missed', 'Questions to revise', [
          paragraph(
            `The questions you missed in this period${missed.size > 40 ? ' (the first 40)' : ''}, with the right answer and why.`,
            'muted',
          ),
          { type: 'qa', items: questions, showAnswers: true },
        ]),
      );
  }
  const datasets: ArtifactDataset[] =
    attempts.length > 0
      ? [
          {
            id: 'quizzes',
            title: 'Quizzes',
            fileName: 'quizzes',
            columns: ['Finished', 'Quiz', 'Kind', 'Score %', 'Right', 'Questions', 'Passed'],
            rows: attempts.map((attempt) => {
              const result = attempt.result!;
              return [
                new Date(attempt.finishedAt ?? 0).toISOString(),
                attempt.assembled.title,
                attempt.mode,
                String(Math.round(result.score)),
                String(result.items.filter((item) => item.correct).length),
                String(result.items.length),
                result.passed === null ? '' : String(result.passed),
              ];
            }),
          },
        ]
      : [];
  return documentOf('quiz-report', settings, context, {
    subtitle: period.label,
    summary: `${formatCount(attempts.length, 'quiz', 'quizzes')} finished, ${formatCount(answered, 'question')} answered, ${formatPercent(ratio(correct, answered))} right.`,
    facts: [
      { label: 'Period', value: period.label },
      { label: 'Quizzes', value: String(attempts.length) },
      { label: 'Questions', value: String(answered) },
      { label: 'Accuracy', value: formatPercent(ratio(correct, answered)) },
    ],
    sections,
    datasets,
  });
};

// ---- Progress ---------------------------------------------------------------------------------------------

interface ProgressBundle {
  mastery: Map<string, ConceptMastery>;
  totals: Map<IsoDate, DayTotals>;
  reached: ReturnType<typeof computeMastery>['reached'];
}

function progressBundle(records: RecordsData, context: BuildContext): ProgressBundle | null {
  const loaded = records.progress;
  if (!loaded) return null;
  const { sources } = loaded;
  const { concepts: mastery, reached } = computeMastery(sources.statements);
  const totals = dailyTotals(
    sources,
    { zone: context.zone, now: context.now, goalMinutes: context.goalMinutes },
    reached,
  );
  return { mastery, totals, reached };
}

function summaryFor(bundle: ProgressBundle, period: ResolvedPeriod, context: BuildContext): PeriodSummary {
  const today = dayOf(context.now, context.zone);
  const first = [...bundle.totals.keys()].sort()[0] ?? today;
  const start = period.start ?? first;
  const end = period.end ?? today;
  const range: PeriodRange = { kind: 'week', key: `${start}..${end}`, start, end: end < start ? start : end };
  return periodSummary(range, bundle.totals);
}

function activityBars(days: readonly DayTotals[], label: (day: IsoDate) => string): BarItem[] {
  return days.map((day) => ({
    label: label(day.day),
    value: Math.round(day.minutes),
    display: formatMinutes(day.minutes),
    tone: day.goalMet ? 'bull' : undefined,
  }));
}

export const buildProgressReport: Builder = (settings, context, data) => {
  const period = periodOf(settings, context);
  const bundle = progressBundle(data.records, context);
  const sections: ArtifactSection[] = [];
  if (!bundle) {
    sections.push(chapter('summary', 'Summary', [emptyNote()]));
    return documentOf('progress-report', settings, context, { summary: NO_RECORDS, facts: [], sections });
  }
  const loaded = data.records.progress!;
  const { sources } = loaded;
  const concepts = context.concepts;
  const mastery = bundle.mastery;
  const levelOf = (id: string): MasteryLevel => mastery.get(id)?.level ?? 'unseen';
  const counts = new Map<MasteryLevel, number>();
  for (const concept of concepts) counts.set(levelOf(concept.id), (counts.get(levelOf(concept.id)) ?? 0) + 1);
  const legacy = legacyDays(
    sources.statements.map((statement) => statement.at),
    sources.trackingSince,
    (time) => dayOf(time, context.zone),
  );
  const today = dayOf(context.now, context.zone);
  const streak = streakSummary({ days: sources.activity, legacy, goalMinutes: context.goalMinutes, today });
  const facts = progressFacts(sources, mastery.values(), streak, (id) => context.conceptById.get(id)?.library ?? null);
  const unlocked = new Map(sources.achievements.map((record) => [record.achievementId, record.unlockedAt]));
  const achievements = achievementStatuses(facts, unlocked);
  const summary = summaryFor(bundle, period, context);
  const started = concepts.filter((concept) => levelOf(concept.id) !== 'unseen');
  const masteredCount = concepts.filter((concept) =>
    ['mastered', 'institutional'].includes(levelOf(concept.id)),
  ).length;
  const proficientCount = concepts.filter((concept) => levelOf(concept.id) === 'proficient').length;

  sections.push(
    chapter('summary', 'Summary', [
      {
        type: 'stats',
        items: [
          { label: 'Concepts started', value: `${started.length} of ${concepts.length}` },
          { label: 'Proficient or better', value: String(proficientCount + masteredCount), tone: 'bull' },
          {
            label: 'Current streak',
            value: formatCount(streak.current, 'day'),
            detail: `Longest ${formatCount(streak.longest, 'day')}`,
          },
          { label: 'Study time', value: formatMinutes(summary.minutes), detail: period.label },
        ],
      },
      {
        type: 'stats',
        items: [
          {
            label: 'Questions',
            value: String(summary.questions),
            detail: `${formatPercent(summary.questionAccuracy)} right`,
          },
          {
            label: 'Lab rounds',
            value: String(summary.labRounds),
            detail: `average ${formatPercent(summary.labAverage)}`,
          },
          { label: 'Simulator trades', value: String(summary.simTrades), detail: formatR(summary.simR) },
          {
            label: 'Achievements',
            value: `${achievements.filter((item) => item.unlocked).length} of ${achievements.length}`,
          },
        ],
      },
    ]),
  );

  const domains = domainScores(
    concepts.map((concept) => ({ id: concept.id, domainIds: concept.domainIds, prerequisites: concept.prerequisites })),
    mastery,
    DOMAIN_IDS,
  );
  sections.push(
    chapter('mastery', 'Mastery', [
      {
        type: 'bars',
        title: 'Mastery by domain',
        items: domains.map((domain) => ({
          label: DOMAIN_LABELS[domain.domainId],
          value: Math.round(domain.score * 100),
          display: `${Math.round(domain.score * 100)}%`,
        })),
      },
      {
        type: 'bars',
        title: 'Concepts started, by library',
        items: (
          ['liquidity', 'price-action', 'inducement', 'sessions', 'entry-models', 'a-plus-models'] as LibraryId[]
        ).map((library) => {
          const own = concepts.filter((concept) => concept.library === library);
          const done = own.filter((concept) => levelOf(concept.id) !== 'unseen').length;
          return {
            label: LIBRARY_LABELS[library],
            value: own.length > 0 ? (done / own.length) * 100 : 0,
            display: `${done} of ${own.length}`,
          };
        }),
      },
      {
        type: 'table',
        columns: [{ label: 'Level' }, { label: 'Concepts', align: 'right' }],
        rows: (['institutional', 'mastered', 'proficient', 'practising', 'introduced', 'unseen'] as MasteryLevel[]).map(
          (level) => [MASTERY_LABELS[level], String(counts.get(level) ?? 0)],
        ),
      },
    ]),
  );

  const startedRows = started
    .map((concept) => ({ concept, entry: mastery.get(concept.id)! }))
    .sort((a, b) => b.entry.p - a.entry.p);
  if (startedRows.length > 0)
    sections.push(
      chapter('concepts', 'Concepts in progress', [
        {
          type: 'table',
          columns: [
            { label: 'Concept', weight: 20 },
            { label: 'Library', weight: 10 },
            { label: 'Level', weight: 9 },
            { label: 'Mastery', align: 'right', weight: 6 },
            { label: 'Evidence', align: 'right', weight: 6 },
            { label: 'Last practised', weight: 9 },
          ],
          rows: startedRows.map(({ concept, entry }) => [
            concept.title,
            LIBRARY_LABELS[concept.library],
            MASTERY_LABELS[entry.level],
            formatPercent(entry.p * 100),
            entry.evidenceCount > 0 ? `${entry.correctCount} of ${entry.evidenceCount}` : '–',
            dateCell(entry.lastEvidenceAt, context),
          ]),
        },
      ]),
    );

  // What to study next: started but weakest first, then the next concepts whose prerequisites are met.
  const weak = startedRows
    .filter(({ entry }) => entry.level === 'introduced' || entry.level === 'practising')
    .sort((a, b) => a.entry.p - b.entry.p)
    .slice(0, 8);
  const ready = concepts
    .filter((concept) => levelOf(concept.id) === 'unseen')
    .filter((concept) =>
      concept.prerequisites.every((id) => ['proficient', 'mastered', 'institutional'].includes(levelOf(id))),
    )
    .slice(0, 8);
  sections.push(
    chapter('next', 'What to study next', [
      ...(weak.length > 0
        ? [
            heading('Strengthen', 4),
            {
              type: 'list' as const,
              ordered: false,
              items: weak.map(({ concept, entry }) => [
                { text: concept.title, bold: true },
                { text: `: ${MASTERY_LABELS[entry.level].toLowerCase()}, ${formatPercent(entry.p * 100)}` },
              ]),
            },
          ]
        : []),
      ...(ready.length > 0
        ? [
            heading('Ready to start', 4),
            {
              type: 'list' as const,
              ordered: false,
              items: ready.map((concept) => [
                { text: concept.title, bold: true },
                { text: `: ${LIBRARY_LABELS[concept.library]}` },
              ]),
            },
          ]
        : []),
      ...(weak.length === 0 && ready.length === 0
        ? [paragraph('Everything started is at proficient or better. Keep the streak going with daily flashcards.')]
        : []),
    ]),
  );

  sections.push(
    chapter('activity', 'Study time', [
      paragraph(period.label, 'muted'),
      {
        type: 'stats',
        items: [
          { label: 'Active days', value: String(summary.activeDays) },
          {
            label: 'Goal met',
            value: formatCount(summary.goalDays, 'day'),
            detail: `Goal ${formatMinutes(context.goalMinutes)} a day`,
          },
          { label: 'Concepts viewed', value: String(summary.conceptsViewed) },
          { label: 'Concepts practised', value: String(summary.conceptsPractised) },
        ],
      },
      {
        type: 'bars',
        title: 'Time by area',
        items: Object.entries(summary.byArea)
          .filter(([, minutes]) => (minutes ?? 0) > 0)
          .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
          .map(([area, minutes]) => ({
            label: AREA_LABELS[area] ?? area,
            value: minutes ?? 0,
            display: formatMinutes(minutes ?? 0),
          })),
      },
    ]),
  );

  const lessons = data.records.lessons;
  if (lessons.length > 0) {
    const completed = lessons.filter((lesson) => lesson.status === 'completed');
    sections.push(
      chapter('lessons', 'Lessons', [
        {
          type: 'stats',
          items: [
            { label: 'Lessons completed', value: String(completed.length) },
            { label: 'In progress', value: String(lessons.length - completed.length) },
          ],
        },
      ]),
    );
  }

  const earned = achievements.filter((item) => item.unlocked).sort((a, b) => (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0));
  const close = achievements
    .filter((item) => !item.unlocked && item.progress > 0)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 6);
  sections.push(
    chapter('achievements', 'Achievements', [
      earned.length > 0
        ? {
            type: 'table',
            columns: [
              { label: 'Achievement', weight: 12 },
              { label: 'For', weight: 30 },
              { label: 'Unlocked', weight: 9 },
            ],
            rows: earned.map((item) => [
              item.definition.title,
              item.definition.description,
              dateCell(item.unlockedAt, context),
            ]),
          }
        : paragraph('No achievements unlocked yet.', 'muted'),
      ...(close.length > 0
        ? [
            heading('Closest to unlocking', 4),
            {
              type: 'bars' as const,
              title: '',
              items: close.map((item) => ({
                label: item.definition.title,
                value: Math.round(item.progress * 100),
                display: `${Math.round(item.progress * 100)}%`,
              })),
            },
          ]
        : []),
    ]),
  );

  return documentOf('progress-report', settings, context, {
    subtitle: `${period.label} · ${formatDay(context.now, context.zone)}`,
    summary: `${started.length} of ${concepts.length} concepts started, ${proficientCount + masteredCount} at proficient or better; ${formatMinutes(summary.minutes)} of study in ${formatCount(summary.activeDays, 'active day')}; a ${formatCount(streak.current, 'day')} streak.`,
    facts: [
      { label: 'Period', value: period.label },
      { label: 'Concepts started', value: `${started.length} of ${concepts.length}` },
      { label: 'Mastered', value: String(masteredCount) },
      { label: 'Study time', value: formatMinutes(summary.minutes) },
    ],
    sections,
    datasets: [
      {
        id: 'mastery',
        title: 'Mastery by concept',
        fileName: 'mastery',
        columns: ['Concept', 'Library', 'Level', 'Mastery %', 'Evidence', 'Correct', 'Last practised'],
        rows: concepts.map((concept) => {
          const entry = mastery.get(concept.id);
          return [
            concept.title,
            LIBRARY_LABELS[concept.library],
            MASTERY_LABELS[entry?.level ?? 'unseen'],
            entry ? String(Math.round(entry.p * 100)) : '0',
            String(entry?.evidenceCount ?? 0),
            String(entry?.correctCount ?? 0),
            entry?.lastEvidenceAt ? new Date(entry.lastEvidenceAt).toISOString() : '',
          ];
        }),
      },
    ],
  });
};

// ---- Simulator --------------------------------------------------------------------------------------------

export const buildSimulatorReport: Builder = (settings, context, data) => {
  const period = periodOf(settings, context);
  const sessions = data.records.simSessions
    .filter((session) => session.result && inPeriod(session.endedAt ?? session.updatedAt, period, context.zone))
    .sort((a, b) => a.createdAt - b.createdAt);
  const sections: ArtifactSection[] = [];
  const trades = sessions.reduce((sum, session) => sum + (session.result?.trades ?? 0), 0);
  const wins = sessions.reduce((sum, session) => sum + (session.result?.wins ?? 0), 0);
  const netR = sessions.reduce((sum, session) => sum + (session.result?.netR ?? 0), 0);
  const processScores = sessions.flatMap((session) =>
    session.result?.averageProcess === null || session.result?.averageProcess === undefined
      ? []
      : [session.result.averageProcess],
  );
  const process =
    processScores.length > 0 ? processScores.reduce((sum, value) => sum + value, 0) / processScores.length : null;
  const worstDrawdown = sessions.reduce((max, session) => Math.max(max, session.result?.maxDrawdown ?? 0), 0);
  const summaryBlocks: Block[] = [
    paragraph(period.label, 'muted'),
    {
      type: 'stats',
      items: [
        { label: 'Sessions', value: String(sessions.length) },
        { label: 'Trades', value: String(trades), detail: `${formatPercent(ratio(wins, trades))} won` },
        { label: 'Net result', value: formatR(netR), tone: netR >= 0 ? 'bull' : 'bear' },
        { label: 'Process score', value: formatPercent(process), detail: 'How well the trades followed the plan' },
      ],
    },
  ];
  if (sessions.length === 0) summaryBlocks.push(emptyNote());
  else {
    let cumulative = 0;
    const points: LinePoint[] = sessions.map((session) => {
      cumulative += session.result?.netR ?? 0;
      return { label: dateCell(session.createdAt, context), value: Math.round(cumulative * 100) / 100 };
    });
    if (points.length > 1)
      summaryBlocks.push({ type: 'line', title: 'Cumulative R across sessions', unit: 'R', points });
    summaryBlocks.push({
      type: 'bars',
      title: 'Net R by session',
      items: sessions.slice(-20).map((session) => ({
        label: `${dateCell(session.createdAt, context)} ${session.name}`,
        value: session.result?.netR ?? 0,
        display: formatR(session.result?.netR ?? 0),
      })),
    });
    summaryBlocks.push(paragraph(`Deepest drawdown in a session: ${formatMoney(worstDrawdown)}.`, 'small'));
  }
  sections.push(chapter('summary', 'Summary', summaryBlocks));
  if (sessions.length > 0) {
    const modes = new Map<string, { sessions: number; trades: number; netR: number }>();
    for (const session of sessions) {
      const row = modes.get(session.mode) ?? { sessions: 0, trades: 0, netR: 0 };
      row.sessions += 1;
      row.trades += session.result?.trades ?? 0;
      row.netR += session.result?.netR ?? 0;
      modes.set(session.mode, row);
    }
    sections.push(
      chapter('modes', 'By mode', [
        {
          type: 'table',
          columns: [
            { label: 'Mode' },
            { label: 'Sessions', align: 'right' },
            { label: 'Trades', align: 'right' },
            { label: 'Net R', align: 'right' },
          ],
          rows: [...modes.entries()].map(([mode, row]) => [
            SIM_MODE_LABELS[mode] ?? mode,
            String(row.sessions),
            String(row.trades),
            formatR(row.netR),
          ]),
        },
      ]),
    );
    const challenges = sessions.filter((session) => session.result?.challengeStatus);
    if (challenges.length > 0)
      sections.push(
        chapter('challenges', 'Challenges', [
          {
            type: 'table',
            columns: [
              { label: 'Session', weight: 18 },
              { label: 'Status', weight: 8 },
              { label: 'End balance', align: 'right', weight: 9 },
              { label: 'Net R', align: 'right', weight: 6 },
            ],
            rows: challenges.map((session) => [
              session.name,
              session.result!.challengeStatus!,
              formatMoney(session.result!.endBalance, session.config.account.currency),
              formatR(session.result!.netR),
            ]),
          },
        ]),
      );
    sections.push(
      chapter('sessions', 'Every session', [
        {
          type: 'table',
          columns: [
            { label: 'Date', weight: 8 },
            { label: 'Session', weight: 18 },
            { label: 'Mode', weight: 9 },
            { label: 'Trades', align: 'right', weight: 5 },
            { label: 'Won', align: 'right', weight: 5 },
            { label: 'Net R', align: 'right', weight: 6 },
            { label: 'Process', align: 'right', weight: 6 },
          ],
          rows: [...sessions]
            .reverse()
            .map((session) => [
              dateCell(session.createdAt, context),
              session.name,
              SIM_MODE_LABELS[session.mode] ?? session.mode,
              String(session.result?.trades ?? 0),
              String(session.result?.wins ?? 0),
              formatR(session.result?.netR ?? 0),
              formatPercent(session.result?.averageProcess ?? null),
            ]),
        },
      ]),
    );
  }
  return documentOf('simulator-report', settings, context, {
    subtitle: period.label,
    summary: `${formatCount(sessions.length, 'session')} and ${formatCount(trades, 'trade')} in the simulator, ${formatR(netR)} net, ${formatPercent(ratio(wins, trades))} of trades won.`,
    facts: [
      { label: 'Period', value: period.label },
      { label: 'Sessions', value: String(sessions.length) },
      { label: 'Net result', value: formatR(netR) },
      { label: 'Process score', value: formatPercent(process) },
    ],
    sections,
    datasets:
      sessions.length > 0
        ? [
            {
              id: 'sessions',
              title: 'Simulator sessions',
              fileName: 'simulator-sessions',
              columns: ['Created', 'Session', 'Mode', 'Trades', 'Wins', 'Net R', 'Net P&L', 'Process %', 'Challenge'],
              rows: sessions.map((session) => [
                new Date(session.createdAt).toISOString(),
                session.name,
                session.mode,
                String(session.result?.trades ?? 0),
                String(session.result?.wins ?? 0),
                String(Math.round((session.result?.netR ?? 0) * 100) / 100),
                String(Math.round((session.result?.netPnl ?? 0) * 100) / 100),
                session.result?.averageProcess === null || session.result?.averageProcess === undefined
                  ? ''
                  : String(Math.round(session.result.averageProcess)),
                session.result?.challengeStatus ?? '',
              ]),
            },
          ]
        : [],
  });
};

// ---- Journal -----------------------------------------------------------------------------------------------

const DIMENSION_TITLES: Record<string, string> = {
  session: 'By session',
  'playbook-version': 'By playbook version',
  classification: 'By classification',
  condition: 'By market condition',
  instrument: 'By instrument',
  weekday: 'By weekday',
  hour: 'By hour',
  direction: 'By direction',
  archetype: 'By setup archetype',
};

function journalAnalytics(
  records: RecordsData,
  entries: RecordsData['journal'],
  context: BuildContext,
): { samples: TradeSample[]; analytics: TradeAnalytics } {
  const versions = [...records.versions.values()].flat().map((version) => ({
    id: version.id,
    label: `${records.playbooks.find((playbook) => playbook.id === version.playbookId)?.name ?? 'Playbook'} v${version.version}`,
  }));
  const samples = samplesOf(entries, context.zone);
  const analytics = tradeAnalytics(samples, {
    timeZone: context.zone,
    labels: {
      'playbook-version': (id) => versions.find((version) => version.id === id)?.label ?? 'Unnamed version',
      classification: (key) => CLASS_LABELS[key as keyof typeof CLASS_LABELS] ?? key,
      condition: (key) => CONDITION_LABELS[key as keyof typeof CONDITION_LABELS] ?? key,
    },
    playbookVersions: versions,
  });
  return { samples, analytics };
}

/** The journal chapters for a set of entries; shared with the reviews and the personal playbook. */
export function journalChapters(
  entries: RecordsData['journal'],
  records: RecordsData,
  context: BuildContext,
  prefix: string,
  full: boolean,
): ArtifactSection[] {
  const closed = entries.filter((entry) => entry.closedAt !== null && entry.outcome.rMultiple !== null);
  if (closed.length === 0)
    return [section(`${prefix}-empty`, 'Trades', [paragraph('No closed trades in this period.', 'muted')])];
  const { analytics } = journalAnalytics(records, entries, context);
  const summary = analytics.summary;
  const currency = closed[0]?.currency ?? 'USD';
  const netPnl = closed.reduce((sum, entry) => sum + (entry.outcome.netPnl ?? 0), 0);
  const stats: StatItem[] = [
    {
      label: 'Trades',
      value: String(summary.n),
      detail: `${summary.wins} won, ${summary.losses} lost, ${summary.breakeven} even`,
    },
    {
      label: 'Win rate',
      value: formatPercent(summary.winRate.rate * 100),
      detail: `95% range ${formatPercent(summary.winRate.interval.lower * 100)} to ${formatPercent(summary.winRate.interval.upper * 100)}`,
    },
    { label: 'Expectancy', value: formatR(summary.expectancyR), tone: summary.expectancyR >= 0 ? 'bull' : 'bear' },
    { label: 'Profit factor', value: summary.profitFactor === null ? '–' : summary.profitFactor.toFixed(2) },
    { label: 'Net R', value: formatR(closed.reduce((sum, entry) => sum + (entry.outcome.rMultiple ?? 0), 0)) },
    { label: 'Net P&L', value: formatMoney(netPnl, currency), tone: netPnl >= 0 ? 'bull' : 'bear' },
    { label: 'Max drawdown', value: formatR(-Math.abs(summary.maxDrawdownR)) },
    { label: 'Average hold', value: formatMinutes(summary.averageHoldingMs / 60_000) },
  ];
  const sections: ArtifactSection[] = [section(`${prefix}-summary`, 'Results', [{ type: 'stats', items: stats }])];
  if (analytics.equity.length > 1)
    sections[0]!.blocks.push({
      type: 'line',
      title: 'Equity curve',
      unit: 'R',
      points: analytics.equity.map((point) => ({
        label: dateCell(point.time, context),
        value: Math.round(point.cumulativeR * 100) / 100,
      })),
    });
  if (analytics.rHistogram.length > 0)
    sections[0]!.blocks.push({
      type: 'bars',
      title: 'Distribution of results',
      items: analytics.rHistogram.map((bin) => ({
        label: `${formatR(bin.from, 1)} to ${formatR(bin.to, 1)}`,
        value: bin.count,
        display: formatCount(bin.count, 'trade'),
        tone: bin.to <= 0 ? 'bear' : 'bull',
      })),
    });
  if (full) {
    const breakdownBlocks: Block[] = [];
    for (const breakdown of analytics.breakdowns) {
      const rows = breakdown.rows.filter((row) => row.n > 0);
      if (rows.length < 2) continue;
      breakdownBlocks.push(heading(DIMENSION_TITLES[breakdown.dimension] ?? breakdown.dimension, 4), {
        type: 'table',
        columns: [
          { label: 'Group', weight: 14 },
          { label: 'Trades', align: 'right', weight: 5 },
          { label: 'Win rate', align: 'right', weight: 6 },
          { label: 'Expectancy', align: 'right', weight: 7 },
          { label: 'Net R', align: 'right', weight: 6 },
        ],
        rows: rows.map((row) => [
          row.label,
          String(row.n),
          row.stats ? formatPercent(row.stats.winRate.rate * 100) : '–',
          row.stats ? formatR(row.stats.expectancyR) : '–',
          row.stats ? formatR(row.stats.expectancyR * row.n) : '–',
        ]),
        caption: row0Caption(breakdown.minSample),
      });
    }
    if (breakdownBlocks.length > 0) sections.push(section(`${prefix}-breakdowns`, 'Breakdowns', breakdownBlocks));
    if (analytics.mistakes.length > 0)
      sections.push(
        section(`${prefix}-mistakes`, 'Mistakes and their cost', [
          {
            type: 'bars',
            title: 'R lost to each mistake',
            items: analytics.mistakes.map((mistake) => ({
              label: `${mistake.tag} (${mistake.count})`,
              value: mistake.costR,
              display: formatR(mistake.costR),
              tone: 'bear',
            })),
          },
        ]),
      );
    if (analytics.insights.length > 0)
      sections.push(
        section(
          `${prefix}-insights`,
          'Insights',
          analytics.insights.slice(0, 8).map((insight) => ({
            type: 'callout' as const,
            tone:
              insight.verdict === 'problem'
                ? ('warning' as const)
                : insight.verdict === 'ok'
                  ? ('tip' as const)
                  : ('note' as const),
            title: insight.title,
            content: [[{ text: insight.detail }], [{ text: `Based on ${formatCount(insight.sampleSize, 'trade')}.` }]],
          })),
        ),
      );
  }
  const rows = [...closed].sort((a, b) => b.openedAt - a.openedAt);
  sections.push(
    section(`${prefix}-trades`, 'Trades', [
      {
        type: 'table',
        columns: [
          { label: 'Opened', weight: 8 },
          { label: 'Instrument', weight: 7 },
          { label: 'Side', weight: 4 },
          { label: 'Setup', weight: 12 },
          { label: 'R', align: 'right', weight: 5 },
          { label: 'P&L', align: 'right', weight: 7 },
          { label: 'Mistakes', weight: 12 },
        ],
        rows: rows
          .slice(0, full ? 400 : 60)
          .map((entry) => [
            dateCell(entry.openedAt, context),
            entry.instrument,
            entry.direction === 'long' ? 'Long' : 'Short',
            entry.classification
              ? (CLASS_LABELS[entry.classification] ?? entry.classification)
              : entry.conceptIds.map((id) => context.conceptById.get(id)?.title ?? id).join(', ') || '–',
            formatR(entry.outcome.rMultiple),
            formatMoney(entry.outcome.netPnl, entry.currency),
            entry.mistakes.join(', ') || '–',
          ]),
        ...(rows.length > (full ? 400 : 60)
          ? { caption: `The newest ${full ? 400 : 60} of ${rows.length} trades; the CSV export has all of them.` }
          : {}),
      },
    ]),
  );
  return sections;
}

function row0Caption(minSample: number): string {
  return `Groups with fewer than ${minSample} trades are too small to judge.`;
}

function tradesDataset(entries: RecordsData['journal'], context: BuildContext): ArtifactDataset {
  return {
    id: 'trades',
    title: 'Trades',
    fileName: 'trades',
    columns: [
      'Opened',
      'Closed',
      'Instrument',
      'Direction',
      'Kind',
      'Status',
      'Classification',
      'Concepts',
      'R',
      'Net P&L',
      'Currency',
      'Mistakes',
      'Tags',
    ],
    rows: entries.map((entry) => [
      new Date(entry.openedAt).toISOString(),
      entry.closedAt ? new Date(entry.closedAt).toISOString() : '',
      entry.instrument,
      entry.direction,
      entry.kind,
      entry.status,
      entry.classification ?? '',
      entry.conceptIds.map((id) => context.conceptById.get(id)?.title ?? id).join('; '),
      entry.outcome.rMultiple === null ? '' : String(Math.round(entry.outcome.rMultiple * 100) / 100),
      entry.outcome.netPnl === null ? '' : String(Math.round(entry.outcome.netPnl * 100) / 100),
      entry.currency,
      entry.mistakes.join('; '),
      entry.tags.join('; '),
    ]),
  };
}

export const buildJournalReport: Builder = (settings, context, data) => {
  const period = periodOf(settings, context);
  const playbook = settings.playbookId
    ? data.records.playbooks.find((item) => item.id === settings.playbookId)
    : undefined;
  const entries = data.records.journal.filter(
    (entry) => inPeriod(entry.openedAt, period, context.zone) && (!playbook || entry.playbookId === playbook.id),
  );
  const chapters = journalChapters(entries, data.records, context, 'journal', true);
  const closed = entries.filter((entry) => entry.closedAt !== null && entry.outcome.rMultiple !== null);
  const netR = closed.reduce((sum, entry) => sum + (entry.outcome.rMultiple ?? 0), 0);
  const scope = playbook ? `${period.label}, playbook “${playbook.name}”` : period.label;
  return documentOf('journal-report', settings, context, {
    subtitle: scope,
    summary: `${formatCount(entries.length, 'journal entry', 'journal entries')}, ${formatCount(closed.length, 'closed trade')}, ${formatR(netR)} net.`,
    facts: [
      { label: 'Period', value: period.label },
      ...(playbook ? [{ label: 'Playbook', value: playbook.name }] : []),
      { label: 'Entries', value: String(entries.length) },
      { label: 'Closed trades', value: String(closed.length) },
      { label: 'Net R', value: formatR(netR) },
    ],
    sections: [chapter('journal', 'Journal', [paragraph(scope, 'muted')]), ...chapters],
    datasets: entries.length > 0 ? [tradesDataset(entries, context)] : [],
  });
};

// ---- Weekly and monthly reviews ---------------------------------------------------------------------------

function reviewNotes(
  records: RecordsData,
  start: IsoDate,
  end: IsoDate,
  period: 'week' | 'month',
): { title: string; body: string }[] {
  const notes: { key: string; title: string; body: string }[] = [];
  for (const note of records.reviews) {
    const [kind, value] = note.ownerId.split(':');
    if (!value) continue;
    if (kind === 'day' && value >= start && value <= end)
      notes.push({
        key: value,
        title: new Intl.DateTimeFormat('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        }).format(Date.parse(`${value}T00:00:00Z`)),
        body: note.body,
      });
    if (kind === 'week') {
      const days = daysFrom(start, end);
      if (days.some((day) => isoWeekOf(day) === value))
        notes.push({ key: `${value}~`, title: `Week ${value.slice(-2).replace(/^0/, '')} review`, body: note.body });
    }
  }
  notes.sort((a, b) => a.key.localeCompare(b.key));
  return period === 'week' ? notes : notes.filter((note) => note.key.includes('W') || notes.length <= 12);
}

function reviewBuilder(kind: 'week' | 'month'): Builder {
  return (settings, context, data) => {
    const forced = { ...settings.period, kind } as const;
    const period = resolvePeriod(forced, context.now, context.zone);
    const start = period.start!;
    const end = period.end!;
    const bundle = progressBundle(data.records, context);
    const summary = bundle ? summaryFor(bundle, period, context) : null;
    const sections: ArtifactSection[] = [];
    const cardsReviewed =
      data.records.progress?.sources.statements.filter(
        (statement) =>
          statement.verb === 'reviewed' &&
          statement.objectType === 'card' &&
          inPeriod(statement.at, period, context.zone),
      ).length ?? 0;
    const entries = data.records.journal.filter((entry) => inPeriod(entry.openedAt, period, context.zone));
    const sessions = data.records.simSessions.filter((session) => inPeriod(session.createdAt, period, context.zone));

    const studyBlocks: Block[] = [];
    if (summary) {
      studyBlocks.push({
        type: 'stats',
        items: [
          { label: 'Study time', value: formatMinutes(summary.minutes), detail: `${summary.activeDays} active days` },
          {
            label: 'Daily goal met',
            value: formatCount(summary.goalDays, 'day'),
            detail: `Goal ${formatMinutes(context.goalMinutes)}`,
          },
          {
            label: 'Questions',
            value: String(summary.questions),
            detail: `${formatPercent(summary.questionAccuracy)} right`,
          },
          { label: 'Flashcards reviewed', value: String(cardsReviewed) },
          {
            label: 'Lab rounds',
            value: String(summary.labRounds),
            detail: `pass rate ${formatPercent(summary.labPassRate)}`,
          },
          {
            label: 'Concepts practised',
            value: String(summary.conceptsPractised),
            detail: `${summary.levelsReached} new levels reached`,
          },
        ],
      });
      if (kind === 'week')
        studyBlocks.push({
          type: 'bars',
          title: 'Study time per day',
          items: activityBars(summary.days, (day) =>
            new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(
              Date.parse(`${day}T00:00:00Z`),
            ),
          ),
        });
      else {
        const weeks = new Map<IsoDate, number>();
        for (const day of summary.days) {
          const week = weekStartOf(day.day);
          weeks.set(week, (weeks.get(week) ?? 0) + day.minutes);
        }
        studyBlocks.push({
          type: 'bars',
          title: 'Study time per week',
          items: [...weeks.entries()].map(([week, minutes]) => ({
            label: `Week of ${formatShortDay(Date.parse(`${week}T12:00:00Z`), 'UTC')}`,
            value: Math.round(minutes),
            display: formatMinutes(minutes),
          })),
        });
      }
      if (bundle) {
        const reached = bundle.reached.filter((item) => inPeriod(item.at, period, context.zone));
        if (reached.length > 0)
          studyBlocks.push(heading('Levels reached', 4), {
            type: 'list',
            ordered: false,
            items: reached.map((item) => [
              { text: context.conceptById.get(item.conceptId)?.title ?? item.conceptId, bold: true },
              { text: `: ${MASTERY_LABELS[item.level].toLowerCase()} on ${formatShortDay(item.at, context.zone)}` },
            ]),
          });
      }
    } else studyBlocks.push(emptyNote());
    sections.push(chapter('study', 'Study', [paragraph(period.label, 'muted'), ...studyBlocks]));

    const tradingBlocks: Block[] = [];
    const simTrades = sessions.reduce((sum, session) => sum + (session.result?.trades ?? 0), 0);
    const simR = sessions.reduce((sum, session) => sum + (session.result?.netR ?? 0), 0);
    tradingBlocks.push({
      type: 'stats',
      items: [
        {
          label: 'Simulator sessions',
          value: String(sessions.length),
          detail: `${simTrades} trades, ${formatR(simR)}`,
        },
        { label: 'Journal entries', value: String(entries.length) },
        { label: 'Closed trades', value: String(entries.filter((entry) => entry.closedAt !== null).length) },
        {
          label: 'Journal net R',
          value: formatR(entries.reduce((sum, entry) => sum + (entry.outcome.rMultiple ?? 0), 0)),
        },
      ],
    });
    sections.push(chapter('trading', 'Trading', tradingBlocks));
    sections.push(...journalChapters(entries, data.records, context, `review-${kind}`, kind === 'month'));

    if (kind === 'month' && entries.length > 0) {
      const byWeek = new Map<IsoDate, { trades: number; r: number }>();
      for (const entry of entries) {
        if (entry.outcome.rMultiple === null) continue;
        const week = weekStartOf(dayOf(entry.openedAt, context.zone));
        const row = byWeek.get(week) ?? { trades: 0, r: 0 };
        row.trades += 1;
        row.r += entry.outcome.rMultiple;
        byWeek.set(week, row);
      }
      if (byWeek.size > 0)
        sections.push(
          section('weeks', 'Week by week', [
            {
              type: 'table',
              columns: [{ label: 'Week of' }, { label: 'Trades', align: 'right' }, { label: 'Net R', align: 'right' }],
              rows: [...byWeek.entries()]
                .sort()
                .map(([week, row]) => [
                  formatShortDay(Date.parse(`${week}T12:00:00Z`), 'UTC'),
                  String(row.trades),
                  formatR(row.r),
                ]),
            },
          ]),
        );
    }

    const notes = reviewNotes(data.records, start, end, kind);
    sections.push(
      chapter(
        'reviews',
        kind === 'week' ? 'My reviews this week' : 'My reviews this month',
        notes.length > 0
          ? notes.flatMap((note) => [heading(note.title, 4), ...markdownBlocks(note.body)])
          : [
              paragraph(
                'No written reviews for this period. The journal’s Review page keeps a note for each day and each week.',
                'muted',
              ),
            ],
      ),
    );
    sections.push(
      chapter('plan', kind === 'week' ? 'Plan for next week' : 'Goals for next month', [
        { type: 'lines', count: 4, label: 'What went well' },
        { type: 'lines', count: 4, label: 'What to change' },
        {
          type: 'checklist',
          items:
            kind === 'week'
              ? [
                  { text: 'Study goal for each day set', checked: false },
                  { text: 'Concepts to revise chosen (see the quiz and progress reports)', checked: false },
                  { text: 'Models I will trade, and the ones I will not', checked: false },
                  { text: 'Maximum risk per trade and per day', checked: false },
                ]
              : [
                  { text: 'One library or track to finish', checked: false },
                  { text: 'A process score to reach in the simulator', checked: false },
                  { text: 'One rule break to stop', checked: false },
                  { text: 'A review every week', checked: false },
                ],
        },
        { type: 'lines', count: 4, label: kind === 'week' ? 'Next week' : 'Next month' },
      ]),
    );
    const label = kind === 'week' ? `Week ${settings.period.week.slice(-2).replace(/^0/, '')}` : period.label;
    return documentOf(kind === 'week' ? 'weekly-review' : 'monthly-review', settings, context, {
      title: kind === 'week' ? `Weekly Review: ${label}` : `Monthly Review: ${label}`,
      subtitle: period.label,
      summary: summary
        ? `${formatMinutes(summary.minutes)} of study on ${formatCount(summary.activeDays, 'day')}, ${summary.questions} questions, ${cardsReviewed} flashcards, ${formatCount(sessions.length, 'simulator session')} and ${formatCount(entries.length, 'journal entry', 'journal entries')}.`
        : NO_RECORDS,
      facts: [
        { label: 'Period', value: period.label },
        { label: 'Study time', value: summary ? formatMinutes(summary.minutes) : '–' },
        { label: 'Journal entries', value: String(entries.length) },
        { label: 'Simulator sessions', value: String(sessions.length) },
      ],
      sections,
      datasets: entries.length > 0 ? [tradesDataset(entries, context)] : [],
    });
  };
}

export const buildWeeklyReview = reviewBuilder('week');
export const buildMonthlyReview = reviewBuilder('month');

export type { BuildData };
