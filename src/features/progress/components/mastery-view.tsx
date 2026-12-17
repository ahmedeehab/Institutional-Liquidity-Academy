'use client';

/**
 * Topic mastery: each library's progress, every concept with its level and the breadth behind it, and the
 * competency matrix (concept × archetype, market condition or timeframe, Blueprint §16.3).
 */

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { SearchField } from '@/components/common/search-field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ARCHETYPE_LABELS, CONDITION_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import {
  EXAMPLE_ARCHETYPES,
  LIBRARY_IDS,
  MARKET_CONDITIONS,
  TIMEFRAME_IDS,
  type ExampleArchetype,
  type LibraryId,
  type MarketCondition,
} from '@/engines/core';
import { coverageOf, coveredValues, COVERAGE_AXES, type CoverageAxis } from '@/engines/mastery/analysis';
import { levelRank } from '@/engines/mastery/model';
import { MASTERY_LEVELS, type ConceptMastery, type MasteryLevel } from '@/engines/mastery/types';
import { libraryProgress } from '@/engines/progress/learning';
import { cn } from '@/lib/cn';
import { formatInZone } from '@/lib/time';
import { MASTERY_LEVEL_HINTS, MASTERY_LEVEL_LABELS } from '../labels';
import type { ProgressModel } from '../types';
import { BarList } from './charts';
import { EmptyNote, LevelBadge, Section } from './parts';

const AXIS_LABELS: Record<CoverageAxis, string> = {
  archetype: 'Archetype',
  condition: 'Market condition',
  timeframe: 'Timeframe',
};

function axisValueLabel(axis: CoverageAxis, value: string): string {
  if (axis === 'archetype') return ARCHETYPE_LABELS[value as ExampleArchetype] ?? value;
  if (axis === 'condition') return CONDITION_LABELS[value as MarketCondition] ?? value;
  return value;
}

const rightOn = (
  cells: ConceptMastery['byArchetype'] | ConceptMastery['byCondition'] | ConceptMastery['byTimeframe'],
) => Object.values(cells).filter((cell) => cell && cell.correct > 0).length;

type LevelFilter = 'all' | MasteryLevel;

