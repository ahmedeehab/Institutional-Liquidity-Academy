'use client';

/** A–Z glossary with instant filtering over terms, aliases and abbreviations; the search lives in the URL (?q=). */

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { SearchField } from '@/components/common/search-field';
import { href } from '@/config/route-utils';
import { useQuerySync } from '@/lib/hooks/use-query-sync';

export interface GlossaryEntry {
  id: string;
  term: string;
  abbreviation: string | null;
  aliases: string[];
  /** First sentence of the definition, plain text. */
  teaser: string;
}

export function GlossaryIndex({ entries }: { entries: GlossaryEntry[] }) {
  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim().toLowerCase());
  useQuerySync({ q: text.trim() }, (params) => setText(params.get('q') ?? ''));
  const groups = useMemo(() => {
    const filtered = entries.filter(
      (entry) =>
        !query ||
        [entry.term, entry.abbreviation ?? '', ...entry.aliases, entry.teaser].some((value) =>
          value.toLowerCase().includes(query),
        ),
    );
    const byLetter = new Map<string, GlossaryEntry[]>();
    for (const entry of filtered) {
      const letter = /[a-z]/i.test(entry.term[0] ?? '') ? entry.term[0]!.toUpperCase() : '#';
      byLetter.set(letter, [...(byLetter.get(letter) ?? []), entry]);
    }
    return [...byLetter].sort(([a], [b]) => a.localeCompare(b));
  }, [entries, query]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField
          value={text}
          onChange={setText}
          placeholder="Search terms, abbreviations and aliases"
          label="Search the glossary"
        />
        <nav aria-label="Letters" className="flex flex-wrap gap-1 text-xs">
          {groups.map(([letter]) => (
            <a
              key={letter}
              href={`#letter-${letter}`}
              className="flex size-7 items-center justify-center rounded-md border bg-card hover:border-primary/50"
            >
              {letter}
            </a>
          ))}
        </nav>
      </div>
      {groups.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No term matches “{text}”.
        </p>
      )}
      {groups.map(([letter, items]) => (
        <section key={letter} id={`letter-${letter}`} aria-label={letter} className="scroll-mt-20">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{letter}</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {items.map((entry) => (
              <li key={entry.id}>
                <Link
                  href={href('term', { term: entry.id })}
                  className="flex h-full flex-col gap-1 rounded-lg border bg-card p-3 hover:border-primary/50"
                >
                  <span className="text-sm font-medium">
                    {entry.term}
                    {entry.abbreviation && (
                      <span className="ml-1.5 text-xs text-muted-foreground">({entry.abbreviation})</span>
                    )}
                  </span>
                  <span className="line-clamp-2 text-sm text-muted-foreground">{entry.teaser}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
