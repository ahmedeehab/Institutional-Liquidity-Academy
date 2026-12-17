'use client';

/**
 * The setup scorecard under an A+ model's example: the grade the house rubric gives the generated setup, factor by
 * factor, with what the chart shows for each. Loaded on demand, so only A+ pages fetch the grader.
 */

import { useMemo } from 'react';
import { Check, X } from 'lucide-react';
import { FactorPoints, GateChip, GradeBadge } from '@/components/domain/chips';
import { gradeScenario } from '@/engines/grading/grade';
import type { GradingRubric, ModelGrading } from '@/engines/grading/types';
import type { ScenarioBundle } from '@/engines/scenario';
import { cn } from '@/lib/cn';

export interface SetupScorecardProps {
  bundle: ScenarioBundle;
  rubric: GradingRubric;
  model: ModelGrading | null;
  /** Overview mode: the grade line only. */
  compact?: boolean;
}

export function SetupScorecard({ bundle, rubric, model, compact = false }: SetupScorecardProps) {
  const report = useMemo(() => gradeScenario(bundle, rubric, model), [bundle, rubric, model]);
  if (!report) return <p className="text-sm text-muted-foreground">This example has no trade plan to grade.</p>;
  const specs = new Map(rubric.factors.map((factor) => [factor.id, factor]));
  const missed = report.missedGates.map((id) => specs.get(id)?.label ?? id);
  const outcome =
    report.outcome === 'target'
      ? `target reached, +${report.rewardRisk.toFixed(1)} R`
      : report.outcome === 'stop'
        ? 'stopped, −1 R'
        : 'still open at the end of the chart';
  return (
    <section aria-label="Setup grade" className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <GradeBadge grade={report.grade} size="md" />
        <span className="numeric text-sm font-medium">
          {report.score} of {report.maxScore} points
        </span>
        <span className="text-sm text-muted-foreground">
          {missed.length === 0
            ? 'Every gate met'
            : `${missed.length === 1 ? 'Gate' : 'Gates'} missed: ${missed.join(', ')}`}
        </span>
        <span className="text-xs text-muted-foreground sm:ml-auto">
          {report.direction === 'long' ? 'Long' : 'Short'}, {outcome}
        </span>
      </div>
      {!compact && (
        <>
          <ul className="grid gap-x-6 gap-y-2.5 border-t p-3 text-sm md:grid-cols-2">
            {report.factors.map((factor) => {
              const spec = specs.get(factor.id);
              return (
                <li key={factor.id} className="flex gap-2">
                  {factor.met ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-bull" aria-hidden />
                  ) : (
                    <X
                      className={cn('mt-0.5 size-4 shrink-0', factor.gate ? 'text-bear' : 'text-muted-foreground')}
                      aria-hidden
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span className="sr-only">
                        {factor.met ? 'Met: ' : factor.gate ? 'Gate missed: ' : 'Missed: '}
                      </span>
                      {spec?.label ?? factor.id}
                      {factor.gate && <GateChip />}
                      <FactorPoints weight={factor.weight} />
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{factor.evidence}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            The grade judges the setup at the entry. The outcome is shown beside it, not counted in it: an A+ setup can
            still lose.
          </p>
        </>
      )}
    </section>
  );
}
