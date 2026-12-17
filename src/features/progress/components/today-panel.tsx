'use client';

/**
 * Home's "Today" panel: today's active time against the goal and this week's so far (live), with the streak, what to
 * work on next and the latest achievements from the tracker's snapshot. Loaded after the home page itself.
 */

import Link from 'next/link';
import { ArrowRight, Flame, Snowflake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { navConcept } from '@/content-runtime/nav-catalog';
import { href } from '@/config/route-utils';
import { isoWeekOf } from '@/engines/progress/calendar';
import { useProgressSummary } from '../hooks/use-snapshot';
import { formatMinutes, WEAK_SPOT_TEXT } from '../labels';
import { GoalRing } from './goal-ring';
import { AchievementBadge } from './parts';

const MINUTE = 60_000;

export function TodayPanel() {
  const { status, zone, goalMinutes, today, snapshot, week } = useProgressSummary();
  if (status === 'no-profile') return null;
  if (snapshot === undefined || week === undefined)
    return <Skeleton className="h-48 w-full rounded-xl" aria-busy="true" />;

  const todayMinutes = (week.find((day) => day.day === today)?.activeMs ?? 0) / MINUTE;
  const weekMinutes = week.reduce((sum, day) => sum + day.activeMs, 0) / MINUTE;
  const goalDays = week.filter(
    (day) => day.activeMs >= (day.day === today ? goalMinutes : day.goalMinutes) * MINUTE,
  ).length;
  const counts = snapshot?.week.key === isoWeekOf(today) ? snapshot.week : null;
  const streak = snapshot?.streak.current ?? 0;
  const met = todayMinutes >= goalMinutes;
  const achievements = [...(snapshot?.unlocked.slice(0, 1) ?? []), ...(snapshot?.next ?? [])].slice(0, 2);
  const spots = snapshot?.weakSpots ?? [];

  return (
    <section aria-labelledby="today-panel-heading" className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="today-panel-heading" className="text-base font-semibold">
          Today
        </h2>
        <Button asChild variant="ghost" size="sm">
          <Link href={href('progress')}>
            Your progress <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex items-center gap-4">
          <GoalRing minutes={todayMinutes} goal={goalMinutes} size={72} />
          <div className="space-y-1 text-sm">
            <p className="font-medium">
              {met ? 'Daily goal met' : `${Math.max(0, Math.ceil(goalMinutes - todayMinutes))} min to go`}
            </p>
            <p className="text-xs text-muted-foreground">Goal {goalMinutes} minutes a day</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={
              streak > 0
                ? 'flex size-12 shrink-0 items-center justify-center rounded-full bg-chart-5/15 text-chart-5'
                : 'flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground'
            }
            aria-hidden
          >
            <Flame className="size-6" />
          </span>
          <div className="space-y-1 text-sm">
            <p className="numeric font-medium" data-testid="today-streak">
              {streak}-day streak
            </p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Snowflake className="size-3.5 text-info" aria-hidden />
              {(snapshot?.streak.freezeAvailable ?? true) ? 'Freeze ready this week' : 'Freeze used this week'}
            </p>
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-medium">This week: {formatMinutes(weekMinutes)}</p>
          <p className="text-xs text-muted-foreground">
            Goal met on {goalDays} {goalDays === 1 ? 'day' : 'days'}
            {counts
              ? ` · ${counts.questions} ${counts.questions === 1 ? 'question' : 'questions'} · ${counts.labRounds} lab ${
                  counts.labRounds === 1 ? 'round' : 'rounds'
                } · ${counts.simTrades} simulator ${counts.simTrades === 1 ? 'trade' : 'trades'}`
              : null}
          </p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">Work on next</h3>
          {spots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              <Link href={href('concepts')} className="text-primary underline-offset-2 hover:underline">
                Open a concept
              </Link>{' '}
              and try its self-check, or{' '}
              <Link href={href('lab')} className="text-primary underline-offset-2 hover:underline">
                play a lab round
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {spots.map((spot) => (
                <li key={spot.conceptId} className="text-sm">
                  <Link
                    href={href('conceptTab', { concept: spot.conceptId, tab: 'practice' })}
                    className="font-medium hover:underline"
                  >
                    {navConcept(spot.conceptId)?.title ?? spot.conceptId}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{WEAK_SPOT_TEXT[spot.reason]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">Achievements</h3>
          {achievements.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Your first achievements unlock as you open and practise concepts.
            </p>
          ) : (
            achievements.map((status) => (
              <AchievementBadge key={status.definition.id} status={status} zone={zone} compact={status.unlocked} />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
