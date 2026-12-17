import { describe, expect, it, vi } from 'vitest';
import { createDiagnosticsLog } from '@/lib/diagnostics';
import { createEventBus } from '@/lib/event-bus';
import {
  formatBytes,
  formatCurrency,
  formatDuration,
  formatPercent,
  formatPnl,
  formatPrice,
  formatProbability,
  formatR,
  formatRelativeTime,
} from '@/lib/format';
import { createSequenceMatcher, displayKeys, matchesCombo, parseHotkey } from '@/lib/hotkeys';
import { compositeId, isUuid, newId, parseCompositeId } from '@/lib/ids';
import { decimalsOf, roundTo, roundToTick } from '@/lib/math';
import { humanizeId, initials, pluralize, truncate } from '@/lib/strings';
import { oklchToRgb, parseOklch, toCanvasColor } from '@/lib/theme/color';
import { dayKey, dayStreak, formatInZone, isValidTimeZone, previousDayKey, startOfDayInZone } from '@/lib/time';
import { chartContextCodec } from '@/lib/url-codec';

describe('formatting', () => {
  it('formats prices with instrument precision and R multiples with a true minus sign', () => {
    expect(formatPrice(1.0834, { precision: 5 })).toBe('1.08340');
    expect(formatPrice(17250.25, { tickSize: 0.25 })).toBe('17,250.25');
    expect(formatR(1.5)).toBe('+1.50 R');
    expect(formatR(-0.8)).toBe('−0.80 R');
    expect(formatR(0.001)).toBe('0.00 R');
    expect(formatR(2, false)).toBe('2.00 R');
    expect(formatR(null)).toBe('—');
  });

  it('formats money, percentages, probabilities, sizes and durations', () => {
    expect(formatCurrency(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatPnl(-42)).toBe('−$42.00');
    expect(formatPnl(42)).toBe('+$42.00');
    expect(formatPercent(45.25)).toBe('45.3%');
    expect(formatProbability(0.452)).toBe('45%');
    expect(formatBytes(1_234_567)).toBe('1.2 MB');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatDuration(3_725_000)).toBe('1h 02m');
    expect(formatDuration(200_000)).toBe('3m 20s');
    expect(formatDuration(850)).toBe('850 ms');
  });

  it('formats relative times', () => {
    const now = Date.UTC(2026, 11, 15, 12);
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(formatRelativeTime(now - 24 * 3600_000, now)).toBe('yesterday');
    expect(formatRelativeTime(now - 10_000, now)).toBe('just now');
  });
});

describe('numbers, ids and strings', () => {
  it('rounds to the tick without floating-point drift', () => {
    expect(decimalsOf(0.00001)).toBe(5);
    expect(decimalsOf(0.25)).toBe(2);
    expect(roundToTick(1.083456, 0.00001)).toBe(1.08346);
    expect(roundToTick(17250.13, 0.25)).toBe(17250.25);
    expect(roundTo(1.005, 2)).toBe(1.01);
  });

  it('creates UUIDs and composite ids', () => {
    const id = newId();
    expect(isUuid(id)).toBe(true);
    expect(parseCompositeId(compositeId(id, 'lesson-1'))).toEqual({ profileId: id, key: 'lesson-1' });
    expect(parseCompositeId('no-separator')).toBeNull();
  });

  it('turns ids into titles', () => {
    expect(humanizeId('engineered-buy-side-liquidity')).toBe('Engineered Buy-Side Liquidity');
    expect(humanizeId('internal-to-external-transfers')).toBe('Internal-to-External Transfers');
    expect(humanizeId('engineered-inverse-fair-value-gaps')).toBe('Engineered Inverse Fair Value Gaps');
    expect(humanizeId('smt-divergence')).toBe('SMT Divergence');
    expect(pluralize(1, 'card')).toBe('1 card');
    expect(pluralize(1200, 'card')).toBe('1,200 cards');
    expect(truncate('abcdefghij', 5)).toBe('abcd…');
    expect(initials('Sarah Gabr')).toBe('SG');
  });
});

