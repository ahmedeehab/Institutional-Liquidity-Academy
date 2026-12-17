'use client';

/**
 * The performance dashboard (Blueprint §16.3 ProgressDashboard → MasteryRadar · StreakCalendar · WeakSpots ·
 * Achievements): the streak and today's goal, this week against the last, mastery across libraries and domains, the
 * concepts to work on next, achievements, and the last six months of study.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { Flame, Snowflake } from 'lucide-react';
import { ARCHETYPE_LABELS, CONDITION_LABELS, DOMAIN_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { weakSpots } from '@/engines/mastery/analysis';
import { nextAchievements } from '@/engines/progress/achievements';
import { streakCalendar } from '@/engines/progress/activity';
import { addDays, weekStartOf } from '@/engines/progress/dates';
import { libraryProgress, overallLevels } from '@/engines/progress/learning';
import { change, periodRange, periodSummary, shiftPeriod } from '@/engines/progress/periods';
import type { ExampleArchetype, MarketCondition } from '@/engines/core';
import type { ProgressModel } from '../types';
import { formatMinutes, WEAK_SPOT_TEXT } from '../labels';
import { BarList, GoalRing, LevelBar, RadarChart, StreakHeatmap } from './charts';
import { AchievementBadge, Change, EmptyNote, Figure, LevelBadge, Section } from './parts';

const HEATMAP_WEEKS = 26;

export function ProgressOverview({ model }: { model: ProgressModel }) {
  const { streak, today, totals } = model;
  const week = useMemo(() => {
    const current = periodSummary(periodRange('week', today), totals);
    return { current, previous: periodSummary(shiftPeriod(current.range, -1), totals) };
  }, [today, totals]);
  const levels = useMemo(() => overallLevels(model.concepts, model.mastery), [model.concepts, model.mastery]);
  const libraries = useMemo(() => libraryProgress(model.concepts, model.mastery), [model.concepts, model.mastery]);
  const spots = useMemo(() => weakSpots(model.mastery.values(), model.now, 6), [model.mastery, model.now]);
  const heatmap = useMemo(() => {
    const from = addDays(weekStartOf(today), -7 * (HEATMAP_WEEKS - 1));
    return streakCalendar(
      { days: model.loaded.sources.activity, legacy: model.legacy, goalMinutes: model.goalMinutes, today },
      from,
      addDays(weekStartOf(today), 6),
    );
  }, [model, today]);
  const recent = useMemo(
    () =>
      model.achievements
        .filter((status) => status.unlocked)
        .sort((a, b) => (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0))
        .slice(0, 3),
    [model.achievements],
  );
  const upNext = useMemo(() => nextAchievements(model.achievements, 3), [model.achievements]);
  const unlocked = model.achievements.filter((status) => status.unlocked).length;
  const toGo = Math.max(0, Math.ceil(streak.goalMinutes - streak.todayMinutes));
  const { current, previous } = week;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-3">
        <section aria-labelledby="streak-heading" className="flex items-center gap-4 rounded-xl border bg-card p-4">
          <span
            className={
              streak.current > 0
                ? 'flex size-14 shrink-0 items-center justify-center rounded-full bg-chart-5/15 text-chart-5'
                : 'flex size-14 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground'
            }
            aria-hidden
          >
            <Flame className="size-7" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 id="streak-heading" className="text-xs font-medium text-muted-foreground">
              Streak
            </h2>
            <p className="numeric text-2xl font-semibold" data-testid="streak-days">
              {streak.current} {streak.current === 1 ? 'day' : 'days'}
            </p>
            <p className="text-xs text-muted-foreground">
              Longest {streak.longest} · {streak.goalDays} goal {streak.goalDays === 1 ? 'day' : 'days'} in all
            </p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Snowflake className="size-3.5 text-info" aria-hidden />
              {streak.freezeAvailable ? 'This week’s freeze is ready' : 'This week’s freeze is used'}
            </p>
          </div>
        </section>
        <section aria-labelledby="today-heading" className="flex items-center gap-4 rounded-xl border bg-card p-4">
          <GoalRing minutes={streak.todayMinutes} goal={streak.goalMinutes} />
          <div className="min-w-0 space-y-1">
            <h2 id="today-heading" className="text-xs font-medium text-muted-foreground">
              Today
            </h2>
            <p className="text-sm font-medium">
              {streak.todayMet ? 'Daily goal met' : `${toGo} min to your ${streak.goalMinutes}-minute goal`}
            </p>
            <p className="text-xs text-muted-foreground">
              Active time counts while the app is open and in use; it pauses after two idle minutes.
            </p>
            <Link
              href={href('progress', undefined, { view: 'activity' })}
              className="text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              Change the goal
            </Link>
          </div>
        </section>
        <section
          aria-labelledby="week-heading"
          className="flex flex-col justify-center gap-1 rounded-xl border bg-card p-4"
        >
          <h2 id="week-heading" className="text-xs font-medium text-muted-foreground">
            This week
          </h2>
          <p className="numeric text-2xl font-semibold">{formatMinutes(current.minutes)}</p>
          <Change value={change(current.minutes, previous.minutes)} unit=" min" label="on last week" />
          <p className="text-xs text-muted-foreground">
            Goal met on {current.goalDays} of 7 days · {current.activeDays} active
          </p>
        </section>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Questions this week"
          value={String(current.questions)}
          caption={current.questionAccuracy === null ? 'No answers yet' : `${current.questionAccuracy}% right`}
          change={<Change value={change(current.questions, previous.questions)} label="on last week" />}
        />
        <Figure
          label="Lab rounds this week"
          value={String(current.labRounds)}
          caption={current.labAverage === null ? 'No rounds yet' : `Average ${current.labAverage}`}
          change={<Change value={change(current.labAverage, previous.labAverage)} label="average on last week" />}
        />
        <Figure
          label="Simulator trades this week"
          value={String(current.simTrades)}
          caption={
            current.simAverageProcess === null ? 'No scored trades' : `Process ${current.simAverageProcess} on average`
          }
          change={
            <Change
              value={change(current.simAverageProcess, previous.simAverageProcess)}
              label="process on last week"
            />
          }
        />
        <Figure
          label="Concepts practised this week"
          value={String(current.conceptsPractised)}
          caption={`${current.levelsReached} ${current.levelsReached === 1 ? 'level' : 'levels'} reached`}
          change={<Change value={change(current.conceptsPractised, previous.conceptsPractised)} label="on last week" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="levels-heading"
          title="Topic mastery"
          description={`${model.concepts.length} concepts across six libraries.`}
          action={{ label: 'All concepts', href: href('progress', undefined, { view: 'mastery' }) }}
        >
          <LevelBar counts={levels} total={model.concepts.length} />
          <BarList
            label="Concepts practised, by library"
            rows={libraries.map((library) => ({
              key: library.library,
              label: LIBRARY_LABELS[library.library],
              share: library.practised / 100,
              value: `${library.practised}%`,
              caption: `practised · ${library.proficient}% proficient`,
            }))}
          />
        </Section>
        <Section
          id="domains-heading"
          title="Domains"
          description="Mastery in each of the 13 domains; concepts others build on weigh more."
        >
          <RadarChart
            label={`Domain mastery: ${model.domains
              .map((domain) => `${DOMAIN_LABELS[domain.domainId]} ${Math.round(domain.score * 100)}%`)
              .join(', ')}`}
            axes={model.domains.map((domain) => ({
              key: domain.domainId,
              label: DOMAIN_LABELS[domain.domainId],
              value: domain.score,
            }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="weak-heading"
          title="Work on next"
          description="Concepts where accuracy, breadth or practice is missing."
        >
          {spots.length === 0 ? (
            <EmptyNote>Nothing to flag yet: open a concept and try its self-check.</EmptyNote>
          ) : (
            <ul className="flex flex-col divide-y">
              {spots.map((spot) => {
                const concept = model.conceptById.get(spot.conceptId);
                const missing = spot.missing
                  .map((key) =>
                    spot.reason === 'missing-archetypes'
                      ? (ARCHETYPE_LABELS[key as ExampleArchetype] ?? key).toLowerCase()
                      : (CONDITION_LABELS[key as MarketCondition] ?? key).toLowerCase(),
                  )
                  .join(', ');
                return (
                  <li key={spot.conceptId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        href={href('conceptTab', { concept: spot.conceptId, tab: 'practice' })}
                        className="text-sm font-medium hover:underline"
                      >
                        {concept?.title ?? spot.conceptId}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {WEAK_SPOT_TEXT[spot.reason]}
                        {missing && ` ${missing}.`}
                      </p>
                    </div>
                    <LevelBadge level={spot.level} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          id="achievements-heading"
          title="Achievements"
          description={`${unlocked} of ${model.achievements.length} unlocked.`}
          action={{ label: 'All achievements', href: href('progress', undefined, { view: 'achievements' }) }}
        >
          <div className="grid gap-2">
            {recent.map((status) => (
              <AchievementBadge key={status.definition.id} status={status} zone={model.zone} compact />
            ))}
            {upNext.map((status) => (
              <AchievementBadge key={status.definition.id} status={status} zone={model.zone} />
            ))}
            {recent.length + upNext.length === 0 && (
              <EmptyNote>Open a concept or answer a question to start unlocking achievements.</EmptyNote>
            )}
          </div>
        </Section>
      </div>

      <Section
        id="heatmap-heading"
        title="The last six months"
        description="Each day against your daily goal."
        action={{ label: 'Weekly and monthly', href: href('progress', undefined, { view: 'activity' }) }}
      >
        <StreakHeatmap days={heatmap} label="Study days over the last six months" />
      </Section>
    </div>
  );
}
