'use client';

/** Every generation, revision, restore, import and export across the library, newest first, by day. */

import { useState } from 'react';
import Link from 'next/link';
import { Download, FilePlus2, History, Share2 } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import type { ArtifactExportRecord, ArtifactHistoryEntry, ArtifactRecord } from '@/db/records';
import { TEMPLATES } from '@/engines/artifacts/catalog';
import { formatDateTime, formatDay, isoDay } from '@/engines/artifacts/dates';
import { useArtifactProfile } from '../hooks/use-artifact-profile';
import { useArtifacts, useExports } from '../hooks/use-artifacts';

type Event =
  | { kind: 'revision'; at: number; artifact: ArtifactRecord; entry: ArtifactHistoryEntry }
  | { kind: 'export'; at: number; artifact: ArtifactRecord | null; entry: ArtifactExportRecord };

type Filter = 'all' | 'revision' | 'export';

const FORMAT_NAMES: Record<string, string> = {
  pdf: 'PDF',
  html: 'HTML',
  markdown: 'Markdown',
  csv: 'CSV',
  json: 'package',
  zip: 'ZIP',
};

export function ArtifactHistory() {
  const profile = useArtifactProfile();
  const artifacts = useArtifacts(profile.profileId);
  const exports = useExports(profile.profileId, 1000);
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(100);

  if (profile.status === 'loading' || artifacts === undefined || exports === undefined)
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  const byId = new Map(artifacts.map((record) => [record.id, record]));
  const events: Event[] = [
    ...artifacts.flatMap((artifact) =>
      artifact.history.map((entry): Event => ({ kind: 'revision', at: entry.createdAt, artifact, entry })),
    ),
    ...exports.map((entry): Event => ({
      kind: 'export',
      at: entry.createdAt,
      artifact: byId.get(entry.artifactId) ?? null,
      entry,
    })),
  ]
    .filter((event) => filter === 'all' || event.kind === filter)
    .sort((a, b) => b.at - a.at);
  if (events.length === 0 && filter === 'all')
    return (
      <EmptyState
        icon="history"
        title="Nothing yet"
        description="Generations, revisions, imports and exports appear here as they happen."
        action={{ label: 'Browse templates', href: href('artifactTemplates') }}
      />
    );
  const days = new Map<string, Event[]>();
  for (const event of events.slice(0, limit)) {
    const day = isoDay(event.at, profile.zone);
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Show">
        {(
          [
            ['all', 'Everything'],
            ['revision', 'Generations and revisions'],
            ['export', 'Exports'],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            role="radio"
            aria-checked={filter === value}
            variant={filter === value ? 'default' : 'outline'}
            onClick={() => setFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {[...days.entries()].map(([day, items]) => (
        <section key={day} aria-label={day} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{formatDay(items[0]!.at, profile.zone)}</h2>
          <ol className="flex flex-col gap-2">
            {items.map((event) => (
              <li
                key={`${event.kind}:${event.kind === 'revision' ? `${event.artifact.id}:${event.entry.revision}` : event.entry.id}`}
                className="flex items-start gap-3 rounded-md border px-3 py-2 text-sm"
              >
                <span className="mt-0.5 text-muted-foreground" aria-hidden>
                  {event.kind === 'revision' ? (
                    event.entry.revision === 1 ? (
                      <FilePlus2 className="size-4" />
                    ) : (
                      <History className="size-4" />
                    )
                  ) : event.entry.method === 'share' ? (
                    <Share2 className="size-4" />
                  ) : (
                    <Download className="size-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  {event.kind === 'revision' ? (
                    <>
                      <p>
                        <span className="font-medium">{event.entry.note}</span>:{' '}
                        <Link
                          className="hover:text-primary hover:underline"
                          href={href('artifactView', undefined, {
                            id: event.artifact.id,
                            revision: String(event.entry.revision),
                          })}
                        >
                          {event.entry.title}
                        </Link>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {TEMPLATES[event.artifact.templateId].label} · revision {event.entry.revision} ·{' '}
                        {event.entry.words.toLocaleString('en-US')} words · {formatDateTime(event.at, profile.zone)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        <span className="font-medium">
                          {event.entry.method === 'share'
                            ? 'Shared'
                            : event.entry.method === 'copy'
                              ? 'Copied'
                              : 'Exported'}
                        </span>{' '}
                        {FORMAT_NAMES[event.entry.format] ?? event.entry.format}:{' '}
                        {event.artifact ? (
                          <Link
                            className="hover:text-primary hover:underline"
                            href={href('artifactView', undefined, { id: event.artifact.id })}
                          >
                            {event.entry.fileName}
                          </Link>
                        ) : (
                          <span>{event.entry.fileName} (deleted)</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        revision {event.entry.revision} · {formatDateTime(event.at, profile.zone)}
                      </p>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {events.length > limit ? (
        <Button variant="outline" onClick={() => setLimit((value) => value + 100)}>
          Show more
        </Button>
      ) : null}
    </div>
  );
}
