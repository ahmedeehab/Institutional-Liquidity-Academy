'use client';

/**
 * The pre-trade checklist: the house A+ rubric as a list to tick for a setup of your own, graded live with the same
 * rules that grade the generated examples. Choosing an A+ model adds its own gates. Nothing is saved.
 */

import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { FactorPoints, GateChip, GradeBadge } from '@/components/domain/chips';
import { Button } from '@/components/ui/button';
import type { ContentNode } from '@/engines/content';
import { gradeFromFactors } from '@/engines/grading/bands';
import {
  GRADE_FACTOR_GROUPS,
  type GradeFactorGroup,
  type GradeFactorId,
  type GradingRubric,
  type SetupGrade,
} from '@/engines/grading/types';

const GROUP_LABELS: Record<GradeFactorGroup, string> = {
  narrative: 'Narrative',
  time: 'Time',
  liquidity: 'Liquidity',
  structure: 'Structure',
  location: 'Location',
  risk: 'Risk',
};

export interface ChecklistModel {
  id: string;
  title: string;
  /** Factors this model adds as gates. */
  requires: GradeFactorId[];
  /** Labels of the session windows the model trades; empty means any killzone. */
  windows: string[];
}

export interface PreTradeChecklistProps {
  rubric: GradingRubric;
  /** Each factor's rule, compiled from the rubric. */
  rules: Partial<Record<GradeFactorId, ContentNode[]>>;
  /** What each grade means for the trade. */
  meanings: Partial<Record<SetupGrade, ContentNode[]>>;
  models: ChecklistModel[];
}

export function PreTradeChecklist({ rubric, rules, meanings, models }: PreTradeChecklistProps) {
  const [met, setMet] = useState<Set<GradeFactorId>>(() => new Set());
  const [modelId, setModelId] = useState('');
  const model = models.find((candidate) => candidate.id === modelId) ?? null;
  const summary = useMemo(() => gradeFromFactors(rubric, met, model?.requires ?? []), [rubric, met, model]);
  const gates = new Set<GradeFactorId>([
    ...rubric.factors.filter((factor) => factor.gate).map((factor) => factor.id),
    ...(model?.requires ?? []),
  ]);
  const label = (id: GradeFactorId) => rubric.factors.find((factor) => factor.id === id)?.label ?? id;
  const toggle = (id: GradeFactorId) =>
    setMet((value) => {
      const next = new Set(value);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="checklist-model" className="text-sm text-muted-foreground">
              Grading for
            </label>
            <select
              id="checklist-model"
              value={modelId}
              onChange={(event) => setModelId(event.target.value)}
              className="h-8 max-w-full rounded-md border bg-background px-2 text-sm"
            >
              <option value="">The house rubric</option>
              {models.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.title}
                </option>
              ))}
            </select>
          </div>
          {model && (
            <p className="text-xs text-muted-foreground">
              {model.title}
              {model.requires.length > 0
                ? ` has its own ${model.requires.length === 1 ? 'gate' : 'gates'}: ${model.requires.map(label).join('; ')}.`
                : ' adds no gates to the house rubric.'}
              {model.windows.length > 0 ? ` Its take must come in the ${model.windows.join(' or ')}.` : ''}
            </p>
          )}
        </div>
        {/* On a phone the summary sits below the list: a sticky copy of the grade stays in view while ticking. */}
        <div
          aria-hidden
          className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 flex items-center gap-2 rounded-lg border bg-background/95 px-3 py-2 backdrop-blur lg:hidden"
        >
          <GradeBadge grade={summary.grade} />
          <span className="numeric text-sm font-medium">
            {summary.score} of {summary.maxScore} points
          </span>
          {summary.missedGates.length > 0 && (
            <span className="truncate text-xs text-muted-foreground">
              {summary.missedGates.length === 1 ? '1 gate missing' : `${summary.missedGates.length} gates missing`}
            </span>
          )}
        </div>
        {GRADE_FACTOR_GROUPS.map((group) => {
          const factors = rubric.factors.filter((factor) => factor.group === group);
          if (factors.length === 0) return null;
          return (
            <fieldset key={group} className="rounded-lg border bg-card p-3">
              <legend className="px-1 text-sm font-semibold">{GROUP_LABELS[group]}</legend>
              <ul className="flex flex-col gap-3">
                {factors.map((factor) => (
                  <li key={factor.id}>
                    <label className="flex cursor-pointer gap-3">
                      <input
                        type="checkbox"
                        className="mt-1 size-4 shrink-0 accent-primary"
                        checked={met.has(factor.id)}
                        onChange={() => toggle(factor.id)}
                      />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium">
                          {factor.label}
                          {gates.has(factor.id) && <GateChip />}
                          <FactorPoints weight={factor.weight} />
                        </span>
                        <ContentBlocks nodes={rules[factor.id]} className="text-xs text-muted-foreground" />
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>
      <aside
        aria-label="Your grade"
        className="flex h-fit flex-col gap-3 rounded-lg border bg-card p-4 lg:sticky lg:top-20"
      >
        <div className="flex items-center gap-3" aria-live="polite">
          <GradeBadge grade={summary.grade} size="md" />
          <span className="numeric text-sm font-medium">
            {summary.score} of {summary.maxScore} points
          </span>
        </div>
        <ContentBlocks nodes={meanings[summary.grade]} />
        {summary.missedGates.length > 0 && (
          <div>
            <p className="text-xs font-medium">
              {summary.missedGates.length === 1 ? 'Gate still missing' : 'Gates still missing'}
            </p>
            <ul className="mt-1 list-disc pl-4 text-xs text-muted-foreground">
              {summary.missedGates.map((id) => (
                <li key={id}>{label(id)}</li>
              ))}
            </ul>
          </div>
        )}
        <Button variant="outline" size="sm" className="self-start" onClick={() => setMet(new Set())}>
          <RotateCcw className="size-3.5" aria-hidden /> Clear
        </Button>
        <p className="text-xs text-muted-foreground">
          Nothing here is saved. The grade checks the process, not the outcome, and it is not a signal to trade.
        </p>
      </aside>
    </div>
  );
}
