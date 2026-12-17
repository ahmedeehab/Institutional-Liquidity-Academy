'use client';

/**
 * The Chart Lab: any concept of the six libraries, generated in any of its fourteen conditions and nine archetypes,
 * with every overlay, the step-by-step replay of the narrative and, for A+ models, the grade. The concept is in the URL
 * (`?concept=`), and the viewer adds the cell and seed, so a chart can be shared exactly.
 */

import { useEffect, useMemo, useState } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ErrorPanel } from '@/components/common/error-panel';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { loadLabInputs, loadPracticeLibrary } from '@/content-runtime/chunks';
import type { LabInputsChunk, PracticeChunkIndex, PracticeConceptChunk } from '@/content-runtime/library-types';
import { conceptLibrary } from '@/content-runtime/nav-catalog';
import { LIBRARY_IDS, type LibraryId } from '@/engines/core';
import { ExampleViewer } from './example-viewer';

export interface ChartLabData {
  practice: PracticeChunkIndex | null;
  labInputs: string | null;
  concepts: { id: string; title: string; library: LibraryId | null }[];
}

const DEFAULT_CONCEPT = 'liquidity-sweeps';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; concept: PracticeConceptChunk; inputs: LabInputsChunk };

export function ChartLab({ data }: { data: ChartLabData }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('concept');
  const conceptId = requested && conceptLibrary(requested) ? requested : DEFAULT_CONCEPT;
  const [retry, setRetry] = useState(0);
  const requestKey = `${conceptId}:${retry}`;
  const [loaded, setLoaded] = useState<{ key: string; state: State } | null>(null);
  const library = conceptLibrary(conceptId);
  const available = data.practice !== null && data.labInputs !== null && library !== null;

  const groups = useMemo(
    () =>
      LIBRARY_IDS.map((id) => ({
        library: id,
        concepts: data.concepts.filter((concept) => concept.library === id),
      })),
    [data.concepts],
  );

  useEffect(() => {
    if (!data.practice || !data.labInputs || !library) return;
    let alive = true;
    Promise.all([loadPracticeLibrary(data.practice.libraries[library]), loadLabInputs(data.labInputs)])
      .then(([chunk, inputs]) => {
        const concept = chunk.concepts.find((item) => item.id === conceptId);
        if (!alive) return;
        setLoaded({
          key: requestKey,
          state: concept
            ? { status: 'ready', concept, inputs }
            : { status: 'error', message: 'This concept is not in the library.' },
        });
      })
      .catch((error: unknown) => {
        if (alive)
          setLoaded({
            key: requestKey,
            state: { status: 'error', message: error instanceof Error ? error.message : String(error) },
          });
      });
    return () => {
      alive = false;
    };
  }, [conceptId, data.labInputs, data.practice, library, requestKey]);

  const state: State = !available
    ? { status: 'error', message: 'The library was built without its chart content.' }
    : loaded?.key === requestKey
      ? loaded.state
      : { status: 'loading' };

  const choose = (id: string) => router.replace(`${pathname}?concept=${encodeURIComponent(id)}` as Route);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5 sm:w-96">
          <Label htmlFor="chart-lab-concept">Concept</Label>
          <Select value={conceptId} onValueChange={choose}>
            <SelectTrigger id="chart-lab-concept">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {groups.map((group) => (
                <SelectGroup key={group.library}>
                  <SelectLabel>{LIBRARY_LABELS[group.library]}</SelectLabel>
                  {group.concepts.map((concept) => (
                    <SelectItem key={concept.id} value={concept.id}>
                      {concept.title}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Link
          href={href('concept', { concept: conceptId })}
          className="text-sm font-medium text-primary hover:underline"
        >
          Open the concept page
        </Link>
      </div>
      {state.status === 'loading' ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-[420px] w-full" />
        </div>
      ) : state.status === 'error' ? (
        <ErrorPanel
          title="The chart could not be prepared"
          message={state.message}
          onRetry={() => setRetry((value) => value + 1)}
        />
      ) : (
        <ExampleViewer
          key={state.concept.id}
          conceptId={state.concept.id}
          conceptTitle={state.concept.title}
          recipe={state.concept.recipe}
          mainTakeId={state.concept.mainTakeId}
          slots={state.concept.examples}
          inputs={state.inputs.inputs}
          grading={
            state.concept.grading && state.inputs.rubric
              ? { rubric: state.inputs.rubric, model: state.concept.grading }
              : null
          }
        />
      )}
    </div>
  );
}
