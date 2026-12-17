'use client';

/**
 * Weekly and monthly progress: a week or a month set beside the one before it, active time by day and by area, and
 * the daily goal itself (Blueprint §16.3: a goal in minutes, one streak freeze a week).
 */

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ACTIVITY_AREAS, type PeriodKind, type PeriodRange } from '@/engines/progress/types';
import { daysBetween } from '@/engines/progress/dates';
import { change, periodFromKey, periodRange, periodSummary, shiftPeriod } from '@/engines/progress/periods';
import { formatR } from '@/lib/format';
import { useQuerySync } from '@/lib/hooks/use-query-sync';
import { formatInZone } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';
import type { ProgressModel } from '../types';
import { AREA_LABELS, AREA_TONES, formatMinutes } from '../labels';
import { BarList, DayBars } from './charts';
import { Change, Figure, Section } from './parts';

export const GOAL_CHOICES = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const noonOf = (day: string) => Date.parse(`${day}T12:00:00Z`);

function periodTitle(range: PeriodRange): string {
  if (range.kind === 'month') return formatInZone(noonOf(range.start), 'UTC', 'MMMM yyyy');
  return `Week ${Number(range.key.slice(6))}: ${formatInZone(noonOf(range.start), 'UTC', 'd MMM')} – ${formatInZone(noonOf(range.end), 'UTC', 'd MMM yyyy')}`;
}

