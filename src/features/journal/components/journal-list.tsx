'use client';

/**
 * The entries (Blueprint §5 JournalTable, §21): a virtualized table on tablets and desktops, cards on phones. Only the
 * rows on screen are in the page, so a journal of thousands of entries scrolls as one of twenty. A row opens the
 * entry: in the side drawer on a desktop, in the editor elsewhere.
 */

import { useWindowVirtualizer } from '@tanstack/react-virtual';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TRADE_KIND_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { JournalEntryRecord } from '@/db/records';
import { sessionOf } from '@/engines/journal/derive';
import { splitTags, tagLabel, type Taxonomy } from '@/engines/journal/taxonomy';
import { cn } from '@/lib/cn';
import { entryDate, entryMoney, entryResult, entryTitle, entryWhen, resultTone, TONE_TEXT } from '../lib/display';
import { REVIEW_STATUS_LABELS } from '../lib/labels';

function useScrollMargin<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      if (ref.current) setMargin(ref.current.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return { ref, margin };
}

function ReviewBadge({ status }: { status: JournalEntryRecord['review']['status'] }) {
  return (
    <Badge
      variant={status === 'flagged' ? 'destructive' : status === 'reviewed' ? 'secondary' : 'outline'}
      className="text-[0.7rem] font-normal"
    >
      {REVIEW_STATUS_LABELS[status]}
    </Badge>
  );
}

function setupOf(entry: JournalEntryRecord, taxonomy: Taxonomy): string | null {
  const { setups, other } = splitTags(taxonomy, entry.tags);
  const first = setups[0] ?? other[0];
  return first ? tagLabel(taxonomy, first) : null;
}

export interface JournalListProps {
  entries: readonly JournalEntryRecord[];
  taxonomy: Taxonomy;
  timeZone: string;
  layout: 'cards' | 'table';
  selectedId: string | null;
  /** Desktop: opens the drawer. Without it, rows link to the editor. */
  onSelect?: (entry: JournalEntryRecord) => void;
}

export function JournalList(props: JournalListProps) {
  return props.layout === 'cards' ? <EntryCards {...props} /> : <EntryTable {...props} />;
}

