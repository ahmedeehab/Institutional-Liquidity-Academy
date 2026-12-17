/**
 * A concept's example viewer with its loading placeholder, from the page data of one concept. Every page that
 * shows a concept's generated example (overview, tabs, comparisons, conditions) goes through here, so the viewer's
 * props are assembled in one place. Server component: only the viewer's own props cross to the client.
 */

import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/misc';
import type { ExampleArchetype } from '@/engines/core';
import type { ConceptPageData } from '../server';
import { ExampleViewer, type ExampleViewerProps } from './example-viewer';

export function ConceptExample({
  data,
  compact = false,
  initialArchetype,
  slots,
}: {
  data: ConceptPageData;
  compact?: boolean;
  initialArchetype?: ExampleArchetype;
  /** Replaces the concept's curated slots (the condition pages pin every archetype to their condition). */
  slots?: ExampleViewerProps['slots'];
}) {
  const { concept, recipe } = data.bundle;
  return (
    <Suspense fallback={<Skeleton className={compact ? 'h-80 w-full rounded-lg' : 'h-96 w-full rounded-lg'} />}>
      <ExampleViewer
        conceptId={concept.id}
        conceptTitle={concept.title}
        recipe={recipe}
        mainTakeId={data.mainTakeId}
        slots={slots ?? concept.examples}
        inputs={data.inputs}
        compact={compact}
        initialArchetype={initialArchetype}
        grading={data.grading}
      />
    </Suspense>
  );
}
