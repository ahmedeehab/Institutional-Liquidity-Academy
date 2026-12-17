/** How an entry reads in lists, drawers and prints. */

import type { JournalEntryRecord } from '@/db/records';
import { averagePrice, sessionOf, totalQuantity } from '@/engines/journal/derive';
import { formatCurrency, formatR } from '@/lib/format';
import { formatInZone } from '@/lib/time';

export function entryTitle(entry: Pick<JournalEntryRecord, 'direction' | 'instrument'>): string {
  return `${entry.direction === 'long' ? 'Long' : 'Short'} ${entry.instrument}`;
}

export function entryWhen(entry: Pick<JournalEntryRecord, 'openedAt'>, timeZone: string): string {
  return formatInZone(entry.openedAt, timeZone, 'EEE d MMM yyyy, HH:mm');
}

export function entryDate(entry: Pick<JournalEntryRecord, 'openedAt'>, timeZone: string): string {
  return formatInZone(entry.openedAt, timeZone, 'd MMM yyyy');
}

export type Tone = 'positive' | 'negative' | 'neutral';

export function resultTone(r: number | null): Tone {
  if (r === null || Math.abs(r) < 0.05) return 'neutral';
  return r > 0 ? 'positive' : 'negative';
}

export const TONE_TEXT: Record<Tone, string> = {
  positive: 'text-bull',
  negative: 'text-bear',
  neutral: 'text-muted-foreground',
};

/** "+1.97 R" for a closed entry, else its status. */
export function entryResult(entry: JournalEntryRecord): string {
  if (entry.status === 'closed') return entry.outcome.rMultiple === null ? 'No R' : formatR(entry.outcome.rMultiple);
  return entry.status === 'open' ? 'Open' : entry.status === 'cancelled' ? 'Cancelled' : 'Planned';
}

export function entryMoney(entry: JournalEntryRecord): string | null {
  return entry.outcome.netPnl === null
    ? null
    : formatCurrency(entry.outcome.netPnl, entry.currency, { showSign: true });
}

/** "1 lot at 1.08000"; null without fills. */
export function entryFillText(entry: JournalEntryRecord, precision = 5): string | null {
  const quantity = totalQuantity(entry.entries);
  const average = averagePrice(entry.entries);
  if (average === null) return null;
  const digits = average >= 1_000 ? 2 : precision;
  return `${Number(quantity.toPrecision(6))} at ${average.toFixed(digits)}`;
}

export { sessionOf };
