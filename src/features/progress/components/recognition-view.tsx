'use client';

/**
 * Pattern recognition: the Learning Lab's five labs and the chart questions, by archetype, market condition and
 * liquidity class, with what each class is most often mistaken for and how grades are given against the rubric's.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { navLab } from '@/content-runtime/nav-catalog';
import { ARCHETYPE_LABELS, CLASS_LABELS, CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { EXAMPLE_ARCHETYPES, LIQUIDITY_CLASSES, MARKET_CONDITIONS, type LiquidityClass } from '@/engines/core';
import { cellRate, commonestConfusions, recognitionStats } from '@/engines/progress/recognition';
import type { AccuracyCell } from '@/engines/progress/types';
import { formatProbability } from '@/lib/format';
import type { ProgressModel } from '../types';
import { BarList, ConfusionTable, type BarRow } from './charts';
import { EmptyNote, Figure, Section } from './parts';

function rows<K extends string>(
  keys: readonly K[],
  cells: Partial<Record<K, AccuracyCell>>,
  label: (key: K) => string,
  tone: string,
): BarRow[] {
  return keys
    .filter((key) => (cells[key]?.attempts ?? 0) > 0)
    .map((key) => {
      const cell = cells[key]!;
      return {
        key,
        label: label(key),
        share: cell.passed / cell.attempts,
        value: `${cellRate(cell)}%`,
        caption: `${cell.passed} of ${cell.attempts}`,
        tone,
      };
    });
}

export function RecognitionView({ model }: { model: ProgressModel }) {
  const stats = useMemo(
    () =>
      recognitionStats(
        model.loaded.sources.labRuns,
        model.loaded.sources.attempts,
        (id) => model.conceptById.get(id)?.classification ?? null,
      ),
    [model],
  );
  const confusions = commonestConfusions(stats.classes);
  const hasQuestions = stats.classes.total > 0 || stats.grades.total > 0;

  if (stats.rounds === 0 && !hasQuestions && Object.keys(stats.byArchetype).length === 0)
    return (
      <EmptyNote>
        Nothing to read yet. Play a round in the{' '}
        <Link href={href('lab')} className="text-primary underline-offset-2 hover:underline">
          Learning lab
        </Link>{' '}
        or classify a chart in a concept’s self-check.
      </EmptyNote>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Lab rounds"
          value={String(stats.rounds)}
          caption={stats.rounds > 0 ? `${stats.passed} passed (70 or more)` : null}
        />
        <Figure
          label="Classes read right"
          value={stats.classes.total > 0 ? formatProbability(stats.classes.correct / stats.classes.total) : '–'}
          caption={
            stats.classes.total > 0 ? `${stats.classes.correct} of ${stats.classes.total}` : 'No classified takes yet'
          }
        />
        <Figure
          label="Grades matching the rubric"
          value={stats.grades.total > 0 ? formatProbability(stats.grades.correct / stats.grades.total) : '–'}
          caption={stats.grades.total > 0 ? `${stats.grades.correct} of ${stats.grades.total}` : 'No graded setups yet'}
        />
        <Figure
          label="Traps and failures read right"
          value={String(stats.trapsRight)}
          caption="Lab rounds and questions"
        />
      </div>

      <Section id="labs-heading" title="Labs" action={{ label: 'Open the lab', href: href('lab') }}>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {stats.labs.map((lab) => {
            const trend = lab.recent !== null && lab.previous !== null ? lab.recent - lab.previous : null;
            return (
              <li key={lab.lab} className="flex flex-col gap-1.5 rounded-lg border p-3">
                <Link href={href('labGuide', { lab: lab.lab })} className="text-sm font-medium hover:underline">
                  {navLab(lab.lab)?.title ?? lab.lab}
                </Link>
                {lab.rounds === 0 ? (
                  <p className="text-xs text-muted-foreground">Not played yet.</p>
                ) : (
                  <>
                    <p className="numeric text-2xl font-semibold">{lab.average}</p>
                    <p className="text-xs text-muted-foreground">
                      Average of {lab.rounds} {lab.rounds === 1 ? 'round' : 'rounds'} · {lab.passed} passed ·{' '}
                      {lab.finishedRuns} {lab.finishedRuns === 1 ? 'run' : 'runs'} finished
                      {lab.best !== null && ` · best run ${lab.best}`}
                    </p>
                    {trend !== null && (
                      <p className={trend >= 0 ? 'numeric text-xs text-success' : 'numeric text-xs text-bear'}>
                        Last 10 rounds {lab.recent} ({trend >= 0 ? '+' : '−'}
                        {Math.abs(trend)} on the 10 before)
                      </p>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="archetypes-heading"
          title="By archetype"
          description="Share of lab rounds passed and questions right."
        >
          <BarList
            label="Accuracy by archetype"
            rows={rows(EXAMPLE_ARCHETYPES, stats.byArchetype, (key) => ARCHETYPE_LABELS[key], 'bg-chart-4')}
          />
        </Section>
        <Section id="conditions-heading" title="By market condition">
          <BarList
            label="Accuracy by market condition"
            rows={rows(MARKET_CONDITIONS, stats.byCondition, (key) => CONDITION_LABELS[key], 'bg-chart-2')}
          />
        </Section>
      </div>

      <Section id="classes-heading" title="By liquidity class">
        <BarList
          label="Accuracy by liquidity class"
          rows={rows(LIQUIDITY_CLASSES, stats.byClass, (key) => CLASS_LABELS[key], 'bg-chart-1')}
        />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="class-matrix-heading"
          title="Classes: what was it, what did you call it"
          description="Classify rounds and chart questions."
        >
          {stats.classes.total === 0 ? (
            <EmptyNote>Classify a take in the lab or a self-check to fill this in.</EmptyNote>
          ) : (
            <>
              <ConfusionTable
                labels={LIQUIDITY_CLASSES}
                counts={stats.classes.counts}
                name={(value: LiquidityClass) => CLASS_LABELS[value]}
                caption={`${stats.classes.correct} of ${stats.classes.total} read right.`}
              />
              {confusions.length > 0 && (
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {confusions.map((item) => (
                    <li key={`${item.expected}-${item.answered}`}>
                      A {CLASS_LABELS[item.expected].toLowerCase()} called a {CLASS_LABELS[item.answered].toLowerCase()}{' '}
                      {item.count} {item.count === 1 ? 'time' : 'times'}.
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Section>
        <Section
          id="grade-matrix-heading"
          title="Grades: the rubric’s against yours"
          description="Grade rounds and grading questions."
        >
          {stats.grades.total === 0 ? (
            <EmptyNote>Grade a setup in the lab or a self-check to fill this in.</EmptyNote>
          ) : (
            <ConfusionTable
              labels={stats.grades.labels}
              counts={stats.grades.counts}
              name={(value: string) => value}
              caption={`${stats.grades.correct} of ${stats.grades.total} graded as the rubric did.`}
            />
          )}
        </Section>
      </div>
    </div>
  );
}