describe('time', () => {
  it('converts between zones and keys days in the display zone', () => {
    const instant = Date.UTC(2026, 11, 15, 3, 30);
    expect(dayKey(instant, 'UTC')).toBe('2026-12-15');
    expect(dayKey(instant, 'America/New_York')).toBe('2026-12-14');
    expect(formatInZone(instant, 'Africa/Cairo', 'HH:mm')).toBe('05:30');
    expect(startOfDayInZone(instant, 'America/New_York')).toBe(Date.UTC(2026, 11, 14, 5));
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('counts day streaks that survive until the day ends', () => {
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28');
    expect(dayStreak(['2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15')).toBe(3);
    expect(dayStreak(['2026-12-13', '2026-12-14'], '2026-12-15')).toBe(2);
    expect(dayStreak(['2026-12-12'], '2026-12-15')).toBe(0);
  });
});

describe('hotkeys', () => {
  const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({
    key: k,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...extra,
  });

  it('matches combinations with the platform modifier', () => {
    const combo = parseHotkey('mod+k').steps[0]!;
    expect(matchesCombo(key('k', { metaKey: true }), combo, true)).toBe(true);
    expect(matchesCombo(key('k', { ctrlKey: true }), combo, false)).toBe(true);
    expect(matchesCombo(key('k', { ctrlKey: true }), combo, true)).toBe(false);
    expect(matchesCombo(key('?', { shiftKey: true }), parseHotkey('?').steps[0]!, false)).toBe(true);
    expect(displayKeys('mod+k', true)).toEqual(['⌘', 'K']);
    expect(displayKeys('g l', false)).toEqual(['G', 'L']);
  });

  it('matches two-step sequences within the timeout', () => {
    let time = 0;
    const match = createSequenceMatcher([parseHotkey('g l'), parseHotkey('g h')], () => time);
    expect(match(key('g'), false)).toBe(-1);
    expect(match(key('h'), false)).toBe(1);
    expect(match(key('g'), false)).toBe(-1);
    time = 5000;
    expect(match(key('l'), false)).toBe(-1);
  });

  it('ignores the key-less keydown events that autofill and password managers dispatch', () => {
    // Chrome's autofill sends plain Events typed as keydown: no key, so `key` is undefined (or empty).
    const keyless = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
    const combo = parseHotkey('mod+k').steps[0]!;
    expect(matchesCombo(keyless, combo, true)).toBe(false);
    expect(matchesCombo({ ...keyless, key: '' }, combo, true)).toBe(false);
    expect(matchesCombo(key('?', { shiftKey: true }), parseHotkey('?').steps[0]!, false)).toBe(true);

    // Nor does one break a sequence in progress: "g", then an autofill event, then "l" still opens the library.
    const match = createSequenceMatcher([parseHotkey('g l'), parseHotkey('mod+k')], () => 0);
    expect(match(key('g'), false)).toBe(-1);
    expect(match(keyless, false)).toBe(-1);
    expect(match({ ...keyless, key: '' }, false)).toBe(-1);
    expect(match(key('l'), false)).toBe(0);
    expect(match(keyless, true)).toBe(-1);
    expect(match(key('k', { metaKey: true }), true)).toBe(1);
  });
});

describe('event bus and diagnostics', () => {
  it('delivers events and isolates failing listeners', () => {
    const bus = createEventBus(() => 42);
    const received = vi.fn();
    bus.on('journal.saved', () => {
      throw new Error('boom');
    });
    const off = bus.on('journal.saved', received);
    bus.emit('journal.saved', { entryId: 'e1' });
    expect(received).toHaveBeenCalledWith({ name: 'journal.saved', payload: { entryId: 'e1' }, at: 42 });
    off();
    bus.emit('journal.saved', { entryId: 'e2' });
    expect(received).toHaveBeenCalledTimes(1);
  });

  it('keeps only the most recent entries in order', () => {
    const log = createDiagnosticsLog(3, () => 1);
    for (const message of ['a', 'b', 'c', 'd']) log.log('info', 'test', message);
    expect(log.entries().map((entry) => entry.message)).toEqual(['b', 'c', 'd']);
    expect((JSON.parse(log.export()) as { entries: unknown[] }).entries).toHaveLength(3);
  });
});

describe('theme colours and URL codecs', () => {
  it('converts OKLCH tokens to canvas colours', () => {
    expect(oklchToRgb(1, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseOklch('oklch(0.16 0.012 255)')).toEqual({ r: 10, g: 14, b: 18, a: 1 });
    expect(toCanvasColor('oklch(1 0 0 / 0.5)')).toBe('rgba(255, 255, 255, 0.5)');
    expect(toCanvasColor('#123456')).toBe('#123456');
  });

  it('round-trips chart deep links', () => {
    const decoded = chartContextCodec.decode(
      new URLSearchParams('src=scenario&recipe=eqh-sweep&seed=7&tf=H4,M15&t=1718022600&mode=replay'),
    );
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const encoded = chartContextCodec.encode(decoded.value);
    expect(encoded.get('tf')).toBe('H4,M15');
    expect(encoded.get('t')).toBe('1718022600');
    expect(chartContextCodec.decode(encoded)).toEqual(decoded);
    expect(chartContextCodec.decode(new URLSearchParams('src=scenario&tf=H4')).ok).toBe(false);
  });
});
