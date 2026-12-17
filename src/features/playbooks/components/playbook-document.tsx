'use client';

/**
 * A playbook version in words: its rules section by section, the entry, risk, targets and management, the checklist
 * and the examples. The playbook page and the print view both show it.
 */

import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ARCHETYPE_LABELS, CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { JournalEntryRecord } from '@/db/records';
import {
  describeEntry,
  describeManagement,
  describeRisk,
  describeRuleLines,
  describeStop,
  describeTargets,
  RULE_SECTION_LABELS,
  type ConceptTitle,
} from '@/engines/playbook/describe';
import { leavesOf } from '@/engines/playbook/tree';
import type { PlaybookDefinition, PlaybookRule } from '@/engines/playbook/types';
import { formatR } from '@/lib/format';
import { formatInZone } from '@/lib/time';
import { cn } from '@/lib/cn';
import { stableKey } from '@/lib/stable-keys';
import { exampleHref } from './builder-panels';

const RULE_ORDER = ['context', 'time', 'liquidity', 'trigger'] as const;

function RuleLines({ tree, conceptTitle, empty }: { tree: PlaybookRule; conceptTitle: ConceptTitle; empty: string }) {
  const lines = describeRuleLines(tree, conceptTitle);
  if (lines.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
      {lines.map((line) => (
        <li key={line.path}>{line.text}</li>
      ))}
    </ul>
  );
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-2 break-inside-avoid', className)} aria-label={title}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function PlaybookRules({
  definition,
  conceptTitle,
}: {
  definition: PlaybookDefinition;
  conceptTitle: ConceptTitle;
}) {
  const cancels = leavesOf(definition.invalidation);
  return (
    <div className="grid gap-5 md:grid-cols-2 print:grid-cols-2">
      {RULE_ORDER.map((section) => (
        <Block key={section} title={RULE_SECTION_LABELS[section]}>
          <RuleLines tree={definition[section]} conceptTitle={conceptTitle} empty="No rule: anything qualifies." />
        </Block>
      ))}
      <Block title="Entry">
        <p className="text-sm">{describeEntry(definition)}</p>
        <RuleLines tree={definition.entry.rule} conceptTitle={conceptTitle} empty="No further entry rule." />
      </Block>
      <Block title="Risk">
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>{describeStop(definition.risk.stop)}</li>
          {describeRisk(definition).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Block>
      <Block title="Targets and management">
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>{describeTargets(definition.targets)}</li>
          {definition.management.map((rule) => (
            <li key={stableKey(rule)}>{describeManagement(rule)}</li>
          ))}
          {definition.management.length === 0 && <li>No management: the trade runs to its stop or targets.</li>}
        </ul>
      </Block>
      <Block title="Invalidation">
        {cancels.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing cancels the setup once its rules hold.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {definition.invalidation.op === 'all' && cancels.length > 1
                ? 'The setup is cancelled when all of these hold:'
                : 'The setup is cancelled when any of these holds:'}
            </p>
            <RuleLines tree={definition.invalidation} conceptTitle={conceptTitle} empty="" />
          </>
        )}
      </Block>
    </div>
  );
}

export function PlaybookChecklist({ definition }: { definition: PlaybookDefinition }) {
  if (definition.checklist.length === 0) return <p className="text-sm text-muted-foreground">No checklist items.</p>;
  return (
    <ol className="flex flex-col gap-1.5" aria-label="Checklist">
      {definition.checklist.map((item) => (
        <li key={item.id} className="flex items-start gap-2 text-sm break-inside-avoid">
          <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded-sm border border-foreground/40" />
          <span>
            {item.text}
            {item.source === 'custom' && <span className="sr-only"> (your own item)</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function PlaybookExamples({
  definition,
  conceptTitle,
  entries,
  timeZone,
}: {
  definition: PlaybookDefinition;
  conceptTitle: ConceptTitle;
  entries: readonly JournalEntryRecord[];
  timeZone: string;
}) {
  if (definition.examples.length === 0) return <p className="text-sm text-muted-foreground">No examples yet.</p>;
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return (
    <ul className="flex flex-col gap-2">
      {definition.examples.map((example) => {
        const entry = example.entryId ? byId.get(example.entryId) : undefined;
        const link =
          example.type === 'scenario' && example.scenario && example.conceptId
            ? exampleHref(example.conceptId, example.scenario)
            : entry
              ? href('journalEntry', undefined, { id: entry.id })
              : null;
        const title =
          example.type === 'scenario' && example.scenario
            ? [
                example.conceptId ? conceptTitle(example.conceptId) : example.scenario.recipeId,
                example.scenario.archetype ? ARCHETYPE_LABELS[example.scenario.archetype] : null,
                example.scenario.condition ? CONDITION_LABELS[example.scenario.condition] : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : entry
              ? `${entry.direction === 'long' ? 'Long' : 'Short'} ${entry.instrument} · ${formatInZone(entry.openedAt, timeZone, 'd MMM yyyy')}${
                  entry.outcome.rMultiple !== null ? ` · ${formatR(entry.outcome.rMultiple)}` : ''
                }`
              : 'A journal entry no longer in the journal';
        return (
          <li
            key={stableKey(example)}
            className="flex flex-col gap-0.5 rounded-md border px-3 py-2 text-sm break-inside-avoid"
          >
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant="muted">{example.type === 'scenario' ? 'Example chart' : 'Journal'}</Badge>
              {link ? (
                <Link href={link as Route} className="font-medium underline-offset-4 hover:underline">
                  {title}
                  <ExternalLink aria-hidden className="ml-1 inline size-3.5 print:hidden" />
                </Link>
              ) : (
                <span className="font-medium">{title}</span>
              )}
            </span>
            {example.caption && <span className="text-muted-foreground">{example.caption}</span>}
          </li>
        );
      })}
    </ul>
  );
}
