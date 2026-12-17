/** Pieces the progress views share: a titled section, the level badge, an achievement's badge and the change pill. */

import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { Award, Lock, Medal, Trophy } from 'lucide-react';
import type { MasteryLevel } from '@/engines/mastery/types';
import type { AchievementStatus } from '@/engines/progress/types';
import { cn } from '@/lib/cn';
import { formatInZone } from '@/lib/time';
import { LEVEL_TONES, MASTERY_LEVEL_HINTS, MASTERY_LEVEL_LABELS, TIER_LABELS, TIER_TONES } from '../labels';

export function Section({
  id,
  title,
  description,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  action?: { label: string; href: Route };
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn('flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 id={id} className="text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action && (
          <Link href={action.href} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function LevelBadge({ level, className }: { level: MasteryLevel; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', className)}
      title={MASTERY_LEVEL_HINTS[level]}
    >
      <span className={cn('size-2.5 rounded-full', LEVEL_TONES[level])} aria-hidden />
      {MASTERY_LEVEL_LABELS[level]}
    </span>
  );
}

const TIER_ICONS = { bronze: Award, silver: Medal, gold: Trophy } as const;

export function AchievementBadge({
  status,
  zone,
  compact = false,
}: {
  status: AchievementStatus;
  zone: string;
  compact?: boolean;
}) {
  const { definition, unlocked } = status;
  const Icon = unlocked ? TIER_ICONS[definition.tier] : Lock;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3',
        unlocked ? 'bg-card' : 'bg-muted/30',
        compact && 'p-2.5',
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full border',
          unlocked ? TIER_TONES[definition.tier] : 'border-dashed text-muted-foreground',
        )}
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
          {definition.title}
          <span className="text-xs font-normal text-muted-foreground">{TIER_LABELS[definition.tier]}</span>
        </p>
        <p className="text-xs text-muted-foreground">{definition.description}</p>
        {unlocked && status.unlockedAt !== null ? (
          <p className="text-xs text-success">Unlocked {formatInZone(status.unlockedAt, zone, 'd MMM yyyy')}</p>
        ) : (
          !compact && (
            <div className="flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${Math.round(status.progress * 100)}%` }}
                />
              </span>
              <span className="numeric text-xs text-muted-foreground">
                {Math.min(status.current, definition.rule.target)} / {definition.rule.target}
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** A change against the previous period, coloured by whether more is better. */
export function Change({ value, unit = '', label }: { value: number | null; unit?: string; label: string }) {
  if (value === null) return <span className="text-xs text-muted-foreground">No earlier figure</span>;
  const rounded = Math.round(value * 10) / 10;
  return (
    <span
      className={cn(
        'numeric text-xs',
        rounded > 0 ? 'text-success' : rounded < 0 ? 'text-bear' : 'text-muted-foreground',
      )}
    >
      {rounded > 0 ? '+' : rounded < 0 ? '−' : '±'}
      {Math.abs(rounded)}
      {unit} {label}
    </span>
  );
}

/** A labelled figure with an optional change line. */
export function Figure({
  label,
  value,
  caption,
  change,
}: {
  label: string;
  value: string;
  caption?: ReactNode;
  change?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="numeric text-2xl font-semibold tracking-tight">{value}</span>
      {caption ? <span className="numeric text-xs text-muted-foreground">{caption}</span> : null}
      {change}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{children}</p>;
}
