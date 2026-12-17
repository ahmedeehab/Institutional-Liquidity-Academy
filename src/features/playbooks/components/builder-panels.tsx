'use client';

/**
 * The builder's lists and panels (Blueprint §5 PlaybookBuilder → ChecklistEditor · ExampleGallery · ValidationPanel ·
 * VersionHistory): the checklist the rules give plus the trader's own items, the examples, every issue the validator
 * found, and the saved versions.
 */

import type { Route } from 'next';
import Link from 'next/link';
import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, CircleAlert, ExternalLink, Plus, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ARCHETYPE_LABELS, CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { JournalEntryRecord, PlaybookVersionRecord } from '@/db/records';
import { RULE_SECTION_LABELS } from '@/engines/playbook/describe';
import type { ScenarioRef } from '@/engines/core';
import type { ChecklistItem, PlaybookExampleRef, PlaybookSection, ValidationIssue } from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import { carryKeys, stableKey } from '@/lib/stable-keys';
import { newId } from '@/lib/ids';
import { formatInZone } from '@/lib/time';

const SECTION_LABELS: Record<PlaybookSection, string> = {
  ...RULE_SECTION_LABELS,
  meta: 'About',
  targets: 'Targets',
  management: 'Management',
  checklist: 'Checklist',
  examples: 'Examples',
};

/** A generated example's link: its concept's examples tab at the same cell and generator version. */
export function exampleHref(conceptId: string, scenario: ScenarioRef): string {
  const base = href(
    'conceptTab',
    { concept: conceptId, tab: 'examples' },
    {
      archetype: scenario.archetype ?? undefined,
      condition: scenario.condition ?? undefined,
      seed: String(scenario.seed),
    },
  );
  return scenario.generatorVersion ? `${base}&gv=${encodeURIComponent(scenario.generatorVersion)}` : base;
}

