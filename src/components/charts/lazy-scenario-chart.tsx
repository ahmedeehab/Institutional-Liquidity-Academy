'use client';

/**
 * The scenario chart, loaded on demand: Lightweight Charts and the annotation layer stay out of the
 * page's first JavaScript and arrive while the example is being generated.
 */

import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import type { ChartMark, ChartMarker, ChartPick, ScenarioChartProps } from './scenario-chart';

const ScenarioChartImpl = lazy(() => import('./scenario-chart').then((module) => ({ default: module.ScenarioChart })));

export function ScenarioChart(props: ScenarioChartProps) {
  return (
    <Suspense fallback={<Skeleton className={cn('h-80 w-full rounded-lg md:h-[26rem]', props.className)} />}>
      <ScenarioChartImpl {...props} />
    </Suspense>
  );
}

export type { ChartMark, ChartMarker, ChartPick, ScenarioChartProps };
