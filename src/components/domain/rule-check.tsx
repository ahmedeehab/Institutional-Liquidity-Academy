'use client';

/**
 * A playbook's rules checked against what a source knows (Blueprint §18.6): each condition met, failed or not known,
 * section by section, with the verdict. The journal checks an entry's recorded context; the simulator checks the
 * market at the ticket.
 */

import { CircleCheck, CircleHelp, CircleX } from 'lucide-react';
import { describeCondition, RULE_SECTION_LABELS, type ConceptTitle } from '@/engines/playbook/describe';
import { conditionCounts, effectiveVerdict } from '@/engines/playbook/evaluate';
import {
  EVALUATED_SECTIONS,
  type ConditionResult,
  type PlaybookEvaluation,
  type Verdict,
} from '@/engines/playbook/types';
import { cn } from '@/lib/cn';

const VERDICT_TEXT: Record<Verdict, string> = {
  pass: 'The setup meets the rules',
  fail: 'The setup breaks the rules',
  unknown: 'Some rules cannot be checked here',
};

/** Whether a condition counts in the setup's favour: met for a rule, not matched for an invalidation. */
function outcome(leaf: ConditionResult): 'good' | 'bad' | 'unknown' {
  const effective = effectiveVerdict(leaf);
  if (effective === 'unknown') return 'unknown';
  const good = leaf.section === 'invalidation' ? effective === 'fail' : effective === 'pass';
  return good ? 'good' : 'bad';
}

export function RuleCheck({
  evaluation,
  conceptTitle,
  unknownNote,
  compact = false,
  className,
}: {
  evaluation: PlaybookEvaluation;
  conceptTitle?: ConceptTitle;
  /** Why some conditions are unknown here (what the source does not record). */
  unknownNote?: string;
  /** Only the failed and unknown conditions. */
  compact?: boolean;
  className?: string;
}) {
  const counts = conditionCounts(evaluation);
  const sections = EVALUATED_SECTIONS.map((section) => ({
    section,
    leaves: evaluation.sections[section].leaves.filter((leaf) => !compact || outcome(leaf) !== 'good'),
  })).filter((item) => item.leaves.length > 0);
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <p
        className={cn(
          'flex items-center gap-2 text-sm font-medium',
          evaluation.verdict === 'pass'
            ? 'text-bull'
            : evaluation.verdict === 'fail'
              ? 'text-bear'
              : 'text-muted-foreground',
        )}
        role="status"
      >
        {evaluation.verdict === 'pass' ? (
          <CircleCheck aria-hidden className="size-4" />
        ) : evaluation.verdict === 'fail' ? (
          <CircleX aria-hidden className="size-4" />
        ) : (
          <CircleHelp aria-hidden className="size-4" />
        )}
        {VERDICT_TEXT[evaluation.verdict]}
        <span className="numeric text-xs font-normal text-muted-foreground">
          {counts.met} met · {counts.failed} failed · {counts.unknown} unknown
        </span>
      </p>
      {sections.length > 0 && (
        <dl className="grid gap-2 sm:grid-cols-2">
          {sections.map(({ section, leaves }) => (
            <div key={section} className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {RULE_SECTION_LABELS[section]}
                {section === 'invalidation' ? ' (cancels when met)' : ''}
              </dt>
              {leaves.map((leaf) => {
                const result = outcome(leaf);
                return (
                  <dd key={`${section}/${leaf.path}`} className="flex items-start gap-1.5 text-sm">
                    {result === 'good' ? (
                      <CircleCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-bull" />
                    ) : result === 'bad' ? (
                      <CircleX aria-hidden className="mt-0.5 size-3.5 shrink-0 text-bear" />
                    ) : (
                      <CircleHelp aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className={cn(result === 'unknown' && 'text-muted-foreground')}>
                      <span className="sr-only">
                        {result === 'good' ? 'Met: ' : result === 'bad' ? 'Failed: ' : 'Not known: '}
                      </span>
                      {leaf.negated ? 'Not: ' : ''}
                      {describeCondition(leaf.condition, conceptTitle)}
                    </span>
                  </dd>
                );
              })}
            </div>
          ))}
        </dl>
      )}
      {counts.unknown > 0 && unknownNote && <p className="text-xs text-muted-foreground">{unknownNote}</p>}
    </div>
  );
}
