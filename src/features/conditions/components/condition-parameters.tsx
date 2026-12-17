/** The generator settings a market condition applies, in plain words (what the examples are built from). */

import type { ConditionOverlay } from '@/engines/scenario';

const REGIME_LABELS: Record<string, string> = {
  range: 'Range',
  'trend-up': 'Uptrend',
  'trend-down': 'Downtrend',
  'volatile-range': 'Volatile range',
  expansion: 'Expansion',
  compression: 'Compression',
  crisis: 'Crisis',
};

export function ConditionParameters({ overlay }: { overlay: ConditionOverlay }) {
  const regimes = Object.entries(overlay.regimeWeights)
    .filter(([, weight]) => (weight ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([regime, weight]) => `${REGIME_LABELS[regime] ?? regime} ${Math.round((weight ?? 0) * 100)}%`);
  const rows: [string, string][] = [
    ['Regime mix', regimes.join(', ') || 'Neutral'],
    ['Volatility', `${overlay.volatility.multiplier}× typical, clustering ${overlay.volatility.clustering}`],
    [
      'Trend efficiency',
      overlay.trendEfficiency ? `${overlay.trendEfficiency[0]}–${overlay.trendEfficiency[1]}` : 'Not constrained',
    ],
    [
      'Scheduled news',
      overlay.news.length ? overlay.news.map((news) => `${news.title} (${news.impact})`).join(', ') : 'None',
    ],
    ['Session emphasis', overlay.sessionEmphasis.length ? overlay.sessionEmphasis.join(', ') : 'None'],
    [
      'Correlated market',
      overlay.correlation
        ? `ρ ${overlay.correlation.correlation}${overlay.correlation.injectDivergence ? ', divergence injected' : ''}`
        : 'Not shown',
    ],
    ['Gaps per day', String(overlay.gapsPerDay)],
    ['Spread', `${overlay.spreadMultiplier}× normal`],
  ];
  return (
    <dl className="numeric grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
