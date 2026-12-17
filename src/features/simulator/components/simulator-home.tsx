'use client';

/**
 * The simulator's home (/simulator/): the modes, each starting a session from its settings; the profile's sessions to
 * resume or review; and the imported data backtests trade. Decision drills are the Learning Lab's rounds.
 */

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Compass, Crosshair, Database, Flame, Microscope, Rewind, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { href } from '@/config/route-utils';
import { SIMULATOR_MODE_INFO } from '@/engines/execution/presets';
import type { SimulatorMode } from '@/engines/execution/types';
import { useDatasets } from '../hooks/use-datasets';
import { useSessionPlaybooks, useSessions } from '../hooks/use-sessions';
import type { SetupMode } from '../lib/setup';
import type { SimulatorPageData } from '../types';
import { DatasetPanel } from './dataset-panel';
import { SessionList } from './session-list';
import { SessionSetup } from './session-setup';

const MODE_ICONS: Record<SimulatorMode, typeof Rewind> = {
  'free-replay': Rewind,
  'guided-scenario': Compass,
  challenge: Trophy,
  gauntlet: Flame,
  backtest: Database,
  'decision-drill': Microscope,
};

const MODES: SetupMode[] = ['free-replay', 'guided-scenario', 'challenge', 'gauntlet', 'backtest'];

export function SimulatorHome({ data }: { data: SimulatorPageData }) {
  const [mode, setMode] = useState<SetupMode | null>(null);
  const sessions = useSessions();
  const datasets = useDatasets();
  const playbooks = useSessionPlaybooks();

  return (
    <>
      <section aria-labelledby="sim-modes" className="flex flex-col gap-3">
        <h2 id="sim-modes" className="text-lg font-semibold">
          Start a session
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MODES.map((item) => {
            const Icon = MODE_ICONS[item];
            return (
              <li key={item} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <h3 className="font-semibold">{SIMULATOR_MODE_INFO[item].title}</h3>
                </div>
                <p className="flex-1 text-sm text-muted-foreground">{SIMULATOR_MODE_INFO[item].summary}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="self-start"
                  onClick={() => setMode(item)}
                  aria-label={`Set up a ${SIMULATOR_MODE_INFO[item].title.toLowerCase()} session`}
                >
                  Set up
                  <ArrowRight aria-hidden />
                </Button>
              </li>
            );
          })}
          <li className="flex flex-col gap-3 rounded-xl border border-dashed bg-card p-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Crosshair aria-hidden className="size-4" />
              </span>
              <h3 className="font-semibold">{SIMULATOR_MODE_INFO['decision-drill'].title}</h3>
            </div>
            <p className="flex-1 text-sm text-muted-foreground">{SIMULATOR_MODE_INFO['decision-drill'].summary}</p>
            <Button asChild variant="ghost" className="self-start">
              <Link href={href('lab')}>
                Open the Learning lab
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </li>
        </ul>
      </section>

      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <SessionList sessions={sessions} />
        <DatasetPanel datasets={datasets} />
      </div>

      <Dialog open={mode !== null} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {mode && (
            <>
              <DialogHeader>
                <DialogTitle>{SIMULATOR_MODE_INFO[mode].title}</DialogTitle>
                <DialogDescription>{SIMULATOR_MODE_INFO[mode].summary}</DialogDescription>
              </DialogHeader>
              <SessionSetup
                mode={mode}
                data={data}
                storage={sessions.storage}
                datasets={datasets.datasets}
                playbooks={playbooks}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