function EntryCards({ entries, taxonomy, timeZone }: JournalListProps) {
  const { ref, margin } = useScrollMargin<HTMLUListElement>();
  const virtualizer = useWindowVirtualizer({
    count: entries.length,
    estimateSize: () => 112,
    overscan: 6,
    scrollMargin: margin,
    gap: 8,
  });
  return (
    <ul ref={ref} aria-label="Journal entries" className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => {
        const entry = entries[item.index]!;
        const tone = resultTone(entry.outcome.rMultiple);
        const setup = setupOf(entry, taxonomy);
        return (
          <li
            key={entry.id}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="absolute inset-x-0 top-0"
            style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
          >
            <Link
              href={href('journalEntry', undefined, { id: entry.id })}
              className="flex flex-col gap-1.5 rounded-lg border bg-card p-3 hover:border-primary"
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{entryTitle(entry)}</span>
                <span className={cn('numeric text-base font-semibold', TONE_TEXT[tone])}>{entryResult(entry)}</span>
              </span>
              <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{entryWhen(entry, timeZone)}</span>
                <span className="numeric">{entryMoney(entry)}</span>
              </span>
              <span className="flex flex-wrap items-center gap-1">
                <ReviewBadge status={entry.review.status} />
                <Badge variant="outline" className="text-[0.7rem] font-normal">
                  {TRADE_KIND_LABELS[entry.kind]}
                </Badge>
                <Badge variant="outline" className="text-[0.7rem] font-normal">
                  {sessionOf(entry)}
                </Badge>
                {setup && (
                  <Badge variant="secondary" className="text-[0.7rem] font-normal">
                    {setup}
                  </Badge>
                )}
                {entry.attachmentIds.length > 0 && (
                  <span className="flex items-center gap-0.5 text-[0.7rem] text-muted-foreground">
                    <ImageIcon className="size-3" aria-hidden />
                    {entry.attachmentIds.length}
                    <span className="sr-only">screenshots</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const ROW_HEIGHT = 52;

function EntryTable({ entries, taxonomy, timeZone, selectedId, onSelect }: JournalListProps) {
  const { ref, margin } = useScrollMargin<HTMLTableElement>();
  const virtualizer = useWindowVirtualizer({
    count: entries.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    scrollMargin: margin + 37,
  });
  const items = virtualizer.getVirtualItems();
  const before = items.length > 0 ? items[0]!.start - virtualizer.options.scrollMargin : 0;
  const after =
    items.length > 0
      ? virtualizer.getTotalSize() - (items[items.length - 1]!.end - virtualizer.options.scrollMargin)
      : 0;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table ref={ref} className="w-full text-sm" aria-rowcount={entries.length + 1}>
        <caption className="sr-only">Journal entries, newest first by default. Choose an entry to open it.</caption>
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr className="h-9" aria-rowindex={1}>
            <th scope="col" className="px-3 text-left font-medium">
              Opened
            </th>
            <th scope="col" className="px-3 text-left font-medium">
              Trade
            </th>
            <th scope="col" className="hidden px-3 text-left font-medium lg:table-cell">
              Session
            </th>
            <th scope="col" className="hidden px-3 text-left font-medium xl:table-cell">
              Setup
            </th>
            <th scope="col" className="px-3 text-right font-medium">
              Result
            </th>
            <th scope="col" className="hidden px-3 text-right font-medium md:table-cell">
              P&amp;L
            </th>
            <th scope="col" className="px-3 text-left font-medium">
              Review
            </th>
          </tr>
        </thead>
        <tbody>
          {before > 0 && (
            <tr aria-hidden>
              <td colSpan={7} style={{ height: before, padding: 0 }} />
            </tr>
          )}
          {items.map((item) => {
            const entry = entries[item.index]!;
            const tone = resultTone(entry.outcome.rMultiple);
            const setup = setupOf(entry, taxonomy);
            const label = `${entryTitle(entry)}, ${entryDate(entry, timeZone)}`;
            return (
              <tr
                key={entry.id}
                aria-rowindex={item.index + 2}
                className={cn('border-t hover:bg-accent/40', selectedId === entry.id && 'bg-accent/60')}
                style={{ height: ROW_HEIGHT }}
              >
                <td className="numeric px-3 whitespace-nowrap text-muted-foreground">{entryWhen(entry, timeZone)}</td>
                <td className="px-3">
                  {onSelect ? (
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-2 hover:underline"
                      aria-label={label}
                      aria-pressed={selectedId === entry.id}
                      onClick={() => onSelect(entry)}
                    >
                      {entryTitle(entry)}
                    </button>
                  ) : (
                    <Link
                      href={href('journalEntry', undefined, { id: entry.id })}
                      className="font-medium underline-offset-2 hover:underline"
                      aria-label={label}
                    >
                      {entryTitle(entry)}
                    </Link>
                  )}
                  <span className="ml-2 text-xs text-muted-foreground">{TRADE_KIND_LABELS[entry.kind]}</span>
                </td>
                <td className="hidden px-3 text-muted-foreground lg:table-cell">{sessionOf(entry)}</td>
                <td className="hidden max-w-48 truncate px-3 text-muted-foreground xl:table-cell">{setup ?? '—'}</td>
                <td className={cn('numeric px-3 text-right font-medium whitespace-nowrap', TONE_TEXT[tone])}>
                  {entryResult(entry)}
                </td>
                <td className="numeric hidden px-3 text-right whitespace-nowrap text-muted-foreground md:table-cell">
                  {entryMoney(entry) ?? '—'}
                </td>
                <td className="px-3">
                  <ReviewBadge status={entry.review.status} />
                </td>
              </tr>
            );
          })}
          {after > 0 && (
            <tr aria-hidden>
              <td colSpan={7} style={{ height: after, padding: 0 }} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
