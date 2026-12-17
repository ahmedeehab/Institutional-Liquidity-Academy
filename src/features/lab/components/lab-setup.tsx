'use client';

/**
 * Starts a run of one lab: which concepts the markets come from, how hard they are, the market condition and the
 * number of rounds. A concept or library in the URL (`?concept=<id>`, `?library=<id>`) is preselected, so concept
 * pages can link straight to practising that concept.
 */

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem, ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MarketConditionSelect } from '@/components/domain/market-condition-select';
import { LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { LIBRARY_IDS, type LibraryId, type MarketCondition } from '@/engines/core';
import { LAB_ROUND_COUNTS, type LabLevel, type LabScope } from '@/engines/lab/types';
import { DEFAULT_LEVEL, DEFAULT_ROUNDS, newSeed, settingsToQuery } from '../lib/settings';
import type { LabConceptOption, LabGuide, LabLevelInfo } from '../types';

type ScopeKind = LabScope['kind'];

export function LabSetup({
  guide,
  levels,
  concepts,
}: {
  guide: LabGuide;
  levels: LabLevelInfo[];
  /** The concepts with this lab, in library order. */
  concepts: LabConceptOption[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const linkedConcept = concepts.find((concept) => concept.id === params.get('concept'));
  const linkedLibrary = LIBRARY_IDS.find((id) => id === params.get('library'));
  const libraries = LIBRARY_IDS.filter((id) => concepts.some((concept) => concept.library === id));

  const [kind, setKind] = useState<ScopeKind>(linkedConcept ? 'concept' : linkedLibrary ? 'library' : 'all');
  const [library, setLibrary] = useState<LibraryId>(
    linkedLibrary ?? linkedConcept?.library ?? libraries[0] ?? 'liquidity',
  );
  const [concept, setConcept] = useState<string>(linkedConcept?.id ?? concepts[0]?.id ?? '');
  const [level, setLevel] = useState<LabLevel>(DEFAULT_LEVEL);
  const [condition, setCondition] = useState<MarketCondition | 'any'>('any');
  const [rounds, setRounds] = useState<number>(DEFAULT_ROUNDS);

  const scope: LabScope = kind === 'all' ? { kind } : kind === 'library' ? { kind, library } : { kind, concept };
  const inScope =
    kind === 'all'
      ? concepts.length
      : kind === 'library'
        ? concepts.filter((item) => item.library === library).length
        : 1;

  const start = (event: FormEvent) => {
    event.preventDefault();
    router.push(
      href(
        'labPlay',
        undefined,
        settingsToQuery({
          lab: guide.id,
          scope,
          level,
          condition: condition === 'any' ? null : condition,
          rounds,
          seed: newSeed(),
        }),
      ),
    );
  };

  return (
    <form
      onSubmit={start}
      className="flex flex-col gap-6 rounded-xl border bg-card p-4 sm:p-5"
      aria-label="Start a run"
    >
      <div className="flex flex-col gap-3">
        <h2 id="lab-scope" className="text-sm font-semibold">
          Markets from
        </h2>
        <RadioGroup
          value={kind}
          onValueChange={(value) => setKind(value as ScopeKind)}
          aria-labelledby="lab-scope"
          className="gap-3"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id="lab-scope-all" value="all" />
            <Label htmlFor="lab-scope-all" className="font-normal">
              Every library <span className="text-muted-foreground">({concepts.length} concepts)</span>
            </Label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <RadioGroupItem id="lab-scope-library" value="library" />
              <Label htmlFor="lab-scope-library" className="font-normal">
                One library
              </Label>
            </div>
            <Select
              value={library}
              onValueChange={(value) => {
                setLibrary(value as LibraryId);
                setKind('library');
              }}
            >
              <SelectTrigger className="sm:w-64" aria-label="Library">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {libraries.map((id) => (
                  <SelectItem key={id} value={id}>
                    {LIBRARY_LABELS[id]} ({concepts.filter((item) => item.library === id).length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <RadioGroupItem id="lab-scope-concept" value="concept" />
              <Label htmlFor="lab-scope-concept" className="font-normal">
                One concept
              </Label>
            </div>
            <Select
              value={concept}
              onValueChange={(value) => {
                setConcept(value);
                setKind('concept');
              }}
            >
              <SelectTrigger className="sm:w-64" aria-label="Concept">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {libraries.map((id) => (
                  <SelectGroup key={id}>
                    <SelectLabel>{LIBRARY_LABELS[id]}</SelectLabel>
                    {concepts
                      .filter((item) => item.library === id)
                      .map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.title}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
        </RadioGroup>
      </div>

      <div className="flex flex-col gap-3">
        <h2 id="lab-level" className="text-sm font-semibold">
          Level
        </h2>
        <RadioGroup
          value={level}
          onValueChange={(value) => setLevel(value as LabLevel)}
          aria-labelledby="lab-level"
          className="gap-3"
        >
          {levels.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <RadioGroupItem id={`lab-level-${item.id}`} value={item.id} className="mt-0.5" />
              <Label htmlFor={`lab-level-${item.id}`} className="flex flex-col items-start gap-0.5 font-normal">
                <span className="font-medium">{item.title}</span>
                <span className="text-xs text-muted-foreground">{item.summary}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="lab-condition">Market condition</Label>
          <MarketConditionSelect
            id="lab-condition"
            value={condition}
            onValueChange={setCondition}
            anyLabel="Any: a different one each round"
          />
        </div>
        <div className="flex flex-col gap-2">
          <span id="lab-rounds" className="text-sm font-medium">
            Rounds
          </span>
          <ToggleGroup
            type="single"
            value={String(rounds)}
            onValueChange={(value) => {
              if (value) setRounds(Number(value));
            }}
            aria-labelledby="lab-rounds"
          >
            {LAB_ROUND_COUNTS.map((count) => (
              <ToggleGroupItem key={count} value={String(count)} variant="outline" className="px-4">
                {count}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {rounds} markets from {inScope === 1 ? 'one concept' : `${inScope} concepts`}, generated fresh for this run.
        </p>
        <Button type="submit" size="lg" disabled={inScope === 0}>
          <Play aria-hidden /> Start the run
        </Button>
      </div>
    </form>
  );
}
