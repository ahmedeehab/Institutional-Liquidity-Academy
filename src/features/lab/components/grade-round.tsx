'use client';

/** Grade the setup: at the entry, tick the rubric factors the setup meets; then compare with the grader. */

import { useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import type { ContentNode } from '@/engines/content';
import { gradeFromFactors } from '@/engines/grading/bands';
import type { GradeFactorId, GradingRubric } from '@/engines/grading/types';
import type { GradeTask } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import { chartLabel } from '../lib/format';
import {
  REVEAL_LAYERS,
  RoundChart,
  RoundLayout,
  RoundResult,
  SubmitButton,
  WORK_LAYERS,
  type RoundProps,
} from './round-parts';

export function GradeRound({
  prepared,
  mode,
  response,
  result,
  onSubmit,
  focusResult,
  rubric,
  rules,
}: RoundProps & { rubric: GradingRubric; rules: Partial<Record<GradeFactorId, ContentNode[]>> }) {
  const task = prepared.task as GradeTask;
  const [met, setMet] = useState<Set<GradeFactorId>>(() => new Set(response?.lab === 'grade' ? response.met : []));
  const review = mode === 'review' && result?.feedback.lab === 'grade';
  const offChart = new Map(task.offChart.map((item) => [item.id, item.evidence]));
  const extraGates = task.report.factors
    .filter((factor) => factor.gate && !rubric.factors.find((spec) => spec.id === factor.id)?.gate)
    .map((factor) => factor.id);
  const live = gradeFromFactors(rubric, met, extraGates);
  const gates = new Set([...rubric.factors.filter((spec) => spec.gate).map((spec) => spec.id), ...extraGates]);
  const symbol = prepared.bundle.instrument.symbol;
  // The plan's levels stay in view.
  const planPrices = prepared.bundle.groundTruth.annotations.flatMap((annotation) =>
    annotation.id.startsWith('plan-') && annotation.geometry.type === 'level' ? [annotation.geometry.price] : [],
  );

  const toggle = (id: GradeFactorId, on: boolean) =>
    setMet((value) => {
      const next = new Set(value);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.({ lab: 'grade', met: rubric.factors.map((spec) => spec.id).filter((id) => met.has(id)) });
  };

  return (
    <RoundLayout
      chart={
        <RoundChart
          prepared={prepared}
          cursor={task.cursor}
          layers={review ? REVEAL_LAYERS.grade : WORK_LAYERS.grade}
          includePrices={planPrices}
          label={chartLabel(symbol, task, task.cursor, 'The trade plan is drawn at the entry.')}
        />
      }
      below={
        task.offChart.length > 0 ? (
          <section aria-label="Facts the chart cannot show" className="rounded-lg border bg-muted/40 p-3 text-sm">
            <h2 className="mb-1 font-semibold">Off the chart</h2>
            <ul className="flex flex-col gap-1 text-muted-foreground">
              {task.offChart.map((item) => (
                <li key={item.id}>
                  <span className="font-medium text-foreground">
                    {rubric.factors.find((spec) => spec.id === item.id)?.label ?? item.id}:
                  </span>{' '}
                  {item.evidence}
                </li>
              ))}
            </ul>
          </section>
        ) : undefined
      }
      panel={
        review && result.feedback.lab === 'grade' ? (
          <RoundResult result={result} takeFocus={focusResult}>
            <ul className="flex flex-col gap-2" aria-label="Factor by factor">
              {result.feedback.factors.map((factor) => {
                const agreed = factor.learner === factor.grader;
                return (
                  <li key={factor.id} className={cn('rounded-md border p-2 text-sm', !agreed && 'border-warning/50')}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">
                        {rubric.factors.find((spec) => spec.id === factor.id)?.label ?? factor.id}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-xs">
                        {factor.grader ? (
                          <Check className="size-3.5 text-success" aria-hidden />
                        ) : (
                          <X className="size-3.5 text-destructive" aria-hidden />
                        )}
                        {factor.grader ? 'met' : 'not met'}
                        {!agreed && <Badge variant="outline">you: {factor.learner ? 'met' : 'not met'}</Badge>}
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">{factor.evidence}</p>
                  </li>
                );
              })}
            </ul>
          </RoundResult>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Your grade">
            <p className="text-sm text-pretty">
              The entry has just filled. Tick every factor of the house rubric this setup meets; the facts under the
              chart cover what it cannot show.
            </p>
            <ul className="flex flex-col gap-2">
              {rubric.factors.map((spec) => (
                <li key={spec.id} className="flex items-start gap-2">
                  <Checkbox
                    id={`lab-factor-${spec.id}`}
                    checked={met.has(spec.id)}
                    onCheckedChange={(value) => toggle(spec.id, value === true)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`lab-factor-${spec.id}`} className="font-normal">
                      {spec.label}
                      {gates.has(spec.id) && (
                        <Badge variant="secondary" className="ml-1.5">
                          gate
                        </Badge>
                      )}
                    </Label>
                    {offChart.has(spec.id) ? (
                      <p className="text-xs text-muted-foreground">Off the chart: see the facts under it.</p>
                    ) : (
                      <details className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer select-none">What counts</summary>
                        <ContentBlocks nodes={rules[spec.id]} className="mt-1" />
                      </details>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{spec.weight} pt</span>
                </li>
              ))}
            </ul>
            <p className="text-sm" aria-live="polite">
              Your ticks grade <strong>{live.grade}</strong>{' '}
              <span className="text-muted-foreground">
                ({live.score} of {live.maxScore}
                {live.missedGates.length > 0
                  ? `, ${live.missedGates.length} ${live.missedGates.length === 1 ? 'gate' : 'gates'} missed`
                  : ''}
                ).
              </span>
            </p>
            <SubmitButton disabled={false}>Grade it</SubmitButton>
          </form>
        )
      }
    />
  );
}
