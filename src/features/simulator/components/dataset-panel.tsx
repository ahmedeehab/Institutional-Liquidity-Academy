'use client';

/** The profile's imported market data, with the importer: backtests trade these bars. */

import Link from 'next/link';
import { useState } from 'react';
import { Database, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import type { DatasetsState } from '../hooks/use-datasets';
import { DatasetImport } from './dataset-import';

const DATE = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function DatasetPanel({ datasets }: { datasets: DatasetsState }) {
  const [open, setOpen] = useState(false);
  const list = datasets.datasets;
  return (
    <section aria-labelledby="sim-data" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="sim-data" className="text-lg font-semibold">
          Your data
        </h2>
        {datasets.profileId && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Database aria-hidden />
            Import CSV
          </Button>
        )}
      </div>
      {!datasets.settled ? (
        <Skeleton className="h-20 w-full rounded-lg" />
      ) : !datasets.profileId ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Imported bars are stored with a profile.{' '}
          <Link href={href('onboarding')} className="underline underline-offset-2">
            Create one
          </Link>{' '}
          to backtest your own data.
        </p>
      ) : datasets.error ? (
        <p className="text-sm text-destructive">{datasets.error}</p>
      ) : list === null ? (
        <Skeleton className="h-20 w-full rounded-lg" />
      ) : list.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No data yet. Import a CSV of bars to trade it in a backtest, with the same fills, costs and rules as generated
          markets.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((dataset) => (
            <li key={dataset.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="truncate text-sm font-medium">{dataset.name}</p>
                <p className="text-xs text-muted-foreground">
                  {dataset.instrument} · {dataset.baseTimeframe} · {dataset.rowCount.toLocaleString('en-US')} bars ·{' '}
                  {DATE.format(dataset.range.from)} to {DATE.format(dataset.range.to)}
                </p>
              </div>
              <ConfirmDialog
                title="Delete this data?"
                description="Its bars are deleted from this device. Sessions on it can no longer be resumed or reviewed."
                confirmLabel="Delete"
                destructive
                requireTyping={null}
                onConfirm={() => datasets.remove(dataset.id)}
                trigger={
                  <Button size="icon" variant="ghost" aria-label={`Delete ${dataset.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {datasets.profileId && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Import market data</DialogTitle>
              <DialogDescription>Bars from a CSV file, stored on this device with your profile.</DialogDescription>
            </DialogHeader>
            <DatasetImport
              profileId={datasets.profileId}
              onImported={() => {
                setOpen(false);
                datasets.reload();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