export function ActivityView({ model }: { model: ProgressModel }) {
  const [kind, setKind] = useState<PeriodKind>('week');
  const [key, setKey] = useState<string | null>(null);
  const current = useMemo(() => periodRange(kind, model.today), [kind, model.today]);
  const range = useMemo(() => (key ? periodFromKey(kind, key) : null) ?? current, [kind, key, current]);
  const isCurrent = range.key === current.key;

  useQuerySync({ period: kind === 'week' ? '' : kind, key: isCurrent ? '' : range.key }, (params) => {
    const period = params.get('period') === 'month' ? 'month' : 'week';
    setKind(period);
    const wanted = params.get('key');
    if (wanted && periodFromKey(period, wanted)) setKey(wanted);
  });

  const summary = useMemo(() => periodSummary(range, model.totals), [range, model.totals]);
  const previous = useMemo(() => periodSummary(shiftPeriod(range, -1), model.totals), [range, model.totals]);
  const elapsed = Math.min(summary.days.length, Math.max(0, daysBetween(range.start, model.today) + 1));
  const areaTotal = Object.values(summary.byArea).reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const label = kind === 'week' ? 'on the week before' : 'on the month before';
  const go = (by: number) => {
    const next = shiftPeriod(range, by);
    setKey(next.key === current.key ? null : next.key);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          value={kind}
          onValueChange={(value) => {
            if (!value) return;
            setKind(value as PeriodKind);
            setKey(null);
          }}
          aria-label="Period"
        >
          <ToggleGroupItem value="week" variant="outline" size="sm" className="px-3">
            Week
          </ToggleGroupItem>
          <ToggleGroupItem value="month" variant="outline" size="sm" className="px-3">
            Month
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => go(-1)} aria-label={`Previous ${kind}`}>
            <ChevronLeft aria-hidden />
          </Button>
          <h2 className="min-w-48 text-center text-sm font-semibold" aria-live="polite">
            {periodTitle(range)}
          </h2>
          <Button variant="ghost" size="icon" onClick={() => go(1)} disabled={isCurrent} aria-label={`Next ${kind}`}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
        {!isCurrent && (
          <Button variant="link" size="sm" onClick={() => setKey(null)}>
            This {kind}
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Active time"
          value={formatMinutes(summary.minutes)}
          caption={`${summary.activeDays} active ${summary.activeDays === 1 ? 'day' : 'days'}`}
          change={<Change value={change(summary.minutes, previous.minutes)} unit=" min" label={label} />}
        />
        <Figure
          label="Daily goal met"
          value={`${summary.goalDays} / ${isCurrent ? elapsed : summary.days.length}`}
          caption={isCurrent ? 'Days so far' : 'Days'}
          change={<Change value={change(summary.goalDays, previous.goalDays)} label={label} />}
        />
        <Figure
          label="Questions"
          value={String(summary.questions)}
          caption={summary.questionAccuracy === null ? 'None answered' : `${summary.questionAccuracy}% right`}
          change={
            <Change value={change(summary.questionAccuracy, previous.questionAccuracy)} unit=" pts" label={label} />
          }
        />
        <Figure
          label="Lab rounds"
          value={String(summary.labRounds)}
          caption={
            summary.labAverage === null
              ? 'None played'
              : `Average ${summary.labAverage} · ${summary.labPassRate}% passed`
          }
          change={<Change value={change(summary.labAverage, previous.labAverage)} label={label} />}
        />
        <Figure
          label="Simulator trades"
          value={String(summary.simTrades)}
          caption={`${formatR(summary.simR)}${summary.simAverageProcess === null ? '' : ` · process ${summary.simAverageProcess}`}`}
          change={
            <Change value={change(summary.simAverageProcess, previous.simAverageProcess)} label={`process ${label}`} />
          }
        />
        <Figure
          label="Journal entries"
          value={String(summary.journalEntries)}
          caption={`${formatR(summary.journalR)} closed · ${summary.reviews} reviewed`}
          change={<Change value={change(summary.journalEntries, previous.journalEntries)} label={label} />}
        />
        <Figure
          label="Concepts"
          value={String(summary.conceptsPractised)}
          caption={`practised · ${summary.conceptsViewed} opened`}
          change={<Change value={change(summary.conceptsPractised, previous.conceptsPractised)} label={label} />}
        />
        <Figure
          label="Milestones"
          value={String(summary.levelsReached)}
          caption={`${summary.levelsReached === 1 ? 'level' : 'levels'} reached · ${summary.achievements} ${summary.achievements === 1 ? 'achievement' : 'achievements'}`}
        />
      </div>

      <Section id="days-heading" title="Day by day" description="Active minutes, by area of the app.">
        <DayBars
          label={periodTitle(range)}
          goal={model.goalMinutes}
          days={summary.days.map((day, index) => ({
            day: day.day,
            label: kind === 'week' ? WEEKDAYS[index]! : String(Number(day.day.slice(8))),
            byArea: day.byArea,
            goalMet: day.goalMet,
          }))}
        />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="areas-heading" title="Where the time went">
          {areaTotal === 0 ? (
            <p className="text-sm text-muted-foreground">No active time recorded in this {kind}.</p>
          ) : (
            <BarList
              label="Active time by area"
              rows={ACTIVITY_AREAS.filter((area) => (summary.byArea[area] ?? 0) > 0).map((area) => ({
                key: area,
                label: AREA_LABELS[area],
                share: (summary.byArea[area] ?? 0) / areaTotal,
                value: formatMinutes(summary.byArea[area] ?? 0),
                caption: `${Math.round(((summary.byArea[area] ?? 0) / areaTotal) * 100)}%`,
                tone: AREA_TONES[area],
              }))}
            />
          )}
        </Section>
        <GoalSettings goal={model.goalMinutes} freezeAvailable={model.streak.freezeAvailable} />
      </div>
    </div>
  );
}

function GoalSettings({ goal, freezeAvailable }: { goal: number; freezeAvailable: boolean }) {
  const updatePreferences = useProfileStore((state) => state.updatePreferences);
  const choices = GOAL_CHOICES.includes(goal as (typeof GOAL_CHOICES)[number])
    ? GOAL_CHOICES
    : [...GOAL_CHOICES, goal].sort((a, b) => a - b);
  return (
    <Section id="goal-heading" title="Daily goal" description="Minutes of active study a day keep the streak going.">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={String(goal)}
          onValueChange={(value) => {
            updatePreferences({ dailyGoalMinutes: Number(value) }).then(
              () => toast.success(`Daily goal set to ${value} minutes`),
              () => toast.error('The goal could not be saved.'),
            );
          }}
        >
          <SelectTrigger className="w-36" aria-label="Daily goal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {choices.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {minutes} minutes
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
        <li>Time counts while the app is open, visible and in use, and pauses two minutes after your last input.</li>
        <li>
          One missed day a week is covered by a streak freeze, used automatically.{' '}
          {freezeAvailable ? 'This week’s is still there.' : 'This week’s is used.'}
        </li>
        <li>A new goal applies from today: days already counted keep the goal they had.</li>
      </ul>
    </Section>
  );
}
