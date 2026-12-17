'use client';

/**
 * Search: concepts, lessons, glossary terms, comparisons, market conditions, labs and pages from the library, plus
 * the learner's journal entries and playbooks, all searched in the browser (offline once loaded). The query lives in
 * the URL (`?q=`), so a search can be shared or bookmarked.
 */

import { useEffect, useMemo, useState } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { loadSearchChunk } from '@/content-runtime/chunks';
import { getRepositories } from '@/db/client';
import type { ProfileId } from '@/engines/core';
import { buildSearchIndex, runSearch, type SearchDoc, type SearchIndex } from '@/engines/search/search';
import { cn } from '@/lib/cn';
import { useProfileStore } from '@/stores/profile-store';

const TYPE_LABELS: Record<string, string> = {
  concept: 'Concepts',
  lesson: 'Lessons',
  term: 'Glossary',
  comparison: 'Comparisons',
  condition: 'Market conditions',
  lab: 'Labs',
  page: 'Pages',
  'journal-entry': 'Your journal',
  playbook: 'Your playbooks',
};
const TYPE_ORDER = Object.keys(TYPE_LABELS);

async function userDocs(profileId: ProfileId): Promise<SearchDoc[]> {
  const repos = getRepositories();
  const [entries, playbooks] = await Promise.all([
    repos.journal.listAll(profileId).catch(() => []),
    repos.playbooks.list(profileId).catch(() => []),
  ]);
  return [
    ...entries.map((entry): SearchDoc => ({
      id: `journal:${entry.id}`,
      type: 'journal-entry',
      title: `${entry.instrument} ${entry.direction} · ${new Date(entry.openedAt).toLocaleDateString()}`,
      aliases: entry.tags,
      summary: entry.notes.slice(0, 280),
      keywords: [...entry.conceptIds, ...entry.mistakes, entry.classification ?? '', entry.kind],
      href: href('journalEntry', undefined, { id: entry.id }),
    })),
    ...playbooks.map((playbook): SearchDoc => ({
      id: `playbook:${playbook.id}`,
      type: 'playbook',
      title: playbook.name,
      aliases: [],
      summary: 'Your playbook',
      keywords: [],
      href: href('playbookView', undefined, { id: playbook.id }),
    })),
  ];
}

export function SearchPage({ searchUrl }: { searchUrl: string | null }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const [type, setType] = useState<string | null>(null);
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));

  useEffect(() => {
    if (!searchUrl) return;
    let alive = true;
    void (async () => {
      const chunk = await loadSearchChunk(searchUrl);
      const mine = profileId ? await userDocs(profileId).catch(() => []) : [];
      if (alive) setIndex(buildSearchIndex([...chunk.entries, ...mine]));
    })().catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [profileId, searchUrl]);

  // Keep the URL in step with the query, without adding history entries.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim();
      if ((params.get('q') ?? '') === next) return;
      router.replace((next ? `${pathname}?q=${encodeURIComponent(next)}` : pathname) as Route, { scroll: false });
    }, 250);
    return () => clearTimeout(timer);
  }, [params, pathname, router, text]);

  const failed = loadFailed || !searchUrl;
  const matches = useMemo(() => (index ? runSearch(index, text, { limit: 120 }) : []), [index, text]);
  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const match of matches) out.set(match.doc.type, (out.get(match.doc.type) ?? 0) + 1);
    return out;
  }, [matches]);
  const shown = type ? matches.filter((match) => match.doc.type === type) : matches;
  const groups = TYPE_ORDER.map((name) => ({ name, items: shown.filter((match) => match.doc.type === name) })).filter(
    (group) => group.items.length > 0,
  );

  return (
    <div className="flex flex-col gap-4">
      <label htmlFor="search-input" className="sr-only">
        Search the academy
      </label>
      <Input
        id="search-input"
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search concepts, lessons, terms, your journal…"
        autoComplete="off"
        className="h-11 text-base"
      />
      {failed ? (
        <p className="text-sm text-destructive">The search index could not be loaded. Reload the page to try again.</p>
      ) : !index ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : text.trim() === '' ? (
        <p className="text-sm text-muted-foreground">
          {index.docs.size.toLocaleString('en-US')} items searchable offline: every concept, lesson, glossary term,
          comparison and market condition{profileId ? ', and your journal and playbooks' : ''}.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
            <button
              type="button"
              onClick={() => setType(null)}
              aria-pressed={type === null}
              className={cn('rounded-full border px-3 py-1 text-xs', type === null && 'border-primary bg-primary/10')}
            >
              All {matches.length}
            </button>
            {TYPE_ORDER.filter((name) => counts.has(name)).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setType(type === name ? null : name)}
                aria-pressed={type === name}
                className={cn('rounded-full border px-3 py-1 text-xs', type === name && 'border-primary bg-primary/10')}
              >
                {TYPE_LABELS[name]} {counts.get(name)}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            {matches.length} results
          </p>
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing matches “{text.trim()}”. Try a shorter or different word.
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.name} aria-labelledby={`results-${group.name}`} className="flex flex-col gap-2">
                <h2 id={`results-${group.name}`} className="text-sm font-semibold">
                  {TYPE_LABELS[group.name]}
                </h2>
                <ul className="flex flex-col divide-y rounded-lg border">
                  {group.items.map(({ doc }) => (
                    <li key={doc.id}>
                      <Link
                        href={doc.href as Route}
                        className="flex flex-col gap-0.5 px-3 py-2.5 text-sm hover:bg-muted/50"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          {doc.title}
                          {doc.aliases.length > 0 ? (
                            <Badge variant="outline" className="text-[10px] font-normal">
                              {doc.aliases.slice(0, 2).join(', ')}
                            </Badge>
                          ) : null}
                        </span>
                        {doc.summary ? <span className="line-clamp-2 text-muted-foreground">{doc.summary}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
