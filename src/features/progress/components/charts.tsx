/**
 * Small charts of the progress pages, drawn with SVG and CSS so no chart library ships: a goal ring, the domain radar,
 * labelled bars, stacked day bars, the streak heatmap, a level bar and a confusion matrix. Each carries a text
 * alternative.
 */

import { Fragment } from 'react';
import { MASTERY_LEVELS, type MasteryLevel } from '@/engines/mastery/types';
import { ACTIVITY_AREAS, type ActivityArea, type DayStatus, type StreakDay } from '@/engines/progress/types';
import { cn } from '@/lib/cn';
import { AREA_LABELS, AREA_TONES, formatMinutes, LEVEL_TONES, MASTERY_LEVEL_LABELS } from '../labels';

export { GoalRing } from './goal-ring';

// ---- Radar ----------------------------------------------------------------------------------------------

export interface RadarAxis {
  key: string;
  label: string;
  /** 0–1. */
  value: number;
}

export function RadarChart({ axes, label }: { axes: readonly RadarAxis[]; label: string }) {
  const centre = 150;
  const radius = 100;
  const point = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
    return [centre + Math.cos(angle) * radius * value, centre + Math.sin(angle) * radius * value] as const;
  };
  const polygon = axes.map((axis, index) => point(index, Math.max(0.02, axis.value)).join(',')).join(' ');
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 300 300" className="w-full max-w-sm" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <polygon
            key={ring}
            points={axes.map((_, index) => point(index, ring).join(',')).join(' ')}
            fill="none"
            className="stroke-border"
            strokeWidth="1"
          />
        ))}
        {axes.map((axis, index) => {
          const [x, y] = point(index, 1);
          return (
            <line key={axis.key} x1={centre} y1={centre} x2={x} y2={y} className="stroke-border" strokeWidth="1" />
          );
        })}
        <polygon points={polygon} className="fill-primary/20 stroke-primary" strokeWidth="2" />
        {axes.map((axis, index) => {
          const [x, y] = point(index, 1.2);
          const anchor = Math.abs(x - centre) < 8 ? 'middle' : x > centre ? 'start' : 'end';
          return (
            <text
              key={axis.key}
              x={x}
              y={y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-muted-foreground text-[9px]"
            >
              <title>{`${axis.label}: ${Math.round(axis.value * 100)}%`}</title>
              {axis.label.length > 16 ? `${axis.label.slice(0, 15)}…` : axis.label}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}

// ---- Bars -----------------------------------------------------------------------------------------------

export interface BarRow {
  key: string;
  label: string;
  /** The bar's length, 0–1. */
  share: number;
  value: string;
  caption?: string;
  tone?: string;
}

export function BarList({ rows, label }: { rows: readonly BarRow[]; label: string }) {
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground" title={row.label}>
            {row.label}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span
              className={cn('block h-full rounded-full', row.tone ?? 'bg-primary')}
              style={{ width: `${Math.round(Math.min(1, Math.max(0, row.share)) * 100)}%` }}
            />
          </span>
          <span className="numeric text-right whitespace-nowrap">
            {row.value}
            {row.caption && <span className="ml-1.5 text-xs text-muted-foreground">{row.caption}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One bar split by mastery level, with its legend. */
export function LevelBar({ counts, total }: { counts: Record<MasteryLevel, number>; total: number }) {
  const shown = MASTERY_LEVELS.filter((level) => counts[level] > 0);
  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex h-3 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={shown.map((level) => `${counts[level]} ${MASTERY_LEVEL_LABELS[level].toLowerCase()}`).join(', ')}
      >
        {shown.map((level) => (
          <span
            key={level}
            className={LEVEL_TONES[level]}
            style={{ width: `${(counts[level] / Math.max(1, total)) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {MASTERY_LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-[2px]', LEVEL_TONES[level])} aria-hidden />
            {MASTERY_LEVEL_LABELS[level]} <span className="numeric text-foreground">{counts[level]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Day bars ---------------------------------------------------------------------------------------------

export interface DayBar {
  day: string;
  label: string;
  byArea: Partial<Record<ActivityArea, number>>;
  goalMet: boolean;
}

/** Minutes per day, stacked by area, with the goal as a line. */
export function DayBars({ days, goal, label }: { days: readonly DayBar[]; goal: number; label: string }) {
  const totals = days.map((day) => Object.values(day.byArea).reduce<number>((sum, value) => sum + (value ?? 0), 0));
  const max = Math.max(goal * 1.25, ...totals, 1);
  const areas = ACTIVITY_AREAS.filter((area) => days.some((day) => (day.byArea[area] ?? 0) > 0));
  return (
    <figure className="flex flex-col gap-3">
      <div className="relative">
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-success"
          style={{ bottom: `calc(${(goal / max) * 100}% * 0.8 + 1.25rem)` }}
          aria-hidden
        />
        <ol
          className="flex h-40 items-end gap-1"
          role="img"
          aria-label={`${label}: ${days.map((day, index) => `${day.label} ${formatMinutes(totals[index]!)}`).join(', ')}`}
        >
          {days.map((day, index) => (
            <li key={day.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span
                className="flex w-full max-w-8 flex-col-reverse overflow-hidden rounded-t-sm"
                style={{ height: `${(totals[index]! / max) * 80}%` }}
                title={`${day.label}: ${formatMinutes(totals[index]!)}${day.goalMet ? ' (goal met)' : ''}`}
              >
                {ACTIVITY_AREAS.map((area) =>
                  (day.byArea[area] ?? 0) > 0 ? (
                    <span
                      key={area}
                      className={AREA_TONES[area]}
                      style={{ height: `${((day.byArea[area] ?? 0) / Math.max(totals[index]!, 1e-9)) * 100}%` }}
                    />
                  ) : null,
                )}
              </span>
              <span
                className={cn(
                  'h-4 text-[10px] leading-4 text-muted-foreground',
                  day.goalMet && 'font-semibold text-success',
                )}
              >
                {day.label}
              </span>
            </li>
          ))}
        </ol>
      </div>
      {areas.length > 0 && (
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {areas.map((area) => (
            <span key={area} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-[2px]', AREA_TONES[area])} aria-hidden />
              {AREA_LABELS[area]}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed border-success" aria-hidden /> Daily goal
          </span>
        </figcaption>
      )}
    </figure>
  );
}

// ---- Streak heatmap -------------------------------------------------------------------------------------

export const STATUS_TONES: Record<DayStatus, string> = {
  met: 'bg-success',
  logged: 'bg-success/60',
  frozen: 'bg-info/60',
  partial: 'bg-success/25',
  missed: 'bg-muted',
  today: 'bg-muted ring-1 ring-primary',
  future: 'bg-transparent',
};

export const STATUS_LABELS: Record<DayStatus, string> = {
  met: 'goal met',
  logged: 'practised (before time was tracked)',
  frozen: 'kept by a streak freeze',
  partial: 'under the goal',
  missed: 'no study',
  today: 'today, goal not met yet',
  future: '',
};

/** Days as weeks in columns, Monday at the top (the first day must be a Monday). */
export function StreakHeatmap({ days, label }: { days: readonly StreakDay[]; label: string }) {
  const columns: StreakDay[][] = [];
  for (const day of days) {
    if ((columns[columns.length - 1]?.length ?? 7) === 7) columns.push([]);
    columns[columns.length - 1]!.push(day);
  }
  const met = days.filter((day) => day.status === 'met' || day.status === 'logged').length;
  return (
    <figure className="flex flex-col gap-2">
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-0.5" role="img" aria-label={`${label}: the goal met on ${met} days.`}>
          {columns.map((column) => (
            <div key={column[0]!.day} className="flex flex-col gap-0.5">
              {column.map((day) => (
                <span
                  key={day.day}
                  className={cn('size-2.5 rounded-[2px] sm:size-3', STATUS_TONES[day.status])}
                  title={
                    day.status === 'future'
                      ? undefined
                      : `${day.day}: ${formatMinutes(day.minutes)}, ${STATUS_LABELS[day.status]}`
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>Monday at the top; each column is a week.</span>
        {(['met', 'partial', 'frozen'] as const).map((status) => (
          <span key={status} className="flex items-center gap-1">
            <span className={cn('size-2.5 rounded-[2px]', STATUS_TONES[status])} aria-hidden /> {STATUS_LABELS[status]}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

// ---- Confusion matrix -----------------------------------------------------------------------------------

export function ConfusionTable<T extends string>({
  labels,
  counts,
  name,
  caption,
}: {
  labels: readonly T[];
  counts: Record<T, Record<T, number>>;
  name: (value: T) => string;
  caption: string;
}) {
  const rowTotal = (expected: T) => labels.reduce((sum, answered) => sum + counts[expected][answered], 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-0.5 text-xs">
        <caption className="pb-2 text-left text-muted-foreground">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="px-2 py-1 text-left font-medium text-muted-foreground">
              It was ↓ · answered →
            </th>
            {labels.map((answered) => (
              <th key={answered} scope="col" className="px-2 py-1 font-medium text-muted-foreground">
                {name(answered)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((expected) => {
            const total = rowTotal(expected);
            return (
              <tr key={expected}>
                <th scope="row" className="px-2 py-1 text-left font-medium whitespace-nowrap">
                  {name(expected)}
                </th>
                {labels.map((answered) => {
                  const value = counts[expected][answered];
                  const share = total > 0 ? value / total : 0;
                  const right = expected === answered;
                  return (
                    <Fragment key={answered}>
                      <td
                        className={cn(
                          'numeric rounded-sm px-2 py-1.5 text-center',
                          value === 0
                            ? 'bg-muted/40 text-muted-foreground'
                            : right
                              ? share >= 0.7
                                ? 'bg-success/40'
                                : 'bg-success/20'
                              : share >= 0.3
                                ? 'bg-destructive/35'
                                : 'bg-destructive/15',
                        )}
                      >
                        {value}
                      </td>
                    </Fragment>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
