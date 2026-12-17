'use client';

/**
 * Replay (/replay/): a market played bar by bar with the future hidden, as a simulator session: a generated market
 * from the open of the day its setup forms, the same with the story told as it unfolds, or your own imported data.
 * Trading is there when you want it; the clock, the forming bar and every timeframe are the simulator's.
 */

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDatasets } from '../hooks/use-datasets';
import { useSessionPlaybooks, useSessions } from '../hooks/use-sessions';
import type { SetupMode } from '../lib/setup';
import type { SimulatorPageData } from '../types';
import { SessionList } from './session-list';
import { SessionSetup } from './session-setup';

const REPLAYS: { mode: SetupMode; label: string; summary: string }[] = [
  {
    mode: 'free-replay',
    label: 'Generated market',
    summary: 'A fresh market from the concepts you choose, played from the open of the day its setup forms.',
  },
  {
    mode: 'guided-scenario',
    label: 'Guided',
    summary: 'The same, with the clock stopping at each turn of the story to say what just happened.',
  },
  {
    mode: 'backtest',
    label: 'Your data',
    summary: 'A stretch of your own imported bars, from the first trading day you choose.',
  },
];

export function ReplayHome({ data }: { data: SimulatorPageData }) {
  const [mode, setMode] = useState<SetupMode>('free-replay');
  const sessions = useSessions(5);
  const datasets = useDatasets();
  const playbooks = useSessionPlaybooks();
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-8 overflow-y-auto p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Replay a market</h2>
        <p className="text-sm text-muted-foreground">
          Bar by bar with the future hidden: play, pause, step a bar or skip to the next session, on any timeframe, with
          the last bar still forming. Place trades whenever you like.
        </p>
      </div>
      <Tabs value={mode} onValueChange={(value) => setMode(value as SetupMode)} className="gap-4">
        <TabsList className="grid w-full grid-cols-3">
          {REPLAYS.map((item) => (
            <TabsTrigger key={item.mode} value={item.mode}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {REPLAYS.map((item) => (
          <TabsContent key={item.mode} value={item.mode} className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{item.summary}</p>
            <SessionSetup
              mode={item.mode}
              data={data}
              storage={sessions.storage}
              datasets={datasets.datasets}
              playbooks={playbooks}
              submitLabel="Start the replay"
            />
          </TabsContent>
        ))}
      </Tabs>
      <SessionList sessions={sessions} limit={5} />
    </div>
  );
}
