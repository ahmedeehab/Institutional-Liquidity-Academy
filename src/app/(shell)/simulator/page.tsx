import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { FILL_PRESETS, RULE_PRESETS } from '@/engines/execution/presets';
import type { FillPresetId } from '@/engines/execution/events';
import { SimulatorHome } from '@/features/simulator/components/simulator-home';
import { simulatorPageData } from '@/features/simulator/server';

export const metadata = pageMetadata('simulator');

export default function SimulatorPage() {
  const data = simulatorPageData();
  if (!data) notFound();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="simulator"
        title="Simulator"
        description="Trade generated markets bar by bar with a simulated account: real order types, brackets, spreads, slippage and commission, and prop-firm rules when you want them. Every trade is scored on its process against what the market really did."
      />
      <Suspense fallback={<PageSkeleton />}>
        <SimulatorHome data={data} />
      </Suspense>
      <section aria-labelledby="sim-how" className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 id="sim-how" className="text-lg font-semibold">
            How orders fill
          </h2>
          <p className="text-sm text-muted-foreground">
            The clock plays 1-minute bars (an imported file’s own bars) whatever the chart shows, so stops and targets
            fill in the order price reached them. Inside a bar the path runs open, low, high, close when it closed up
            and open, high, low, close when it closed down; a gap fills at the open. Chart prices are bids: buys pay the
            spread.
          </p>
          <ul className="flex flex-col gap-2">
            {(Object.keys(FILL_PRESETS) as FillPresetId[]).map((preset) => (
              <li key={preset} className="rounded-lg border bg-card p-3">
                <p className="text-sm font-medium">{FILL_PRESETS[preset].title}</p>
                <p className="text-sm text-muted-foreground">{FILL_PRESETS[preset].summary}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Prop-firm rules</h2>
          <p className="text-sm text-muted-foreground">
            Generic rule sets modelled on common evaluation programmes. Equity is checked against the daily-loss and
            drawdown floors at every bar’s worst price; touching one closes the position there and fails the challenge.
          </p>
          <ul className="flex flex-col gap-2">
            {Object.values(RULE_PRESETS).map((rules) => (
              <li key={rules.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">{rules.name}</p>
                <p className="text-muted-foreground">
                  {[
                    rules.profitTarget && `target ${rules.profitTarget.value}%`,
                    rules.dailyLoss &&
                      `daily loss ${rules.dailyLoss.limit.value}% (from the day’s ${rules.dailyLoss.basis})`,
                    rules.maxDrawdown &&
                      `${rules.maxDrawdown.type === 'trailing' ? 'trailing drawdown' : 'maximum drawdown'} ${rules.maxDrawdown.limit.value}%${rules.maxDrawdown.trailUntil === 'locks-at-start' ? ', locking at the starting balance' : ''}`,
                    rules.minTradingDays && `${rules.minTradingDays} trading days at least`,
                    rules.consistency &&
                      `best day at most ${Math.round(rules.consistency.maxBestDayShare * 100)}% of the profit`,
                    rules.maxRiskPerTrade !== null && `${rules.maxRiskPerTrade}% risk a trade at most`,
                    !rules.weekendHolding && 'no weekend holding',
                    rules.newsRestriction && 'no new trades around high-impact news',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
