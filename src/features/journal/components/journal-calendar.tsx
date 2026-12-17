'use client';

/**
 * The journal's calendar (Blueprint §4, §5 JournalCalendar): a month of trading days, each with its trades and net
 * result in R, shaded by the result. A day opens its entries and its daily review; a week opens its weekly review.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, NotebookPen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import type { JournalEntryRecord } from '@/db/records';
import { isoWeekOf } from '@/engines/journal/review';
import { samplesOf } from '@/engines/journal/samples';
import { calendarDays, dateInZone } from '@/engines/statistics/analytics';
import type { CalendarDay } from '@/engines/statistics/types';
import { cn } from '@/lib/cn';
import { formatR } from '@/lib/format';
import { entryResult, entryTitle, resultTone, TONE_TEXT } from '../lib/display';
import { useNow } from '@/lib/hooks/use-now';
import { formatInZone } from '@/lib/time';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH = /^\d{4}-\d{2}$/;

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function shiftMonth(month: string, step: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const date = new Date(Date.UTC(year, number - 1 + step, 1));
  return date.toISOString().slice(0, 7);
}

/** The month's days, Monday-first weeks, with the days before and after from the neighbouring months. */
function monthGrid(month: string): string[][] {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const first = Date.UTC(year, number - 1, 1);
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  const weeks: string[][] = [];
  for (let index = 0; index < cells; index++) {
    const date = new Date(first + (index - lead) * 86_400_000).toISOString().slice(0, 10);
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push(date);
  }
  return weeks;
}

function shade(day: CalendarDay | undefined): string {
  if (!day || day.trades === 0) return '';
  const strength = Math.min(1, Math.abs(day.netR) / 3);
  if (Math.abs(day.netR) < 0.05) return 'bg-muted';
  const level = strength > 0.66 ? 3 : strength > 0.33 ? 2 : 1;
  return day.netR > 0
    ? ['', 'bg-bull/10', 'bg-bull/20', 'bg-bull/35'][level]!
    : ['', 'bg-bear/10', 'bg-bear/20', 'bg-bear/35'][level]!;
}