export function MasteryView({ model }: { model: ProgressModel }) {
  const [library, setLibrary] = useState<'all' | LibraryId>('all');
  const [level, setLevel] = useState<LevelFilter>('all');
  const [text, setText] = useState('');
  const [axis, setAxis] = useState<CoverageAxis>('archetype');
  const query = useDeferredValue(text.trim().toLowerCase());
  const libraries = useMemo(() => libraryProgress(model.concepts, model.mastery), [model.concepts, model.mastery]);

  const rows = useMemo(
    () =>
      model.concepts
        .filter((concept) => library === 'all' || concept.library === library)
        .filter((concept) => level === 'all' || (model.mastery.get(concept.id)?.level ?? 'unseen') === level)
        .filter((concept) => !query || concept.title.toLowerCase().includes(query))
        .map((concept) => ({ concept, state: model.mastery.get(concept.id) ?? null }))
        .sort(
          (a, b) =>
            levelRank(b.state?.level ?? 'unseen') - levelRank(a.state?.level ?? 'unseen') ||
            (b.state?.p ?? 0) - (a.state?.p ?? 0) ||
            a.concept.title.localeCompare(b.concept.title),
        ),
    [model, library, level, query],
  );
  const practised = rows.filter((row) => row.state && row.state.evidenceCount > 0);
  const columns = useMemo(
    () =>
      coveredValues(
        practised.map((row) => row.state!),
        axis,
      ),
    [practised, axis],
  );

  return (
    <div className="flex flex-col gap-6">
      <Section
        id="libraries-heading"
        title="By library"
        description="Opened, practised and proficient, as shares of each library."
      >
        <BarList
          label="Concepts practised by library"
          rows={libraries.map((item) => ({
            key: item.library,
            label: LIBRARY_LABELS[item.library],
            share: item.practised / 100,
            value: `${item.practised}%`,
            caption: `opened ${item.explored}% · proficient ${item.proficient}% · ${item.concepts} concepts`,
          }))}
        />
      </Section>

      <Section
        id="concepts-heading"
        title="Concepts"
        description="Levels follow accuracy and breadth: see each level’s rule in its tooltip."
      >
        <div className="flex flex-wrap items-center gap-2" role="search" aria-label="Filter concepts">
          <SearchField
            value={text}
            onChange={setText}
            placeholder="Find a concept"
            label="Find a concept"
            className="w-full sm:w-64"
          />
          <Select value={library} onValueChange={(value) => setLibrary(value as 'all' | LibraryId)}>
            <SelectTrigger className="w-44" aria-label="Library">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All libraries</SelectItem>
              {LIBRARY_IDS.map((id) => (
                <SelectItem key={id} value={id}>
                  {LIBRARY_LABELS[id]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={level} onValueChange={(value) => setLevel(value as LevelFilter)}>
            <SelectTrigger className="w-40" aria-label="Level">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              {MASTERY_LEVELS.map((item) => (
                <SelectItem key={item} value={item}>
                  {MASTERY_LEVEL_LABELS[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {rows.length} {rows.length === 1 ? 'concept' : 'concepts'}
          </span>
        </div>
        {rows.length === 0 ? (
          <EmptyNote>No concept matches.</EmptyNote>
        ) : (
          <div className="max-h-[36rem] overflow-auto rounded-lg border">
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                <tr className="border-b text-left">
                  <th scope="col" className="px-3 py-2 font-medium">
                    Concept
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Level
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Mastery
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Right
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium" title="Archetypes read right, of 9">
                    Archetypes
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-right font-medium"
                    title="Market conditions read right, of 14"
                  >
                    Conditions
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium" title="Timeframes read right, of 8">
                    Timeframes
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Last practised
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ concept, state }) => (
                  <tr key={concept.id} className="border-b last:border-0">
                    <td className="px-3 py-2">
                      <Link
                        href={href('conceptTab', { concept: concept.id, tab: 'practice' })}
                        className="font-medium hover:underline"
                      >
                        {concept.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{LIBRARY_LABELS[concept.library]}</span>
                    </td>
                    <td className="px-3 py-2">
                      <LevelBadge level={state?.level ?? 'unseen'} />
                    </td>
                    <td className="numeric px-3 py-2 text-right">
                      {state && state.evidenceCount > 0 ? `${Math.round(state.p * 100)}%` : '–'}
                    </td>
                    <td className="numeric px-3 py-2 text-right">
                      {state && state.evidenceCount > 0 ? `${state.correctCount}/${state.evidenceCount}` : '–'}
                    </td>
                    <td className="numeric px-3 py-2 text-right">
                      {state ? `${rightOn(state.byArchetype)}/${EXAMPLE_ARCHETYPES.length}` : '–'}
                      {state &&
                        (state.byArchetype.trap?.correct ?? 0) > 0 &&
                        (state.byArchetype.failed?.correct ?? 0) > 0 && (
                          <span className="ml-1 text-xs text-success" title="Trap and failed examples read right">
                            ✓
                          </span>
                        )}
                    </td>
                    <td className="numeric px-3 py-2 text-right">
                      {state ? `${rightOn(state.byCondition)}/${MARKET_CONDITIONS.length}` : '–'}
                    </td>
                    <td className="numeric px-3 py-2 text-right">
                      {state ? `${rightOn(state.byTimeframe)}/${TIMEFRAME_IDS.length}` : '–'}
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap text-muted-foreground">
                      {state?.lastEvidenceAt ? formatInZone(state.lastEvidenceAt, model.zone, 'd MMM yyyy') : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer select-none">What each level takes</summary>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            {MASTERY_LEVELS.map((item) => (
              <div key={item}>
                <dt>
                  <LevelBadge level={item} />
                </dt>
                <dd className="mt-0.5 text-xs">{MASTERY_LEVEL_HINTS[item]}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Section>

      <Section
        id="matrix-heading"
        title="Competency matrix"
        description="Right answers of all answers on each practised concept, by example."
      >
        <ToggleGroup
          type="single"
          value={axis}
          onValueChange={(value) => value && setAxis(value as CoverageAxis)}
          aria-label="Matrix columns"
        >
          {COVERAGE_AXES.map((item) => (
            <ToggleGroupItem key={item} value={item} variant="outline" size="sm" className="px-2.5">
              {AXIS_LABELS[item]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {practised.length === 0 || columns.length === 0 ? (
          <EmptyNote>Practise a concept (its self-check, the lab or the simulator) to fill the matrix.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-max border-separate border-spacing-0.5 text-xs">
              <thead>
                <tr>
                  <th scope="col" className="px-2 py-1 text-left font-medium text-muted-foreground">
                    Concept
                  </th>
                  {columns.map((value) => (
                    <th key={value} scope="col" className="px-2 py-1 font-medium text-muted-foreground">
                      {axisValueLabel(axis, value)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {practised.map(({ concept, state }) => {
                  const cells = coverageOf(state!, axis);
                  return (
                    <tr key={concept.id}>
                      <th
                        scope="row"
                        className="max-w-56 truncate px-2 py-1 text-left font-medium"
                        title={concept.title}
                      >
                        {concept.title}
                      </th>
                      {columns.map((value) => {
                        const cell = cells[value];
                        const rate = cell && cell.attempts > 0 ? cell.correct / cell.attempts : null;
                        return (
                          <td
                            key={value}
                            className={cn(
                              'numeric rounded-sm px-2 py-1.5 text-center',
                              rate === null
                                ? 'bg-muted/40 text-muted-foreground'
                                : rate >= 0.8
                                  ? 'bg-success/45'
                                  : rate >= 0.5
                                    ? 'bg-warning/35'
                                    : 'bg-destructive/30',
                            )}
                            title={
                              cell
                                ? `${concept.title}, ${axisValueLabel(axis, value)}: ${cell.correct} of ${cell.attempts} right`
                                : undefined
                            }
                          >
                            {cell ? `${cell.correct}/${cell.attempts}` : '·'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
