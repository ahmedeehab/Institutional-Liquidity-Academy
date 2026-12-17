'use client';

/**
 * The lab player (/lab/play/). A link names a run by its settings (lab, scope, level, condition, rounds, seed) or a
 * saved run by id. The player loads the lab's content chunks, then plays round by round: the market is generated in
 * the scenario worker, the learner answers on the chart, and the answer is scored against the market's ground truth
 * and revealed. Runs are saved to the active profile from the first answer, and a run left part-way resumes from the
 * same link.
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { ErrorPanel } from '@/components/common/error-panel';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Alert, AlertDescription } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/misc';
import { ARCHETYPE_LABELS, CONDITION_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { LabRoundRecord, LabRunRecord } from '@/db/records';
import { LIBRARY_IDS } from '@/engines/core';
import { scoreResponse } from '@/engines/lab/score';
import { LAB_VERSION, type LabResponse, type LabResult, type LabRunSettings } from '@/engines/lab/types';
import { newId } from '@/lib/ids';
import { useProfileStore } from '@/stores/profile-store';
import { useLabCatalog } from '../hooks/use-lab-catalog';
import { usePreparedRound } from '../hooks/use-prepared-round';
import type { LabCatalog, PreparedRound } from '../lib/rounds';
import { newSeed, settingsFromQuery, settingsToQuery } from '../lib/settings';
import { findUnfinished, LabRunConflictError, loadRun, logRound, roundTruth, runScore, saveRun } from '../lib/storage';
import type { LabGuide, LabPageData } from '../types';
import { LabRound } from './lab-round';
import { RunSummary } from './run-summary';
import { LabIcon } from './lab-icon';

interface Session {
  /** Null until the first answer is saved (or when no profile is active). */
  id: string | null;
  startedAt: number | null;
  settings: LabRunSettings;
  rounds: LabRoundRecord[];
}

interface Revealed {
  index: number;
  prepared: PreparedRound;
  response: LabResponse;
  result: LabResult;
}

/** Reads the URL and remounts the player whenever it names another run. */
export function LabPlayerRoute({ data }: { data: LabPageData }) {
  const params = useSearchParams();
  return <LabPlayer key={params.toString()} data={data} params={params} />;
}

