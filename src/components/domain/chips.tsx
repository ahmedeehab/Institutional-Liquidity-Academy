/** Trading-domain chips and badges (Blueprint §5, domain primitives). */

import { ARCHETYPE_LABELS, CLASS_LABELS, CONDITION_LABELS } from '@/config/labels';
import { TIMEFRAMES, type LiquidityClass } from '@/engines/core';
import type { SetupGrade } from '@/engines/grading/types';
import { pluralize } from '@/lib/strings';
import { cn } from '@/lib/cn';
import type {
  ArchetypeChipProps,
  ClassificationBadgeProps,
  ConditionChipProps,
  SessionChipProps,
  TimeframeChipProps,
} from './types';

const CLASS_STYLES: Record<LiquidityClass, string> = {
  sweep: 'border-sweep/40 bg-sweep/12 text-sweep',
  grab: 'border-grab/40 bg-grab/12 text-grab',
  reclaim: 'border-reclaim/40 bg-reclaim/12 text-reclaim',
  breakout: 'border-breakout/40 bg-breakout/12 text-breakout',
  hybrid: 'border-hybrid/40 bg-hybrid/12 text-hybrid',
};

const chip = 'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap';

const GRADE_STYLES: Record<SetupGrade, string> = {
  'A+': 'border-bull/40 bg-bull/12 text-bull',
  A: 'border-primary/40 bg-primary/10 text-primary',
  B: 'border-warning/40 bg-warning/12 text-warning',
  C: 'border-bear/40 bg-bear/12 text-bear',
};

/** Marks a rubric factor that must be met for an A or A+ grade. */
export function GateChip({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'ml-1.5 rounded border px-1 text-[0.65rem] font-normal tracking-wide text-muted-foreground uppercase',
        className,
      )}
    >
      Gate
    </span>
  );
}

/** A rubric factor's weight: "1 point", "2 points". */
export function FactorPoints({ weight }: { weight: number }) {
  return <span className="numeric ml-1.5 text-xs font-normal text-muted-foreground">{pluralize(weight, 'point')}</span>;
}

/** A setup grade from the house A+ rubric: A+, A, B or C (no trade). */
export function GradeBadge({
  grade,
  size = 'sm',
  className,
}: {
  grade: SetupGrade;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <span
      className={cn(chip, 'numeric', GRADE_STYLES[grade], size === 'md' && 'px-2.5 py-1 text-sm', className)}
      title={grade === 'C' ? 'Grade C: no trade' : `Grade ${grade}`}
    >
      {grade}
    </span>
  );
}

/** Sweep, grab, reclaim, breakout or hybrid, with confidence and an ambiguity marker when relevant. */
export function ClassificationBadge({
  value,
  confidence = null,
  ambiguous = false,
  size = 'sm',
  className,
}: ClassificationBadgeProps & { className?: string }) {
  const label = CLASS_LABELS[value];
  const confidenceText = confidence === null ? null : `${Math.round(confidence * 100)}%`;
  return (
    <span
      className={cn(chip, CLASS_STYLES[value], size === 'md' && 'px-2.5 py-1 text-sm', className)}
      title={ambiguous ? `${label} (ambiguous: features of another class are present)` : label}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
      {ambiguous && <span aria-label="ambiguous">?</span>}
      {confidenceText && <span className="numeric text-current/70">{confidenceText}</span>}
    </span>
  );
}

export function TimeframeChip({ timeframe, active, onSelect, className }: TimeframeChipProps & { className?: string }) {
  const spec = TIMEFRAMES[timeframe];
  const classes = cn(
    chip,
    'numeric min-w-9 justify-center',
    active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
    onSelect &&
      'cursor-pointer hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
    className,
  );
  if (!onSelect) {
    return (
      <span className={classes} title={spec.label}>
        {spec.shortLabel}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      aria-pressed={active}
      title={spec.label}
      onClick={() => onSelect(timeframe)}
    >
      {spec.shortLabel}
    </button>
  );
}

export function ConditionChip({ condition, className }: ConditionChipProps & { className?: string }) {
  return <span className={cn(chip, 'bg-card text-foreground', className)}>{CONDITION_LABELS[condition]}</span>;
}

export function ArchetypeChip({ archetype, className }: ArchetypeChipProps & { className?: string }) {
  const tone = archetype === 'failed' || archetype === 'trap' ? 'border-bear/40 text-bear' : 'text-muted-foreground';
  return <span className={cn(chip, 'bg-card', tone, className)}>{ARCHETYPE_LABELS[archetype]}</span>;
}

const SESSION_STYLES: Record<string, string> = {
  asia: 'border-session-asia/40 text-session-asia',
  london: 'border-session-london/40 text-session-london',
  'new-york': 'border-session-new-york/40 text-session-new-york',
};

export function SessionChip({ sessionId, label, className }: SessionChipProps & { className?: string }) {
  return (
    <span className={cn(chip, 'bg-card', SESSION_STYLES[sessionId] ?? 'text-muted-foreground', className)}>
      {label}
    </span>
  );
}
