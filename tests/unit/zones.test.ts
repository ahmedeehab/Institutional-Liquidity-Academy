import { describe, expect, it } from 'vitest';
import { isTimeZone, zonedWallToUtc, zoneOffsetAt } from '@/engines/core/zones';

/** The offset straight from Intl, minute by minute: what the year tables must reproduce. */
function reference(instant: number, zone: string): number {
  const minute = Math.floor(instant / 60_000) * 60_000;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(minute)
      .map((part) => [part.type, part.value]),
  );
  return (
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute)) -
    minute
  );
}

const ZONES = [
  'America/New_York',
  'Europe/London',
  'Europe/Athens',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Australia/Sydney',
  'Australia/Lord_Howe',
  'Pacific/Chatham',
  'Asia/Tehran',
  'Asia/Kolkata',
  'America/Santiago',
  'UTC',
];

describe('zone offsets', () => {
  it('match Intl at random instants from 2000 to 2036 in zones with and without daylight saving', () => {
    let seed = 7;
    const random = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    const from = Date.UTC(2000, 0, 1);
    const to = Date.UTC(2036, 0, 1);
    for (const zone of ZONES)
      for (let i = 0; i < 1_500; i++) {
        const instant = from + Math.floor(random() * (to - from));
        expect(zoneOffsetAt(instant, zone), `${zone} at ${new Date(instant).toISOString()}`).toBe(
          reference(instant, zone),
        );
      }
  });

  it('change at the exact minute of a transition', () => {
    // New York springs forward at 02:00 local (07:00 UTC) on 8 March 2026.
    const change = Date.UTC(2026, 2, 8, 7, 0);
    expect(zoneOffsetAt(change - 1, 'America/New_York')).toBe(-5 * 3_600_000);
    expect(zoneOffsetAt(change, 'America/New_York')).toBe(-4 * 3_600_000);
    // Lord Howe moves by half an hour.
    const sample = Date.UTC(2026, 0, 15);
    expect(zoneOffsetAt(sample, 'Australia/Lord_Howe')).toBe(11 * 3_600_000);
  });

  it('place wall times in a zone and know which zones exist', () => {
    expect(zonedWallToUtc(Date.UTC(2026, 6, 1, 9, 30), 'America/New_York')).toBe(Date.UTC(2026, 6, 1, 13, 30));
    expect(isTimeZone('Africa/Cairo')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });
});