export function JournalCalendar({
  entries,
  timeZone,
  month: requested,
  onMonthChange,
}: {
  entries: readonly JournalEntryRecord[];
  timeZone: string;
  month: string | null;
  onMonthChange: (month: string) => void;
}) {
  const today = dateInZone(useNow(), timeZone);
  const month = requested && MONTH.test(requested) ? requested : monthOf(today);
  const [selected, setSelected] = useState<string | null>(null);
  const byDay = useMemo(() => {
    const days = new Map(calendarDays(samplesOf(entries, timeZone), timeZone).map((day) => [day.date, day] as const));
    const opened = new Map<string, JournalEntryRecord[]>();
    for (const entry of entries) {
      const date = dateInZone(entry.closedAt ?? entry.openedAt, timeZone);
      const list = opened.get(date);
      if (list) list.push(entry);
      else opened.set(date, [entry]);
    }
    return { days, opened };
  }, [entries, timeZone]);
  const weeks = monthGrid(month);
  const inMonth = weeks.flat().filter((date) => monthOf(date) === month);
  const monthDays = inMonth.map((date) => byDay.days.get(date)).filter((day): day is CalendarDay => day !== undefined);
  const netR = monthDays.reduce((sum, day) => sum + day.netR, 0);
  const trades = monthDays.reduce((sum, day) => sum + day.trades, 0);
  const green = monthDays.filter((day) => day.netR >= 0.05).length;
  const red = monthDays.filter((day) => day.netR <= -0.05).length;
  const title = formatInZone(Date.parse(`${month}-15T12:00:00Z`), 'UTC', 'MMMM yyyy');
  const dayEntries = selected ? (byDay.opened.get(selected) ?? []) : [];

  return (
    <section aria-labelledby="calendar-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Previous month"
            onClick={() => onMonthChange(shiftMonth(month, -1))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <h2 id="calendar-title" className="min-w-40 text-center text-lg font-semibold">
            {title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Next month"
            onClick={() => onMonthChange(shiftMonth(month, 1))}
          >
            <ChevronRight aria-hidden />
          </Button>
          {month !== monthOf(today) && (
            <Button type="button" variant="outline" size="sm" onClick={() => onMonthChange(monthOf(today))}>
              This month
            </Button>
          )}
        </div>
        <p className="numeric text-sm text-muted-foreground">
          {trades} {trades === 1 ? 'trade' : 'trades'} ·{' '}
          <span className={TONE_TEXT[resultTone(netR)]}>{formatR(netR)}</span> · {green} green, {red} red{' '}
          {green + red === 1 ? 'day' : 'days'}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] table-fixed border-separate border-spacing-1 text-sm">
          <caption className="sr-only">
            Trades and net result in R by the day they closed, in {timeZone}. Choose a day to see its entries.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-12 text-xs font-medium text-muted-foreground">
                <span className="sr-only">Week</span>
              </th>
              {WEEKDAYS.map((day) => (
                <th key={day} scope="col" className="text-xs font-medium text-muted-foreground">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => {
              const isoWeek = isoWeekOf(week[0]!);
              return (
                <tr key={week[0]}>
                  <th scope="row" className="align-top">
                    <Link
                      href={href('journalReview', undefined, { week: isoWeek })}
                      className="inline-flex rounded px-1 text-[0.7rem] font-normal text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
                      aria-label={`Review week ${Number(isoWeek.slice(-2))}`}
                    >
                      W{Number(isoWeek.slice(-2))}
                    </Link>
                  </th>
                  {week.map((date) => {
                    const day = byDay.days.get(date);
                    const others = (byDay.opened.get(date)?.length ?? 0) - (day?.trades ?? 0);
                    const outside = monthOf(date) !== month;
                    return (
                      <td key={date} className="h-20 p-0 align-top">
                        <button
                          type="button"
                          aria-pressed={selected === date}
                          aria-label={`${formatInZone(Date.parse(`${date}T12:00:00Z`), 'UTC', 'EEEE d MMMM')}: ${
                            day ? `${day.trades} closed, ${formatR(day.netR)}` : 'no closed trades'
                          }${others > 0 ? `, ${others} more ${others === 1 ? 'entry' : 'entries'}` : ''}`}
                          onClick={() => setSelected(selected === date ? null : date)}
                          className={cn(
                            'flex size-full flex-col items-start gap-0.5 rounded-md border p-1.5 text-left hover:border-primary',
                            shade(day),
                            outside && 'opacity-40',
                            date === today && 'ring-2 ring-primary/60',
                            selected === date && 'border-primary',
                          )}
                        >
                          <span className="text-xs text-muted-foreground">{Number(date.slice(8))}</span>
                          {day && (
                            <>
                              <span className={cn('numeric text-sm font-semibold', TONE_TEXT[resultTone(day.netR)])}>
                                {formatR(day.netR, true, 1)}
                              </span>
                              <span className="numeric text-[0.7rem] text-muted-foreground">
                                {day.trades} {day.trades === 1 ? 'trade' : 'trades'}
                              </span>
                            </>
                          )}
                          {!day && others > 0 && (
                            <span className="text-[0.7rem] text-muted-foreground">
                              {others} {others === 1 ? 'entry' : 'entries'}
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected && (
        <section aria-labelledby="calendar-day" className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="calendar-day" className="text-sm font-semibold">
              {formatInZone(Date.parse(`${selected}T12:00:00Z`), 'UTC', 'EEEE d MMMM yyyy')}
            </h3>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={href('journalReview', undefined, { day: selected })}>
                  <NotebookPen aria-hidden />
                  Review this day
                </Link>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href={href('journalEntry', undefined, { id: 'new', date: selected })}>Add an entry</Link>
              </Button>
            </div>
          </div>
          {dayEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No entries on this day.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {dayEntries.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <Link
                    href={href('journalEntry', undefined, { id: entry.id })}
                    className="underline-offset-2 hover:underline"
                  >
                    {entryTitle(entry)} · {formatInZone(entry.openedAt, timeZone, 'HH:mm')}
                  </Link>
                  <span className={cn('numeric', TONE_TEXT[resultTone(entry.outcome.rMultiple)])}>
                    {entryResult(entry)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
