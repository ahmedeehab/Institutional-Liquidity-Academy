'use client';

/**
 * The flashcards page: one deck per library with its new, learning and due counts from the stored FSRS memory, a
 * review of everything due, and cram links that never change schedules.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { CardStateRecord } from '@/db/records';
import type { LibraryId } from '@/engines/core';
import { intervalLabel } from '@/engines/srs/scheduler';
import { useProfileStore } from '@/stores/profile-store';
import { libraryDeckId } from '../lib/decks';
import type { PracticePageData } from '../types';

interface DeckCounts {
  started: number;
  due: number;
  learning: number;
  nextDue: number | null;
}

const FAR_FUTURE = 8_640_000_000_000;

export function DeckList({ data }: { data: PracticePageData }) {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [counts, setCounts] = useState<Record<LibraryId, DeckCounts> | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!profileId) return;
    let alive = true;
    void getRepositories()
      .cards.due(profileId, FAR_FUTURE, null, 100_000)
      .then((states: CardStateRecord[]) => {
        if (!alive) return;
        const next = {} as Record<LibraryId, DeckCounts>;
        for (const library of data.libraries) {
          const own = states.filter((state) => state.deckId === libraryDeckId(library.id) && !state.suspended);
          const future = own.filter((state) => state.due > now).map((state) => state.due);
          next[library.id] = {
            started: own.length,
            due: own.filter((state) => state.due <= now && state.state === 'review').length,
            learning: own.filter((state) => state.due <= now && state.state !== 'review').length,
            nextDue: future.length > 0 ? Math.min(...future) : null,
          };
        }
        setCounts(next);
      })
      .catch(() => alive && setCounts(null));
    return () => {
      alive = false;
    };
  }, [data.libraries, now, profileId]);

  const totalCards = data.libraries.reduce((sum, library) => sum + library.cards, 0);
  const totalDue = counts ? Object.values(counts).reduce((sum, deck) => sum + deck.due + deck.learning, 0) : null;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Today&apos;s review</CardTitle>
          <CardDescription>
            {totalCards.toLocaleString('en-US')} cards, scheduled by FSRS: each card comes back just before you would
            forget it. New cards are introduced 15 a day, mixed across concepts.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button asChild>
            <Link href={href('flashcardReview', undefined, { deck: 'all' })}>
              {totalDue === null ? 'Start review' : totalDue > 0 ? `Review ${totalDue} due cards` : 'Learn new cards'}
            </Link>
          </Button>
          <span className="text-sm text-muted-foreground">
            {profileId ? 'Ratings are saved to this profile.' : 'Create a profile to keep your schedule.'}
          </span>
        </CardContent>
      </Card>

      <section aria-labelledby="decks" className="flex flex-col gap-3">
        <h2 id="decks" className="text-base font-semibold">
          Decks
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.libraries.map((library) => {
            const deck = counts?.[library.id];
            const fresh = deck ? Math.max(0, library.cards - deck.started) : library.cards;
            return (
              <li key={library.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-medium">{library.label}</h3>
                    <p className="text-xs text-muted-foreground">
                      {library.cards} cards · {library.concepts} concepts
                    </p>
                  </div>
                  {deck && deck.due + deck.learning > 0 ? (
                    <Badge>{deck.due + deck.learning} due</Badge>
                  ) : (
                    <Badge variant="outline">{fresh} new</Badge>
                  )}
                </div>
                <p className="numeric text-xs text-muted-foreground">
                  {deck
                    ? `${fresh} new · ${deck.learning} learning · ${deck.due} review${
                        deck.nextDue ? ` · next in ${intervalLabel(now, deck.nextDue)}` : ''
                      }`
                    : `${fresh} new`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link href={href('flashcardReview', undefined, { deck: `library:${library.id}` })}>Study</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={href('flashcardReview', undefined, { deck: `library:${library.id}`, cram: '1' })}>
                      Cram
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
