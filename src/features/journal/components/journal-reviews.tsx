'use client';

/** The journal's reviews tab: today's and this week's reviews, the entries waiting for one, and past reviews. */

import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { CalendarDays, CalendarRange, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { JournalEntryRecord, NoteRecord } from '@/db/records';
import { isoWeekOf, parseReviewOwnerId, reviewTitle } from '@/engines/journal/review';
import { dateInZone } from '@/engines/statistics/analytics';
import { useNow } from '@/lib/hooks/use-now';
import { markdownToText } from '@/lib/markdown';
import { formatInZone } from '@/lib/time';

export function JournalReviews({
  profileId,
  entries,
  timeZone,
}: {
  profileId: string;
  entries: readonly JournalEntryRecord[];
  timeZone: string;
}) {
  const notes = useLiveQuery(
    () => getRepositories().notes.ofType(profileId, 'journal-review'),
    [profileId],
    undefined as NoteRecord[] | undefined,
  );
  const today = dateInZone(useNow(), timeZone);
  const week = isoWeekOf(today);
  const toReview = entries.filter((entry) => entry.status === 'closed' && entry.review.status === 'unreviewed').length;
  const reviews = (notes ?? [])
    .map((note) => ({ note, key: parseReviewOwnerId(note.ownerId) }))
    .filter(
      (item): item is { note: NoteRecord; key: NonNullable<ReturnType<typeof parseReviewOwnerId>> } =>
        item.key !== null,
    )
    .sort((a, b) =>
      a.key.value < b.key.value ? 1 : a.key.value > b.key.value ? -1 : a.key.period === 'week' ? -1 : 1,
    );

  return (
    <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
      <h2 id="reviews-title" className="sr-only">
        Reviews
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
          <Link href={href('journalReview', undefined, { day: today })}>
            <CalendarDays className="size-5 text-primary" aria-hidden />
            <span className="flex flex-col">
              <span className="font-medium">Review today</span>
              <span className="text-xs font-normal text-muted-foreground">
                The day’s trades and the liquidity questions
              </span>
            </span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
          <Link href={href('journalReview', undefined, { week })}>
            <CalendarRange className="size-5 text-primary" aria-hidden />
            <span className="flex flex-col">
              <span className="font-medium">Review this week</span>
              <span className="text-xs font-normal text-muted-foreground">Patterns, costs and next week’s focus</span>
            </span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
          <Link href={href('journal', undefined, { status: 'closed', review: 'unreviewed' })}>
            <ListChecks className="size-5 text-primary" aria-hidden />
            <span className="flex flex-col">
              <span className="font-medium">
                {toReview} {toReview === 1 ? 'entry' : 'entries'} to review
              </span>
              <span className="text-xs font-normal text-muted-foreground">Closed trades not looked back at yet</span>
            </span>
          </Link>
        </Button>
      </div>

      <h3 className="text-base font-semibold">Past reviews</h3>
      {notes === undefined ? (
        <Skeleton className="h-24 w-full" />
      ) : reviews.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No reviews yet. A daily review takes five minutes: start with today.
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {reviews.map(({ note, key }) => (
            <li key={note.id}>
              <Link
                href={href('journalReview', undefined, { [key.period]: key.value })}
                className="flex flex-col gap-0.5 p-3 hover:bg-accent/40"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{reviewTitle(key)}</span>
                  <span className="text-xs text-muted-foreground">
                    {key.period === 'day' ? 'Daily' : 'Weekly'} · edited{' '}
                    {formatInZone(note.updatedAt, timeZone, 'd MMM')}
                  </span>
                </span>
                <span className="line-clamp-2 text-sm text-muted-foreground">{markdownToText(note.body, 220)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