export function ChecklistEditor({
  items,
  onChange,
}: {
  items: readonly ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const rules = items.filter((item) => item.source === 'rule');
  const custom = items.filter((item) => item.source === 'custom');
  const setCustom = (next: ChecklistItem[]) => onChange([...rules, ...next]);
  const add = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setCustom([...custom, { id: `custom:${newId()}`, text: trimmed.slice(0, 300), source: 'custom', rulePath: null }]);
    setText('');
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">From the rules</h3>
        {rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add rules above: each becomes an item here.</p>
        ) : (
          <ol className="flex flex-col gap-1.5" aria-label="Checklist from the rules">
            {rules.map((item) => (
              <li key={item.id} className="flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
                <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded-sm border" />
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Your own items</h3>
        {custom.length > 0 && (
          <ol className="flex flex-col gap-1.5" aria-label="Your own checklist items">
            {custom.map((item, index) => (
              <li key={item.id} className="flex items-center gap-2">
                <Input
                  aria-label={`Checklist item ${rules.length + index + 1}`}
                  value={item.text}
                  maxLength={300}
                  onChange={(event) =>
                    setCustom(
                      custom.map((other) => (other.id === item.id ? { ...other, text: event.target.value } : other)),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move “${item.text}” up`}
                  disabled={index === 0}
                  onClick={() => {
                    const next = [...custom];
                    [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                    setCustom(next);
                  }}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move “${item.text}” down`}
                  disabled={index === custom.length - 1}
                  onClick={() => {
                    const next = [...custom];
                    [next[index + 1], next[index]] = [next[index]!, next[index + 1]!];
                    setCustom(next);
                  }}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove “${item.text}”`}
                  onClick={() => setCustom(custom.filter((other) => other.id !== item.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ol>
        )}
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <div className="flex min-w-60 flex-1 flex-col gap-1.5">
            <Label htmlFor={`${id}-new`}>New item</Label>
            <Input
              id={`${id}-new`}
              value={text}
              maxLength={300}
              onChange={(event) => setText(event.target.value)}
              placeholder="e.g. I have slept and I am not trading to win back a loss"
            />
          </div>
          <Button type="submit" variant="outline" disabled={!text.trim()}>
            <Plus aria-hidden />
            Add the item
          </Button>
        </form>
      </div>
    </div>
  );
}

export function ExamplesEditor({
  examples,
  onChange: change,
  conceptTitle,
  entries,
  timeZone,
}: {
  examples: readonly PlaybookExampleRef[];
  onChange: (examples: PlaybookExampleRef[]) => void;
  conceptTitle: (id: string) => string;
  /** Journal entries that could be added (closed ones, newest first). */
  entries: readonly JournalEntryRecord[];
  timeZone: string;
}) {
  const id = useId();
  const onChange = (next: PlaybookExampleRef[]) => {
    carryKeys(examples, next);
    change(next);
  };
  const linked = new Set(examples.flatMap((example) => (example.entryId ? [example.entryId] : [])));
  const candidates = entries.filter((entry) => !linked.has(entry.id)).slice(0, 60);
  const entryLabel = (entry: JournalEntryRecord) =>
    `${entry.direction === 'long' ? 'Long' : 'Short'} ${entry.instrument} · ${formatInZone(entry.openedAt, timeZone, 'd MMM yyyy')}`;
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return (
    <div className="flex flex-col gap-3">
      {examples.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          No examples yet. Add a journal trade below, a scanned market from the playbook’s page, or any example chart
          with “Add to a playbook” on a concept’s Examples tab.
        </p>
      ) : (
        <ol className="flex flex-col gap-2" aria-label="Examples">
          {examples.map((example, index) => {
            const entry = example.entryId ? byId.get(example.entryId) : undefined;
            const title =
              example.type === 'scenario' && example.scenario
                ? `${example.conceptId ? conceptTitle(example.conceptId) : example.scenario.recipeId} · ${
                    example.scenario.archetype ? ARCHETYPE_LABELS[example.scenario.archetype] : ''
                  } · ${example.scenario.condition ? CONDITION_LABELS[example.scenario.condition] : ''}`
                : entry
                  ? entryLabel(entry)
                  : 'A journal entry no longer in the journal';
            const link =
              example.type === 'scenario' && example.scenario && example.conceptId
                ? exampleHref(example.conceptId, example.scenario)
                : example.entryId
                  ? href('journalEntry', undefined, { id: example.entryId })
                  : null;
            return (
              <li key={stableKey(example)} className="flex flex-col gap-2 rounded-lg border p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Badge variant="muted">{example.type === 'scenario' ? 'Example chart' : 'Journal'}</Badge>
                    {title}
                  </span>
                  <span className="flex items-center gap-1">
                    {link && (
                      <Button asChild variant="ghost" size="sm">
                        <Link href={link as Route}>
                          <ExternalLink aria-hidden />
                          Open
                        </Link>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove example ${index + 1}`}
                      onClick={() => onChange(examples.filter((_, position) => position !== index))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </span>
                </div>
                <Input
                  aria-label={`Caption of example ${index + 1}`}
                  value={example.caption}
                  maxLength={200}
                  placeholder="What this example shows"
                  onChange={(event) =>
                    onChange(
                      examples.map((other, position) =>
                        position === index ? { ...other, caption: event.target.value } : other,
                      ),
                    )
                  }
                />
              </li>
            );
          })}
        </ol>
      )}
      {candidates.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-entry`}>Add a trade from your journal</Label>
          <Select
            value=""
            onValueChange={(entryId) =>
              onChange([
                ...examples,
                { type: 'journal-entry', scenario: null, conceptId: null, entryId, caption: '', addedAt: Date.now() },
              ])
            }
          >
            <SelectTrigger id={`${id}-entry`} className="w-full max-w-md">
              <SelectValue placeholder="Choose a trade…" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entryLabel(entry)}
                  {entry.outcome.rMultiple !== null
                    ? ` · ${entry.outcome.rMultiple >= 0 ? '+' : '−'}${Math.abs(entry.outcome.rMultiple).toFixed(2)} R`
                    : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}

export function ValidationPanel({ issues }: { issues: readonly ValidationIssue[] }) {
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  return (
    <section aria-labelledby="validation-title" className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <h2 id="validation-title" className="text-sm font-semibold">
        Checks
      </h2>
      {issues.length === 0 ? (
        <p className="text-sm text-bull">No problems: the playbook can be saved as a version.</p>
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          {errors.length > 0
            ? `${errors.length} ${errors.length === 1 ? 'error' : 'errors'} to fix before saving a version`
            : 'Nothing blocks saving a version'}
          {warnings.length > 0 ? `; ${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}` : ''}.
        </p>
      )}
      <ul className="flex flex-col gap-1.5" aria-label="Problems found">
        {[...errors, ...warnings].map((issue) => (
          <li key={stableKey(issue)} className="flex items-start gap-2 text-sm">
            {issue.severity === 'error' ? (
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
            ) : (
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            )}
            <span>
              <a href={`#section-${issue.section}`} className="font-medium underline-offset-4 hover:underline">
                {SECTION_LABELS[issue.section]}
              </a>
              <span className="sr-only">{issue.severity === 'error' ? ' (error)' : ' (warning)'}</span>: {issue.message}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function VersionHistory({
  versions,
  playbookId,
  current,
  timeZone,
  onRestore,
}: {
  versions: readonly PlaybookVersionRecord[];
  playbookId: string;
  current: number;
  timeZone: string;
  onRestore: (version: PlaybookVersionRecord) => void;
}) {
  if (versions.length === 0)
    return <p className="text-sm text-muted-foreground">No version saved yet: the playbook is a draft.</p>;
  return (
    <ol className="flex flex-col gap-2" aria-label="Versions">
      {[...versions].reverse().map((version) => (
        <li
          key={version.id}
          className={cn(
            'flex flex-col gap-1 rounded-lg border p-3',
            version.version === current && 'border-primary/50',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">
              Version {version.version}
              {version.version === current && <Badge className="ml-2">Current</Badge>}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatInZone(version.createdAt, timeZone, 'd MMM yyyy, HH:mm')}
            </span>
          </div>
          {version.changelog && <p className="text-sm text-muted-foreground">{version.changelog}</p>}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href={href('playbookView', undefined, { id: playbookId, version: String(version.version) })}>
                <ExternalLink aria-hidden />
                View
              </Link>
            </Button>
            {version.version !== current && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onRestore(version)}>
                <RotateCcw aria-hidden />
                Restore into the draft
              </Button>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
