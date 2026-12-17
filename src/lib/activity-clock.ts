/**
 * The activity clock (Blueprint §16.3): counts active study time with the Page Visibility API. Time counts while the
 * page is visible and its window focused, and stops two minutes after the last input (reading without scrolling
 * still counts for those two minutes). It is booked to the area of the app being used and to the calendar day in the
 * profile's zone, and written about once a minute and whenever the page is hidden. Several tabs can run clocks at
 * once; only the visible, focused one counts.
 */

import type { ActivityDayRecord } from '@/db/records';
import type { ActivityIncrement } from '@/db/repositories/types';
import type { IsoDate, ProfileId, UtcMs } from '@/engines/core';
import { dayOf } from '@/engines/progress/dates';
import type { ActivityArea } from '@/engines/progress/types';

export { activityAreaOf } from './activity-areas';

export const IDLE_MS = 120_000;
export const TICK_MS = 15_000;
export const FLUSH_MS = 60_000;
/** Inputs closer together than this are one input. */
const INPUT_THROTTLE_MS = 1_000;

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

export interface ActivityClockOptions {
  profileId: ProfileId;
  zone: string;
  /** The daily goal now (read at each write). */
  goalMinutes: () => number;
  /** Writes an increment; returns the day as stored. */
  write: (increment: ActivityIncrement) => Promise<ActivityDayRecord>;
  /** After each write, with the day's total before it. */
  onFlushed?: (record: ActivityDayRecord, previousMs: number) => void;
  now?: () => UtcMs;
  /** The document and window to watch (tests pass their own). */
  doc?: Document;
  win?: Window;
  idleMs?: number;
  tickMs?: number;
  flushMs?: number;
}

export class ActivityClock {
  private readonly options: ActivityClockOptions;
  private readonly now: () => UtcMs;
  private readonly idleMs: number;
  private area: ActivityArea = 'other';
  private lastInput: UtcMs;
  private accountedTo: UtcMs;
  private visible: boolean;
  private focused = true;
  private pending = new Map<IsoDate, Partial<Record<ActivityArea, number>>>();
  private pendingSince: UtcMs | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];
  private writing: Promise<void> = Promise.resolve();
  private started = false;

  constructor(options: ActivityClockOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
    this.idleMs = options.idleMs ?? IDLE_MS;
    const now = this.now();
    this.lastInput = now;
    this.accountedTo = now;
    this.visible = (options.doc ?? document).visibilityState !== 'hidden';
  }

  /**
   * Starts counting from `since` (the page load: the user was active while the app started) and marks the day, so the
   * time tracking began is known even before a minute has passed.
   */
  start(since: UtcMs = this.now()) {
    if (this.started) return;
    this.started = true;
    const now = this.now();
    const from = Math.min(now, Math.max(since, now - this.idleMs));
    this.accountedTo = from;
    this.lastInput = now;
    const doc = this.options.doc ?? document;
    const win = this.options.win ?? window;
    doc.addEventListener('visibilitychange', this.onVisibility);
    win.addEventListener('pagehide', this.onHide);
    win.addEventListener('blur', this.onBlur);
    win.addEventListener('focus', this.onFocus);
    for (const name of INPUT_EVENTS) win.addEventListener(name, this.onInput, { passive: true, capture: true });
    this.timers.push(setInterval(() => this.account(this.now()), this.options.tickMs ?? TICK_MS));
    this.timers.push(setInterval(() => void this.flush(), this.options.flushMs ?? FLUSH_MS));
    this.enqueue({}, from);
  }

  /** Stops counting and writes what is pending. */
  async stop(): Promise<void> {
    if (!this.started) return;
    this.started = false;
    const doc = this.options.doc ?? document;
    const win = this.options.win ?? window;
    doc.removeEventListener('visibilitychange', this.onVisibility);
    win.removeEventListener('pagehide', this.onHide);
    win.removeEventListener('blur', this.onBlur);
    win.removeEventListener('focus', this.onFocus);
    for (const name of INPUT_EVENTS) win.removeEventListener(name, this.onInput, { capture: true });
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
    await this.flush();
  }

  setArea(area: ActivityArea) {
    if (area === this.area) return;
    this.account(this.now());
    this.area = area;
  }

  /** Books the active time since the last call to the current area. */
  account(now: UtcMs) {
    const from = this.accountedTo;
    this.accountedTo = Math.max(from, now);
    if (!this.visible || !this.focused) return;
    const until = Math.min(now, this.lastInput + this.idleMs);
    const slice = until - from;
    if (slice <= 0) return;
    this.add(dayOf(from, this.options.zone), this.area, slice, from);
  }

  /** Writes the pending time, one write per day; failed writes stay pending for the next flush. */
  flush(): Promise<void> {
    this.account(this.now());
    if (this.pending.size === 0) return this.writing;
    const batch = this.pending;
    const since = this.pendingSince ?? this.now();
    this.pending = new Map();
    this.pendingSince = null;
    for (const [day, byArea] of batch) this.enqueue(byArea, since, day);
    return this.writing;
  }

  private add(day: IsoDate, area: ActivityArea, ms: number, from: UtcMs) {
    let byArea = this.pending.get(day);
    if (!byArea) {
      byArea = {};
      this.pending.set(day, byArea);
    }
    byArea[area] = (byArea[area] ?? 0) + ms;
    this.pendingSince = this.pendingSince === null ? from : Math.min(this.pendingSince, from);
  }

  private enqueue(byArea: Partial<Record<ActivityArea, number>>, since: UtcMs, day = dayOf(since, this.options.zone)) {
    const at = this.now();
    const added = Object.values(byArea).reduce<number>((sum, ms) => sum + (ms ?? 0), 0);
    this.writing = this.writing
      .then(() =>
        this.options.write({
          profileId: this.options.profileId,
          day,
          byArea,
          goalMinutes: this.options.goalMinutes(),
          at,
          since,
        }),
      )
      .then(
        (record) => this.options.onFlushed?.(record, record.activeMs - added),
        () => {
          // Keep the time for the next flush (the database may be busy or briefly closed).
          for (const [area, ms] of Object.entries(byArea)) if (ms) this.add(day, area as ActivityArea, ms, since);
        },
      );
  }

  private readonly onInput = () => {
    const now = this.now();
    if (now - this.lastInput < INPUT_THROTTLE_MS) return;
    this.account(now);
    this.lastInput = now;
  };

  private readonly onVisibility = () => {
    const now = this.now();
    const visible = (this.options.doc ?? document).visibilityState !== 'hidden';
    if (visible === this.visible) return;
    this.account(now);
    this.visible = visible;
    if (visible) {
      this.lastInput = now;
      this.accountedTo = now;
    } else void this.flush();
  };

  private readonly onHide = () => {
    void this.flush();
  };

  private readonly onBlur = () => {
    this.account(this.now());
    this.focused = false;
  };

  private readonly onFocus = () => {
    const now = this.now();
    if (!this.focused) this.accountedTo = now;
    this.focused = true;
    this.lastInput = now;
  };
}
