/** A version's figures by source, as the playbook page and the print view show them. */

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/feedback';
import type { ScanSummary, StatSource, VersionStats } from '@/engines/playbook/types';
import { formatPercent, formatR } from '@/lib/format';

export const SOURCE_LABELS: Record<StatSource, string> = {
  live: 'Live',
  backtest: 'Backtest',
  sim: 'Simulator',
  scan: 'Scan (generated markets)',
};

export const rateText = (rate: { rate: number } | null) => (rate ? `${Math.round(rate.rate * 100)}%` : '—');

const NO_FIGURES =
  'No figures yet: link journal entries to this version (the entry’s Plan section, or capture simulator trades made with it), or scan it below.';

export function StatsBySource({
  rows,
  scan,
  empty = NO_FIGURES,
}: {
  rows: readonly VersionStats[];
  scan: ScanSummary | null;
  empty?: string;
}) {
  if (rows.length === 0 && !scan) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Source</TableHead>
          <TableHead scope="col" className="text-right">
            Trades
          </TableHead>
          <TableHead scope="col" className="text-right">
            Win rate
          </TableHead>
          <TableHead scope="col" className="text-right">
            Expectancy
          </TableHead>
          <TableHead scope="col" className="text-right">
            Checklist
          </TableHead>
          <TableHead scope="col" className="text-right">
            Rules met
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.source}>
            <TableHead scope="row" className="font-normal">
              {SOURCE_LABELS[row.source]}
            </TableHead>
            <TableCell className="numeric text-right">{row.n}</TableCell>
            <TableCell className="numeric text-right">
              {rateText(row.winRate)}
              {row.winRate && (
                <span className="block text-xs text-muted-foreground">
                  {Math.round(row.winRate.interval.lower * 100)}–{Math.round(row.winRate.interval.upper * 100)}%
                </span>
              )}
            </TableCell>
            <TableCell className="numeric text-right">{formatR(row.expectancyR)}</TableCell>
            <TableCell className="numeric text-right">
              {row.checklist === null ? '—' : formatPercent(row.checklist, 0)}
            </TableCell>
            <TableCell className="numeric text-right">
              {row.rules === null ? '—' : formatPercent(row.rules, 0)}
            </TableCell>
          </TableRow>
        ))}
        {scan && (
          <TableRow>
            <TableHead scope="row" className="font-normal">
              {SOURCE_LABELS.scan}
              <span className="block text-xs text-muted-foreground">
                {scan.markets} markets · baseline {formatR(scan.baseline.expectancyR)}
              </span>
            </TableHead>
            <TableCell className="numeric text-right">{scan.stats.n}</TableCell>
            <TableCell className="numeric text-right">{rateText(scan.stats.winRate)}</TableCell>
            <TableCell className="numeric text-right">{formatR(scan.stats.expectancyR)}</TableCell>
            <TableCell className="numeric text-right">—</TableCell>
            <TableCell className="numeric text-right">—</TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
