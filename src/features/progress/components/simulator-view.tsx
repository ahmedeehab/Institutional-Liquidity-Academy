'use client';

/**
 * Simulator statistics: sessions by mode, the trades' results in R, and above all the process they were taken with —
 * process against outcome, the longest disciplined run and the weekly process average.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { href } from '@/config/route-utils';
import { simulatorStats } from '@/engines/progress/simulator';
import { formatProbability, formatR } from '@/lib/format';
import type { ProgressModel } from '../types';
import { SIM_MODE_LABELS } from '../labels';
import { BarList } from './charts';
import { EmptyNote, Figure, Section } from './parts';

export function SimulatorView({ model }: { model: ProgressModel }) {
  const stats = useMemo(
    () => simulatorStats(model.loaded.sources.simSessions, model.loaded.sources.statements, model.zone),
    [model],
  );
  if (stats.sessions === 0)
    return (
      <EmptyNote>
        No simulator sessions yet.{' '}
        <Link href={href('simulator')} className="text-primary underline-offset-2 hover:underline">
          Start one
        </Link>{' '}
        to see your trades and the process behind them here.
      </EmptyNote>
    );
  const { quadrants } = stats;
  const scored = quadrants.earned + quadrants.normalLoss + quadrants.lucky + quadrants.poor;
  const quadrant = (label: string, value: number, note: string, tone: string) => (
    <div className={`flex flex-col gap-1 rounded-lg p-3 ${tone}`}>
      <span className="text-xs font-medium">{label}</span>
      <span className="numeric text-xl font-semibold">{value}</span>
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Trades"
          value={String(stats.trades)}
          caption={`${stats.sessions} ${stats.sessions === 1 ? 'session' : 'sessions'}, ${stats.endedSessions} ended`}
        />
        <Figure
          label="Win rate"
          value={stats.winRate ? formatProbability(stats.winRate.rate) : '–'}
          caption={stats.winRate ? `${stats.wins} of ${stats.trades}` : null}
        />
        <Figure
          label="Expectancy"
          value={stats.expectancyR === null ? '–' : formatR(stats.expectancyR)}
          caption={`Net ${formatR(stats.netR)}`}
        />
        <Figure
          label="Average process"
          value={stats.averageProcess === null ? '–' : String(stats.averageProcess)}
          caption={`${stats.goodProcess} trades at 70 or more · best run ${stats.bestDisciplineRun}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="quadrants-heading"
          title="Process against outcome"
          description="A good process (70 or more) is what to repeat, whatever the trade made."
        >
          {scored === 0 ? (
            <EmptyNote>No trade has a process score yet.</EmptyNote>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {quadrant('Good process, won', quadrants.earned, 'Earned', 'bg-success/15')}
              {quadrant('Good process, lost', quadrants.normalLoss, 'A normal loss', 'bg-info/10')}
              {quadrant('Poor process, won', quadrants.lucky, 'Lucky: do not repeat', 'bg-warning/15')}
              {quadrant('Poor process, lost', quadrants.poor, 'The one to fix', 'bg-destructive/10')}
            </div>
          )}
        </Section>
        <Section
          id="process-heading"
          title="Process by week"
          description="Mean process score, the last twelve weeks with trades."
        >
          {stats.processByWeek.length === 0 ? (
            <EmptyNote>No scored trades yet.</EmptyNote>
          ) : (
            <BarList
              label="Mean process score by week"
              rows={stats.processByWeek.map((week) => ({
                key: week.week,
                label: week.week,
                share: week.average / 100,
                value: String(week.average),
                caption: `${week.trades} ${week.trades === 1 ? 'trade' : 'trades'}`,
                tone: week.average >= 70 ? 'bg-success' : 'bg-warning',
              }))}
            />
          )}
        </Section>
      </div>

      <Section id="modes-heading" title="By mode">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b text-left">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Mode
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Sessions
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Trades
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  Net R
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(stats.byMode)
                .sort(([, a], [, b]) => b.trades - a.trades || b.sessions - a.sessions)
                .map(([mode, cell]) => (
                  <tr key={mode} className="border-b last:border-0">
                    <td className="py-2 pr-3">{SIM_MODE_LABELS[mode] ?? mode}</td>
                    <td className="numeric px-3 py-2 text-right">{cell.sessions}</td>
                    <td className="numeric px-3 py-2 text-right">{cell.trades}</td>
                    <td className="numeric py-2 pl-3 text-right">{formatR(cell.netR)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">
          Prop challenges passed {stats.challengesPassed}, failed {stats.challengesFailed} · gauntlets finished{' '}
          {stats.gauntletsFinished} · sessions traded by a playbook {stats.playbookSessions}
        </p>
      </Section>
    </div>
  );
}
