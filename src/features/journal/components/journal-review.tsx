'use client';

/**
 * A daily or weekly review (Blueprint §15.1 review workflow): the period's trades and figures, the entries still to
 * review, and a review note that starts from a template with the liquidity questions: which pool was targeted, was it
 * engineered, where was the trap.
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, ChevronLeft, ChevronRight, Flag, Save } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { StatTile } from '@/components/common/stat-tile';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import type { JournalEntryRecord, NoteRecord } from '@/db/records';
import {
  dailyTemplate,
  isoWeekOf,
  LIQUIDITY_PROMPTS,
  periodFigures,
  periodRange,
  reviewTitle,
  shiftDate,
  shiftWeek,
  weekDays,
  weeklyTemplate,
  type ReviewKey,
} from '@/engines/journal/review';
import { samplesOf } from '@/engines/journal/samples';
import { tagLabel } from '@/engines/journal/taxonomy';
import { dateInZone, MIN_SAMPLE } from '@/engines/statistics/analytics';
import { cn } from '@/lib/cn';
import { formatPercent, formatR } from '@/lib/format';
import { useNow } from '@/lib/hooks/use-now';
import { formatInZone } from '@/lib/time';
import { useJournalEntries, useJournalProfile, useTaxonomy } from '../hooks/use-journal';
import { entryResult, entryTitle, resultTone, TONE_TEXT } from '../lib/display';
import { REVIEW_STATUS_LABELS } from '../lib/labels';
import { loadReview, MAX_REVIEW, saveReview } from '../lib/reviews';
import { setReviewStatus } from '../lib/storage';
import { startOfDay } from '../lib/url';
import type { JournalPageData } from '../types';
import { NotesEditor } from './notes-editor';

function keyFrom(params: URLSearchParams, today: string): ReviewKey {
  const week = params.get('week');
  if (week && weekDays(week).length === 7) return { period: 'week', value: week };
  const day = params.get('day');
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)))
    return { period: 'day', value: day };
  return { period: 'day', value: today };
}

export function JournalReviewRoute({ data }: { data: JournalPageData }) {
  const params = useSearchParams();
  const profile = useJournalProfile();
  const today = dateInZone(useNow(), profile.timeZone);
  const key = keyFrom(new URLSearchParams(params.toString()), today);
  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="journal"
        title="Create a profile to keep a journal"
        description="Reviews are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (profile.status !== 'ready' || !profile.profileId)
    return <Skeleton className="h-96 w-full rounded-xl" aria-label="Loading the review" />;
  return (
    <JournalReview
      key={`${key.period}:${key.value}`}
      reviewKey={key}
      profileId={profile.profileId}
      timeZone={profile.timeZone}
      data={data}
    />
  );
}

function JournalReview({
  reviewKey,
  profileId,
  timeZone,
  data,
}: {
  reviewKey: ReviewKey;
  profileId: string;
  timeZone: string;
  data: JournalPageData;
}) {
  const router = useRouter();
  const entries = useJournalEntries(profileId);
  const taxonomy = useTaxonomy(data, profileId);
  const [note, setNote] = useState<NoteRecord | null | undefined>(undefined);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadReview(profileId, reviewKey)
      .then((record) => {
        if (cancelled) return;
        setNote(record);
        setBody(record?.body ?? '');
      })
      .catch((cause) => !cancelled && setError(dbErrorMessage(toDbError(cause).code)));
    return () => {
      cancelled = true;
    };
  }, [profileId, reviewKey]);

  const range = periodRange(reviewKey, (date) => startOfDay(date, timeZone));
  const inPeriod = useMemo(
    () =>
      (entries ?? []).filter((entry) => {
        const time = entry.closedAt ?? entry.openedAt;
        return time >= range.from && time < range.to;
      }),
    [entries, range.from, range.to],
  );
  const samples = useMemo(() => samplesOf(inPeriod, timeZone), [inPeriod, timeZone]);
  const figures = periodFigures(inPeriod, samples);
  const label = (id: string) => tagLabel(taxonomy, id);
  const template = () => (reviewKey.period === 'day' ? dailyTemplate(figures, label) : weeklyTemplate(figures, label));
  const go = (key: ReviewKey) => router.push(href('journalReview', undefined, { [key.period]: key.value }));
  const previous: ReviewKey =
    reviewKey.period === 'day'
      ? { period: 'day', value: shiftDate(reviewKey.value, -1) }
      : { period: 'week', value: shiftWeek(reviewKey.value, -1) };
  const next: ReviewKey =
    reviewKey.period === 'day'
      ? { period: 'day', value: shiftDate(reviewKey.value, 1) }
      : { period: 'week', value: shiftWeek(reviewKey.value, 1) };
  const dirty = note !== undefined && body !== (note?.body ?? '');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveReview(profileId, reviewKey, body, note ?? null);
      setNote(saved);
      setBody(saved?.body ?? '');
      toast.success(saved ? 'Review saved' : 'Review cleared');
    } catch (cause) {
      setError(dbErrorMessage(toDbError(cause).code));
    } finally {
      setSaving(false);
    }
  };

  const mark = async (entry: JournalEntryRecord, status: 'reviewed' | 'flagged') => {
    try {
      await setReviewStatus(profileId, entry, status);
    } catch (cause) {
      toast.error(dbErrorMessage(toDbError(cause).code));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="entry"
        eyebrow={reviewKey.period === 'day' ? 'Daily review' : 'Weekly review'}
        title={reviewTitle(reviewKey)}
        description="Look back at the period's trades: what the liquidity did, and what you did with it."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              value={reviewKey.period}
              onValueChange={(value) => {
                if (value === 'week' && reviewKey.period === 'day')
                  go({ period: 'week', value: isoWeekOf(reviewKey.value) });
                if (value === 'day' && reviewKey.period === 'week')
                  go({ period: 'day', value: weekDays(reviewKey.value)[0]! });
              }}
              aria-label="Review period"
              className="gap-0"
            >
              <ToggleGroupItem value="day" variant="outline" className="h-8 px-3 text-xs">
                Day
              </ToggleGroupItem>
              <ToggleGroupItem value="week" variant="outline" className="h-8 px-3 text-xs">
                Week
              </ToggleGroupItem>
            </ToggleGroup>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous period"
              onClick={() => go(previous)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-sm" aria-label="Next period" onClick={() => go(next)}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
        }
      />

      <section aria-label="The period in numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Entries"
          value={String(figures.entries)}
          caption={`${figures.closed} closed with a result`}
          tone="neutral"
        />
        <StatTile
          label="Net result"
          value={figures.closed > 0 ? formatR(figures.netR) : '—'}
          caption={figures.closed > 0 ? `n = ${figures.closed}` : null}
          tone={figures.netR > 0 ? 'positive' : figures.netR < 0 ? 'negative' : 'neutral'}
        />
        <StatTile
          label="Win rate"
          value={
            figures.closed >= MIN_SAMPLE && figures.winRate !== null ? formatPercent(figures.winRate * 100, 0) : '—'
          }
          caption={
            figures.closed >= MIN_SAMPLE ? `n = ${figures.closed}` : `${figures.closed} of ${MIN_SAMPLE} trades needed`
          }
          tone="neutral"
        />
        <StatTile
          label="To review"
          value={String(figures.unreviewed)}
          caption={
            figures.mistakes.length > 0 ? `top mistake: ${label(figures.mistakes[0]!.tag)}` : 'no mistakes tagged'
          }
          tone={figures.unreviewed > 0 ? 'negative' : 'neutral'}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <section aria-labelledby="review-entries" className="flex flex-col gap-2">
          <h2 id="review-entries" className="text-lg font-semibold">
            Trades
          </h2>
          {entries === undefined ? (
            <Skeleton className="h-32 w-full" />
          ) : inPeriod.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No entries {reviewKey.period === 'day' ? 'on this day' : 'this week'}.{' '}
              <Link
                href={href('journalEntry', undefined, {
                  id: 'new',
                  date: reviewKey.period === 'day' ? reviewKey.value : weekDays(reviewKey.value)[0],
                })}
                className="text-primary underline-offset-4 hover:underline"
              >
                Add one
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border">
              {inPeriod.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div className="flex min-w-0 flex-col">
                    <Link
                      href={href('journalEntry', undefined, { id: entry.id })}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {entryTitle(entry)}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {formatInZone(entry.openedAt, timeZone, reviewKey.period === 'day' ? 'HH:mm' : 'EEE HH:mm')} ·{' '}
                      {REVIEW_STATUS_LABELS[entry.review.status]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={cn('numeric font-medium', TONE_TEXT[resultTone(entry.outcome.rMultiple)])}>
                      {entryResult(entry)}
                    </span>
                    {entry.status === 'closed' && entry.review.status === 'unreviewed' && (
                      <>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          aria-label={`Mark ${entryTitle(entry)} reviewed`}
                          onClick={() => void mark(entry, 'reviewed')}
                        >
                          <Check aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          aria-label={`Flag ${entryTitle(entry)}`}
                          onClick={() => void mark(entry, 'flagged')}
                        >
                          <Flag aria-hidden />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <aside className="mt-2 rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="mb-1 font-medium">Ask of every trade</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {LIQUIDITY_PROMPTS.map((prompt) => (
                <li key={prompt}>{prompt}</li>
              ))}
            </ul>
          </aside>
        </section>

        <section aria-labelledby="review-note" className="flex flex-col gap-2">
          <h2 id="review-note" className="text-lg font-semibold">
            {reviewKey.period === 'day' ? 'Daily review' : 'Weekly review'}
          </h2>
          {note === undefined ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <NotesEditor
              id="review-body"
              label={reviewKey.period === 'day' ? 'Daily review' : 'Weekly review'}
              value={body}
              onChange={setBody}
              rows={18}
              maxLength={MAX_REVIEW}
              placeholder="Write your review, or start from the template."
              actions={
                body.trim() === '' ? (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setBody(template())}>
                    Start from the template
                  </Button>
                ) : null
              }
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <span className="mr-auto text-xs text-muted-foreground" aria-live="polite">
              {saving
                ? 'Saving…'
                : dirty
                  ? 'Unsaved changes'
                  : note
                    ? `Saved ${formatInZone(note.updatedAt, timeZone, 'd MMM HH:mm')}`
                    : ''}
            </span>
            <Button type="button" onClick={() => void save()} disabled={saving || !dirty}>
              <Save aria-hidden />
              Save review
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