function LabPlayer({ data, params }: { data: LabPageData; params: URLSearchParams }) {
  const router = useRouter();
  const profileStatus = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const profileSettled = profileStatus !== 'idle' && profileStatus !== 'booting';

  const runParam = params.get('run');
  const parsed = useMemo(() => (runParam ? null : settingsFromQuery(params)), [params, runParam]);
  const [session, setSession] = useState<Session | null>(null);
  const [resumeChecked, setResumeChecked] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const shownAtRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeaderRef = useRef(false);

  const urlSettings = useMemo<LabRunSettings | null>(
    () => (parsed?.ok && parsed.settings.seed !== null ? { ...parsed.settings, seed: parsed.settings.seed } : null),
    [parsed],
  );
  const settings = session?.settings ?? urlSettings;

  // A link without a seed gets one, so the run can be replayed from its URL.
  useEffect(() => {
    if (parsed?.ok && parsed.settings.seed === null)
      router.replace(href('labPlay', undefined, settingsToQuery({ ...parsed.settings, seed: newSeed() })));
  }, [parsed, router]);

  // A saved run, by id.
  useEffect(() => {
    if (!runParam || profileStatus !== 'ready') return;
    let cancelled = false;
    loadRun(runParam).then(
      (record) => {
        if (cancelled) return;
        if (record?.profileId === profileId)
          setSession({ id: record.id, startedAt: record.startedAt, settings: record.settings, rounds: record.rounds });
        else setLoadError('This run is not saved in this profile on this device.');
      },
      () => {
        if (!cancelled) setLoadError('The run could not be read from this device’s storage.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [runParam, profileStatus, profileId]);

  // The same settings again resume a run left part-way.
  useEffect(() => {
    if (runParam || !urlSettings || !profileSettled) return;
    let cancelled = false;
    (profileId ? findUnfinished(profileId, urlSettings) : Promise.resolve(undefined))
      .then((open) => {
        if (cancelled) return;
        if (open) setSession({ id: open.id, startedAt: open.startedAt, settings: open.settings, rounds: open.rounds });
        setResumeChecked(true);
      })
      .catch(() => {
        if (!cancelled) setResumeChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [runParam, urlSettings, profileSettled, profileId]);

  const libraries =
    settings === null ? null : settings.scope.kind === 'library' ? [settings.scope.library] : LIBRARY_IDS;
  const catalogState = useLabCatalog(data.chunks, libraries);
  const catalog = catalogState.status === 'ready' ? catalogState.catalog : null;
  const rounds = session?.rounds ?? [];
  const next = rounds.length;
  const ready = runParam ? session !== null : resumeChecked;
  const scopeError = settings && catalog ? scopeProblem(settings, catalog) : null;
  const roundState = usePreparedRound(
    ready && !scopeError ? settings : null,
    catalog,
    settings && next < settings.rounds ? next : null,
  );
  const current = roundState.status === 'ready' ? roundState.prepared : null;

  // The answer time runs from when the round appears.
  useEffect(() => {
    if (current) shownAtRef.current = Date.now();
  }, [current]);

  // After "Next round", focus (and scroll to) the run's heading, above the new chart.
  useEffect(() => {
    if (revealed || !focusHeaderRef.current) return;
    focusHeaderRef.current = false;
    headingRef.current?.focus();
  }, [revealed]);

  const labId = settings?.lab ?? (parsed?.ok ? parsed.settings.lab : null);
  const guide = data.labs.find((item) => item.id === labId);

  const submit = (response: LabResponse) => {
    if (!settings || !current || !catalog) return;
    const now = Date.now();
    const result = scoreResponse(current.task, response, { bundle: current.bundle, rubric: catalog.rubric });
    const round: LabRoundRecord = {
      cell: current.cell,
      attempt: current.attempt,
      timeframe: current.task.timeframe,
      response,
      score: result.score,
      parts: result.parts.map(({ id, points, max }) => ({ id, points, max })),
      summary: result.summary,
      elapsedMs: Math.max(0, now - shownAtRef.current),
      answeredAt: now,
      ...roundTruth(current.task, result.feedback),
    };
    const nextRounds = [...rounds, round];
    const done = nextRounds.length >= settings.rounds;
    const startedAt = session?.startedAt ?? shownAtRef.current;
    const id = profileId ? (session?.id ?? newId()) : null;
    setSession({ id, startedAt, settings, rounds: nextRounds });
    setRevealed({ index: nextRounds.length - 1, prepared: current, response, result });
    if (id && profileId) {
      const record: LabRunRecord = {
        id,
        profileId,
        lab: settings.lab,
        settings,
        status: done ? 'finished' : 'in-progress',
        rounds: nextRounds,
        score: done ? runScore(nextRounds) : null,
        versions: { generator: catalog.generatorVersion, lab: LAB_VERSION, content: catalog.contentVersion },
        startedAt,
        finishedAt: done ? now : null,
        updatedAt: now,
      };
      saveRun(record, rounds.length)
        .then(() => logRound(record, round, current.concept))
        .then(
          () => setSaveError(null),
          (error: unknown) =>
            setSaveError(
              error instanceof LabRunConflictError
                ? 'This run was played on in another tab or window, so this answer was not saved. Reload the page to continue from there.'
                : 'This round could not be saved on this device. Your run continues, unsaved.',
            ),
        );
    }
  };

  // ---- Rendering ---------------------------------------------------------------------------------------------------

  if (parsed && !parsed.ok) return <PlayerError title="This link does not start a run" message={parsed.message} />;
  if (runParam && profileSettled && profileStatus !== 'ready')
    return (
      <PlayerError
        title="Saved runs need your profile"
        message="Runs are saved to a profile on this device. Create or open your profile, then try the link again."
      />
    );
  if (loadError) return <PlayerError title="Run not found" message={loadError} />;
  if (catalogState.status === 'error')
    return <PlayerError title="The lab could not load" message={catalogState.message} onRetry={catalogState.retry} />;
  if (scopeError) return <PlayerError title="Nothing to play" message={scopeError} />;

  const finished = settings !== null && rounds.length >= settings.rounds;
  const index = revealed ? revealed.index : next;
  const progress = settings ? (revealed ? rounds.length : next) / settings.rounds : 0;

  return (
    <div className="flex flex-col gap-4">
      {guide && settings && (
        <RunHeader
          headingRef={headingRef}
          guide={guide}
          settings={settings}
          round={Math.min(index + 1, settings.rounds)}
          progress={progress}
          finished={finished && !revealed}
        />
      )}
      {profileSettled && !profileId && (
        <Alert variant="info">
          <Info aria-hidden />
          <AlertDescription>
            <p>
              This run is not saved: runs are kept in your profile.{' '}
              <Link href={href('onboarding')} className="font-medium text-foreground underline underline-offset-4">
                Create a profile
              </Link>{' '}
              to keep your scores.
            </p>
          </AlertDescription>
        </Alert>
      )}
      {saveError && (
        <Alert variant="warning">
          <Info aria-hidden />
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}
      {revealed && settings && catalog ? (
        <>
          <LabRound
            key={`${settings.seed}:${revealed.index}`}
            prepared={revealed.prepared}
            mode="review"
            response={revealed.response}
            result={revealed.result}
            focusResult
            rulebook={catalog.inputs.rulebook}
            rubric={catalog.rubric}
            rules={data.factorRules}
          />
          <RevealBar
            prepared={revealed.prepared}
            last={revealed.index + 1 >= settings.rounds}
            onNext={() => {
              focusHeaderRef.current = true;
              setRevealed(null);
            }}
          />
        </>
      ) : finished && settings && catalog ? (
        <RunSummary
          settings={settings}
          rounds={rounds}
          catalog={catalog}
          runId={profileId ? (session?.id ?? null) : null}
          onPlayAgain={() => router.push(href('labPlay', undefined, settingsToQuery({ ...settings, seed: newSeed() })))}
        />
      ) : current && catalog && settings ? (
        <LabRound
          key={`${settings.seed}:${next}`}
          prepared={current}
          mode="answer"
          onSubmit={submit}
          rulebook={catalog.inputs.rulebook}
          rubric={catalog.rubric}
          rules={data.factorRules}
        />
      ) : roundState.status === 'error' ? (
        <PlayerError
          title="This round could not be built"
          message={`${roundState.message} Start a new run to draw other markets.`}
          onRetry={() =>
            settings && router.push(href('labPlay', undefined, settingsToQuery({ ...settings, seed: newSeed() })))
          }
        />
      ) : (
        <RoundSkeleton />
      )}
    </div>
  );
}

/** Why a run's scope has nothing to play, or null. */
function scopeProblem(settings: LabRunSettings, catalog: LabCatalog): string | null {
  const concepts = catalog.refs.filter((ref) => ref.labs.includes(settings.lab));
  if (settings.scope.kind === 'concept') {
    const id = settings.scope.concept;
    if (!catalog.concepts.has(id)) return 'This link names a concept the lab does not know.';
    if (!concepts.some((ref) => ref.id === id)) return 'This concept has no markets for this lab. Choose another lab.';
  }
  return concepts.length === 0 ? 'No concept in this scope has markets for this lab.' : null;
}

function RunHeader({
  headingRef,
  guide,
  settings,
  round,
  progress,
  finished,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  guide: LabGuide;
  settings: LabRunSettings;
  round: number;
  progress: number;
  finished: boolean;
}) {
  const scope =
    settings.scope.kind === 'all'
      ? 'All libraries'
      : settings.scope.kind === 'library'
        ? LIBRARY_LABELS[settings.scope.library]
        : 'One concept';
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LabIcon lab={guide.id} className="size-5 text-primary" />
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-20 text-lg font-semibold outline-none">
            {guide.title}
          </h2>
        </div>
        <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {finished ? 'Run complete' : `Round ${round} of ${settings.rounds}`}
        </span>
      </div>
      <Progress value={progress * 100} className="h-1.5" aria-label="Run progress" />
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" className="capitalize">
          {settings.level}
        </Badge>
        <Badge variant="outline">{scope}</Badge>
        <Badge variant="outline">{settings.condition ? CONDITION_LABELS[settings.condition] : 'Any condition'}</Badge>
      </div>
      <details className="rounded-lg border bg-card px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium select-none">How this lab works</summary>
        <div className="mt-2 flex flex-col gap-3 text-muted-foreground">
          <ContentBlocks nodes={guide.instructions} />
          <ContentBlocks nodes={guide.scoring} />
        </div>
      </details>
    </header>
  );
}

function RevealBar({ prepared, last, onNext }: { prepared: PreparedRound; last: boolean; onNext: () => void }) {
  const { cell, concept } = prepared;
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        This market:{' '}
        <Link
          href={href('concept', { concept: concept.id })}
          className="font-medium text-foreground underline underline-offset-4"
        >
          {concept.title}
        </Link>{' '}
        · {ARCHETYPE_LABELS[cell.archetype].toLowerCase()} example · {CONDITION_LABELS[cell.condition].toLowerCase()} ·{' '}
        {prepared.bundle.instrument.symbol}
      </p>
      <Button onClick={onNext} className="sm:w-auto">
        {last ? 'See your results' : 'Next round'} <ArrowRight aria-hidden />
      </Button>
    </div>
  );
}

function RoundSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <span className="sr-only">Generating the market…</span>
      <Skeleton className="h-[20rem] rounded-lg md:h-[28rem]" />
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}

function PlayerError({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <ErrorPanel title={title} message={message} onRetry={onRetry ?? null} className="w-full" />
      <Button asChild variant="outline">
        <Link href={href('lab')}>Back to the lab</Link>
      </Button>
    </div>
  );
}
