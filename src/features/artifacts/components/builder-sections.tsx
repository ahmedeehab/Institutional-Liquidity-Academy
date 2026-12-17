'use client';

/** The builder's settings sections: concepts, parts, period, playbook, quiz, cards, package and the page's look. */

import { useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LIBRARY_LABELS } from '@/config/labels';
import type { PlaybookRecord } from '@/db/records';
import { ACCENT_LABELS } from '@/engines/artifacts/palette';
import {
  ANSWER_KEY_LABELS,
  ANSWER_KEYS,
  CARD_LAYOUT_LABELS,
  CARD_LAYOUTS,
  CARD_SOURCE_LABELS,
  CARD_SOURCES,
  DEPTH_LABELS,
  DEPTH_PARTS,
  DEPTHS,
  GUIDE_PART_LABELS,
  GUIDE_PARTS,
  monthLabel,
  PACKAGE_PART_LABELS,
  PACKAGE_PARTS,
  recentPeriods,
  weekLabel,
  type ArtifactSettings,
  type Depth,
  type PeriodKind,
} from '@/engines/artifacts/settings';
import {
  ACCENTS,
  PAGE_SIZES,
  TYPE_SCALES,
  type Accent,
  type PageSize,
  type TypeScale,
} from '@/engines/artifacts/types';
import { LIBRARY_IDS, type LibraryId } from '@/engines/core';
import type { ArtifactConcept } from '../types';

export type Update = (patch: Partial<ArtifactSettings>) => void;

export function Fieldset({
  legend,
  description,
  children,
}: {
  legend: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-semibold">{legend}</legend>
      {description ? <p className="-mt-1 text-xs text-muted-foreground">{description}</p> : null}
      {children}
    </fieldset>
  );
}

