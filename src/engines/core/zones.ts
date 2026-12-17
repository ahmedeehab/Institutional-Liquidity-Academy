/**
 * Wall-clock times in IANA time zones, without a time-zone library: the runtime's Intl data gives each zone's offset.
 * A zone's offsets are worked out once per year as a table of the instants it changes (found by sampling every week
 * and searching to the minute), so an offset costs a lookup, not an Intl call: a 5,000-trade journal, or a bar file
 * with half a million rows, asks about thousands of different hours. Imported by file (not through the core barrel,
 * which every page loads): the importer reads files' zones, the journal reads days and sessions, and the market clock
 * of imported data is New York's.
 */

const MINUTE = 60_000;
const WEEK = 7 * 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Whether the runtime knows a time zone. */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The zone's offset (ms) at a whole minute, straight from Intl. */
function intlOffset(minute: number, zone: string): number {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(zone, format);
  }
  const parts: Record<string, string> = {};
  for (const part of format.formatToParts(minute)) parts[part.type] = part.value;
  const year = Number(parts.year);
  const wall = Date.UTC(year, Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  // Years before 100 would land in the 1900s through Date.UTC; journals and bar files never reach them.
  return wall - minute;
}

/** From `from` (inclusive) on, the zone is `offset` ms ahead of UTC, until the next segment. */
interface Segment {
  from: number;
  offset: number;
}

const tables = new Map<string, Segment[]>();

/** A zone's offsets through one UTC year: the offset at its start, then each change, to the minute. */
function yearTable(zone: string, year: number): Segment[] {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  let before = intlOffset(start, zone);
  const segments: Segment[] = [{ from: -Infinity, offset: before }];
  for (let low = start; low < end;) {
    const high = Math.min(low + WEEK, end);
    if (intlOffset(high, zone) === before) {
      low = high;
      continue;
    }
    // The first minute of the new offset lies in (low, high]: halve the gap down to one minute.
    let left = low;
    let right = high;
    while (right - left > MINUTE) {
      const middle = left + Math.floor((right - left) / MINUTE / 2) * MINUTE;
      if (intlOffset(middle, zone) === before) left = middle;
      else right = middle;
    }
    before = intlOffset(right, zone);
    segments.push({ from: right, offset: before });
    // Scan on from the change, so a second change in the same week is found too.
    low = right;
  }
  return segments;
}

/** The zone's offset from UTC (ms) at an instant. */
export function zoneOffsetAt(instant: number, zone: string): number {
  if (zone === 'UTC' || zone === 'Etc/UTC') return 0;
  const year = new Date(instant).getUTCFullYear();
  const key = `${zone}|${year}`;
  let table = tables.get(key);
  if (!table) {
    table = yearTable(zone, year);
    if (tables.size > 2_000) tables.clear();
    tables.set(key, table);
  }
  for (let index = table.length - 1; index > 0; index--) if (instant >= table[index]!.from) return table[index]!.offset;
  return table[0]!.offset;
}

/** The instant a wall-clock time in a zone names (the later reading in a repeated hour, the shifted one in a skipped hour). */
export function zonedWallToUtc(wall: number, zone: string): number {
  if (zone === 'UTC') return wall;
  const first = wall - zoneOffsetAt(wall, zone);
  return wall - zoneOffsetAt(first, zone);
}
