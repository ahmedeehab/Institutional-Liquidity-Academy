'use client';

/**
 * Reviews a saved run (/lab/run/?id=): its score and rounds, and any round regenerated from its market cell and
 * shown as it was answered, beside the market's answer.
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Info, RotateCcw } from 'lucide-react';
import { ErrorPanel } from '@/components/common/error-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/feedback';
import { Skeleton } from '@/components/ui/misc';
import { CONDITION_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { LabRunRecord } from '@/db/records';
import { LIBRARY_IDS } from '@/engines/core';
import { scoreResponse } from '@/engines/lab/score';
import type { LabResult } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import { useProfileStore } from '@/stores/profile-store';
import { requestScenario } from '@/components/charts/scenario-request';
import { useLabCatalog } from '../hooks/use-lab-catalog';
import { playCell, type LabCatalog, type PreparedRound } from '../lib/rounds';
import { settingsToQuery } from '../lib/settings';
import { loadRun } from '../lib/storage';
import type { LabPageData } from '../types';
import { LabRound } from './lab-round';
import { RoundList, scoreTone } from './run-rounds';
import { verdict } from './run-summary';
import { LabIcon } from './lab-icon';

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function RunReviewRoute({ data }: { data: LabPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  return <RunReview key={id ?? ''} id={id} data={data} />;
}

function RunReview({ id, data }: { id: string | null; data: LabPageData }) {
  const profileStatus = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const [run, setRun] = useState<LabRunRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!id || profileStatus !== 'ready') return;
    let cancelled = false;
    loadRun(id).then(
      (record) => {
        if (cancelled) return;
        if (record?.profileId === profileId) setRun(record);
        else setError('This run is not saved in this profile on this device.');
      },
      () => {
        if (!cancelled) setError('The run could not be read from this device’s storage.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, profileStatus, profileId]);

  const libraries = run ? (run.settings.scope.kind === 'library' ? [run.settings.scope.library] : LIBRARY_IDS) : null;
  const catalogState = useLabCatalog(data.chunks, libraries);
  const catalog = catalogState.status === 'ready' ? catalogState.catalog : null;
  const round = run?.rounds[selected] ?? null;
  const played = usePlayedRound(run, selected, catalog);

  if (!id) return <ReviewError title="No run to review" message="This link does not name a run." />;
  if (profileStatus === 'no-profile' || profileStatus === 'error')
    return (
      <ReviewError
        title="Runs live in your profile"
        message="Create or open your profile on this device to review its runs."
      />
    );
  if (error) return <ReviewError title="Run not found" message={error} />;
  if (catalogState.status === 'error')
    return <ReviewError title="The lab could not load" message={catalogState.message} onRetry={catalogState.retry} />;
  if (!run) return <Skeleton className="h-96 w-full rounded-xl" aria-label="Loading the run" />;

  const guide = data.labs.find((item) => item.id === run.lab);
  const settings = run.settings;
  const scope =
    settings.scope.kind === 'all'
      ? 'All libraries'
      : settings.scope.kind === 'library'
        ? LIBRARY_LABELS[settings.scope.library]
        : (catalog?.concepts.get(settings.scope.concept)?.title ?? settings.scope.concept);
  const outdated = catalog !== null && run.versions.generator !== catalog.generatorVersion;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <LabIcon lab={run.lab} className="size-5 text-primary" />
            <h2 className="text-lg font-semibold">{guide?.title ?? run.lab}</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {DATE.format(run.finishedAt ?? run.updatedAt)} · {run.rounds.length} of {settings.rounds} rounds
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary" className="capitalize">
              {settings.level}
            </Badge>
            <Badge variant="outline">{scope}</Badge>
            <Badge variant="outline">
              {settings.condition ? CONDITION_LABELS[settings.condition] : 'Any condition'}
            </Badge>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {run.score !== null && (
            <p className={cn('text-3xl font-semibold tabular-nums', scoreTone(run.score))}>
              {run.score}
              <span className="text-sm font-normal text-muted-foreground"> / 100</span>
            </p>
          )}
          <p className="max-w-xs text-sm text-muted-foreground sm:text-right">
            {run.status === 'finished' && run.score !== null ? verdict(run.score) : 'This run is not finished.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {run.status === 'in-progress' ? (
              <Button asChild size="sm">
                <Link href={href('labPlay', undefined, { run: run.id })}>Continue the run</Link>
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href={href('labPlay', undefined, settingsToQuery({ ...settings, seed: newSeedFor(run) }))}>
                  <RotateCcw aria-hidden /> New run, same settings
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {outdated && (
        <Alert variant="warning">
          <Info aria-hidden />
          <AlertDescription>
            This run was played on an earlier version of the market generator, so a regenerated market can differ from
            the one you saw. The scores are the ones you earned then.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <RoundList rounds={run.rounds} catalog={catalog} selected={selected} onSelect={setSelected} />
        <section aria-label={`Round ${selected + 1}`} className="flex min-w-0 flex-col gap-3">
          {round && played.status === 'ready' && catalog ? (
            <LabRound
              key={`${run.id}:${selected}`}
              prepared={played.prepared}
              mode="review"
              response={round.response}
              result={played.result}
              rulebook={catalog.inputs.rulebook}
              rubric={catalog.rubric}
              rules={data.factorRules}
            />
          ) : played.status === 'error' ? (
            <ErrorPanel title="This market could not be regenerated" message={played.message} onRetry={null} />
          ) : (
            <Skeleton className="h-[28rem] w-full rounded-lg" aria-label="Regenerating the market" />
          )}
        </section>
      </div>
    </div>
  );
}

/** A seed for "new run, same settings" that differs from the run's own. */
function newSeedFor(run: LabRunRecord): number {
  return (run.settings.seed + 7919) % 2_147_483_647;
}

type Played =
  | { status: 'loading' }
  | { status: 'ready'; prepared: PreparedRound; result: LabResult }
  | { status: 'error'; message: string };

/** Regenerates a recorded round's market and re-scores the saved response on it. */
function usePlayedRound(run: LabRunRecord | null, index: number, catalog: LabCatalog | null): Played {
  const round = run?.rounds[index];
  const key = run && round && catalog ? `${run.id}#${index}` : '';
  const [settled, setSettled] = useState<{ key: string; value: Played }>({ key: '', value: { status: 'loading' } });

  useEffect(() => {
    if (!run || !round || !catalog) return;
    let cancelled = false;
    playCell(run.lab, round.cell, catalog, requestScenario).then(
      (played) => {
        if (cancelled) return;
        if (!played) {
          setSettled({
            key,
            value: { status: 'error', message: 'Its concept or exercise has changed since you played it.' },
          });
          return;
        }
        const prepared = { ...played, attempt: round.attempt };
        const result = scoreResponse(prepared.task, round.response, {
          bundle: prepared.bundle,
          rubric: catalog.rubric,
        });
        setSettled({ key, value: { status: 'ready', prepared, result } });
      },
      () => {
        if (!cancelled) setSettled({ key, value: { status: 'error', message: 'The market generator failed.' } });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, run, round, catalog]);

  return settled.key === key ? settled.value : { status: 'loading' };
}

function ReviewError({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <ErrorPanel title={title} message={message} onRetry={onRetry ?? null} className="w-full" />
      <Button asChild variant="outline">
        <Link href={href('lab')}>Back to the lab</Link>
      </Button>
    </div>
  );
}