export function ConceptPicker({
  concepts,
  selected,
  defaults,
  onChange,
}: {
  concepts: ArtifactConcept[];
  selected: string[];
  defaults: string[];
  onChange: (ids: string[]) => void;
}) {
  const [library, setLibrary] = useState<'all' | LibraryId>('all');
  const [query, setQuery] = useState('');
  const byId = useMemo(() => new Map(concepts.map((concept) => [concept.id, concept])), [concepts]);
  const chosen = new Set(selected);
  const needle = query.trim().toLowerCase();
  const shown = concepts.filter(
    (concept) =>
      (library === 'all' || concept.library === library) &&
      (!needle || concept.title.toLowerCase().includes(needle) || concept.id.includes(needle)),
  );
  const toggle = (id: string) => onChange(chosen.has(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  const order = new Map(concepts.map((concept, index) => [concept.id, index]));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" aria-label="Chosen concepts, in chapter order" role="list">
        {selected.length === 0 ? <p className="text-sm text-muted-foreground">No concepts chosen yet.</p> : null}
        {selected.map((id, index) => (
          <span
            role="listitem"
            key={id}
            className="inline-flex items-center gap-1 rounded-md border bg-muted/40 py-0.5 pr-0.5 pl-2 text-xs"
          >
            <span className="numeric text-muted-foreground">{index + 1}.</span> {byId.get(id)?.title ?? id}
            <button
              type="button"
              className="rounded p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => toggle(id)}
              aria-label={`Remove ${byId.get(id)?.title ?? id}`}
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onChange(defaults)}
          disabled={defaults.length === 0}
        >
          Template’s set ({defaults.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onChange([...selected].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)))}
        >
          Library order
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])} disabled={selected.length === 0}>
          Clear
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,12rem)_1fr]">
        <Select value={library} onValueChange={(value) => setLibrary(value as 'all' | LibraryId)}>
          <SelectTrigger aria-label="Library">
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
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter concepts"
          aria-label="Filter concepts"
          type="search"
        />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {shown.length} shown · {selected.length} chosen
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange([...selected, ...shown.map((concept) => concept.id).filter((id) => !chosen.has(id))])}
          disabled={shown.every((concept) => chosen.has(concept.id))}
        >
          Add all shown
        </Button>
      </div>
      <ul className="max-h-72 overflow-y-auto rounded-md border p-1" aria-label="Concepts to choose from">
        {shown.map((concept) => (
          <li key={concept.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/60">
              <Checkbox checked={chosen.has(concept.id)} onCheckedChange={() => toggle(concept.id)} />
              <span className="min-w-0 flex-1 truncate">{concept.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{LIBRARY_LABELS[concept.library]}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PartsPicker({ settings, update }: { settings: ArtifactSettings; update: Update }) {
  const parts = new Set(settings.parts);
  const toggle = (part: (typeof GUIDE_PARTS)[number]) =>
    update({ parts: GUIDE_PARTS.filter((item) => (item === part ? !parts.has(item) : parts.has(item))) });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Depth">
        {DEPTHS.map((depth: Depth) => (
          <Button
            key={depth}
            type="button"
            size="sm"
            role="radio"
            aria-checked={settings.depth === depth}
            variant={settings.depth === depth ? 'default' : 'outline'}
            onClick={() => update({ depth, parts: DEPTH_PARTS[depth] })}
            title={DEPTH_LABELS[depth]}
          >
            {depth[0]!.toUpperCase() + depth.slice(1)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{DEPTH_LABELS[settings.depth]}. Fine-tune each part below.</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {GUIDE_PARTS.map((part) => (
          <li key={part}>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={parts.has(part)} onCheckedChange={() => toggle(part)} />
              {GUIDE_PART_LABELS[part]}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PERIOD_LABELS: Record<PeriodKind, string> = {
  all: 'All time',
  days: 'The last days',
  week: 'A week',
  month: 'A month',
  range: 'Dates I choose',
};

export function PeriodPicker({
  settings,
  update,
  now,
  zone,
  kinds,
}: {
  settings: ArtifactSettings;
  update: Update;
  now: number;
  zone: string;
  kinds: readonly PeriodKind[];
}) {
  const { weeks, months } = useMemo(() => recentPeriods(now, zone), [now, zone]);
  const period = settings.period;
  const set = (patch: Partial<ArtifactSettings['period']>) => update({ period: { ...period, ...patch } });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {kinds.length > 1 ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="period-kind">Period</Label>
          <Select value={period.kind} onValueChange={(value) => set({ kind: value as PeriodKind })}>
            <SelectTrigger id="period-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {kinds.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {PERIOD_LABELS[kind]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {period.kind === 'days' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="period-days">Days</Label>
          <Input
            id="period-days"
            type="number"
            inputMode="numeric"
            min={1}
            max={3650}
            value={period.days}
            onChange={(event) => set({ days: Math.min(3650, Math.max(1, Number(event.target.value) || 1)) })}
          />
        </div>
      ) : null}
      {period.kind === 'week' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="period-week">Week</Label>
          <Select value={period.week} onValueChange={(week) => set({ week })}>
            <SelectTrigger id="period-week">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([period.week, ...weeks])].map((week) => (
                <SelectItem key={week} value={week}>
                  {weekLabel(week)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {period.kind === 'month' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="period-month">Month</Label>
          <Select value={period.month} onValueChange={(month) => set({ month })}>
            <SelectTrigger id="period-month">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([period.month, ...months])].map((month) => (
                <SelectItem key={month} value={month}>
                  {monthLabel(month)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {period.kind === 'range' ? (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="period-from">From</Label>
            <Input
              id="period-from"
              type="date"
              value={period.from}
              onChange={(event) => event.target.value && set({ from: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="period-to">To</Label>
            <Input
              id="period-to"
              type="date"
              value={period.to}
              onChange={(event) => event.target.value && set({ to: event.target.value })}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

export function PlaybookPicker({
  settings,
  update,
  playbooks,
  allowAll,
}: {
  settings: ArtifactSettings;
  update: Update;
  playbooks: PlaybookRecord[] | undefined;
  allowAll: boolean;
}) {
  if (!playbooks) return <p className="text-sm text-muted-foreground">Loading your playbooks…</p>;
  if (playbooks.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No playbooks on this profile yet. Build one in Journal → Playbooks.
      </p>
    );
  const value = settings.playbookId ?? (allowAll ? 'all' : playbooks[0]!.id);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="playbook">Playbook</Label>
      <Select value={value} onValueChange={(next) => update({ playbookId: next === 'all' ? null : next })}>
        <SelectTrigger id="playbook">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allowAll ? <SelectItem value="all">Every trade</SelectItem> : null}
          {playbooks.map((playbook) => (
            <SelectItem key={playbook.id} value={playbook.id}>
              {playbook.name}
              {playbook.status === 'archived' ? ' (archived)' : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function QuizOptions({ settings, update }: { settings: ArtifactSettings; update: Update }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="questions">Questions per concept</Label>
        <Select
          value={String(settings.questionsPerConcept)}
          onValueChange={(value) => update({ questionsPerConcept: Number(value) })}
        >
          <SelectTrigger id="questions">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
              <SelectItem key={count} value={String(count)}>
                {count}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="answer-key">Answers</Label>
        <Select
          value={settings.answerKey}
          onValueChange={(value) => update({ answerKey: value as ArtifactSettings['answerKey'] })}
        >
          <SelectTrigger id="answer-key">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ANSWER_KEYS.map((key) => (
              <SelectItem key={key} value={key}>
                {ANSWER_KEY_LABELS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function CardOptions({ settings, update }: { settings: ArtifactSettings; update: Update }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="card-source">Cards</Label>
        <Select
          value={settings.cardSource}
          onValueChange={(value) => update({ cardSource: value as ArtifactSettings['cardSource'] })}
        >
          <SelectTrigger id="card-source">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CARD_SOURCES.map((source) => (
              <SelectItem key={source} value={source}>
                {CARD_SOURCE_LABELS[source]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="card-layout">Layout</Label>
        <Select
          value={settings.cardLayout}
          onValueChange={(value) => update({ cardLayout: value as ArtifactSettings['cardLayout'] })}
        >
          <SelectTrigger id="card-layout">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CARD_LAYOUTS.map((layout) => (
              <SelectItem key={layout} value={layout}>
                {CARD_LAYOUT_LABELS[layout]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function PackageOptions({ settings, update }: { settings: ArtifactSettings; update: Update }) {
  const parts = new Set(settings.packageParts);
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {PACKAGE_PARTS.map((part) => (
        <li key={part}>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={parts.has(part)}
              onCheckedChange={() =>
                update({
                  packageParts: PACKAGE_PARTS.filter((item) => (item === part ? !parts.has(item) : parts.has(item))),
                })
              }
            />
            {PACKAGE_PART_LABELS[part]}
          </label>
        </li>
      ))}
    </ul>
  );
}

const SCALE_LABELS: Record<TypeScale, string> = { compact: 'Compact', standard: 'Standard', large: 'Large' };
const PAGE_LABELS: Record<PageSize, string> = { a4: 'A4', letter: 'US Letter' };
const SWATCHES: Record<Accent, string> = {
  indigo: '#4338ca',
  teal: '#0f766e',
  amber: '#b45309',
  crimson: '#be123c',
  ink: '#1f2937',
};

export function LookOptions({ settings, update }: { settings: ArtifactSettings; update: Update }) {
  const render = settings.render;
  const set = (patch: Partial<ArtifactSettings['render']>) => update({ render: { ...render, ...patch } });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="page-size">Paper</Label>
          <Select value={render.pageSize} onValueChange={(value) => set({ pageSize: value as PageSize })}>
            <SelectTrigger id="page-size">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={size}>
                  {PAGE_LABELS[size]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="type-scale">Text size</Label>
          <Select value={render.typeScale} onValueChange={(value) => set({ typeScale: value as TypeScale })}>
            <SelectTrigger id="type-scale">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_SCALES.map((scale) => (
                <SelectItem key={scale} value={scale}>
                  {SCALE_LABELS[scale]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="accent">Colour</Label>
          <Select value={render.accent} onValueChange={(value) => set({ accent: value as Accent })}>
            <SelectTrigger id="accent">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACCENTS.map((accent) => (
                <SelectItem key={accent} value={accent}>
                  <span
                    className="inline-block size-2.5 rounded-full"
                    style={{ background: SWATCHES[accent] }}
                    aria-hidden
                  />{' '}
                  {ACCENT_LABELS[accent]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {(
          [
            ['cover', 'Cover page'],
            ['toc', 'Contents'],
            ['chapterBreaks', 'Each chapter on a new page'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={render[key]} onCheckedChange={(checked) => set({ [key]: checked })} />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}

export function SourceBadge({ source }: { source: 'academy' | 'records' | 'both' }) {
  return (
    <Badge variant="muted" className="text-[11px]">
      {source === 'academy' ? 'Academy content' : source === 'records' ? 'Your records' : 'Content and your records'}
    </Badge>
  );
}
