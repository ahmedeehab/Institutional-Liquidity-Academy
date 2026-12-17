'use client';

/**
 * Progress tracking in the background (Blueprint §16.4), mounted once for the whole app when the browser is first
 * idle (see AppProviders). With a profile active it starts the activity clock (active time per area and day) and the
 * tracker: after learning is recorded, a session ends or a playbook is scanned, it recomputes mastery and unlocks
 * achievements, with a toast for each. The clock and the tracker load on demand.
 */

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { AchievementDefinition } from '@/engines/progress/types';
import { activityAreaOf } from '@/lib/activity-areas';
import type { ActivityClock } from '@/lib/activity-clock';
import { logger } from '@/lib/diagnostics';
import { appEvents } from '@/lib/event-bus';
import { whenProfileReady } from '@/lib/progress-record';
import { useProfileStore } from '@/stores/profile-store';

const log = logger('progress');
/** After the last event, the tracker waits this long (events come in bursts: a trade closes, a journal entry saves). */
const DEBOUNCE_MS = 1_500;
/** The first run after start: the day's consistency pass. */
const FIRST_RUN_MS = 4_000;
const TOASTS_AT_ONCE = 3;
/**
 * The first clock of a page counts from the page load (the user was active while the app started); a clock restarted
 * for another profile or zone counts from then, so no time is booked twice.
 */
let firstClock = true;

function announce(unlocked: AchievementDefinition[], firstRun: boolean, open: () => void) {
  if (unlocked.length === 0) return;
  const link = { label: 'View', onClick: open };
  if (firstRun && unlocked.length > TOASTS_AT_ONCE) {
    toast.success(`${unlocked.length} achievements unlocked from your history`, { action: link });
    return;
  }
  for (const definition of unlocked.slice(0, TOASTS_AT_ONCE))
    toast.success(`Achievement unlocked: ${definition.title}`, { description: definition.description, action: link });
  if (unlocked.length > TOASTS_AT_ONCE)
    toast.success(`And ${unlocked.length - TOASTS_AT_ONCE} more achievements`, { action: link });
}

export function ProgressRuntime() {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const zone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const pathname = usePathname();
  const router = useRouter();
  const clockRef = useRef<ActivityClock | null>(null);
  const pathRef = useRef(pathname);

  // The activity clock, restarted when the profile or its time zone changes.
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    let clock: ActivityClock | null = null;
    void import('@/lib/activity-clock').then(({ ActivityClock: Clock }) => {
      if (cancelled) return;
      clock = new Clock({
        profileId,
        zone,
        goalMinutes: () => useProfileStore.getState().profile?.preferences.dailyGoalMinutes ?? 20,
        write: (increment) => getRepositories().activity.add(increment),
        onFlushed: (record, previousMs) =>
          appEvents.emit('activity.flushed', {
            day: record.day,
            activeMs: record.activeMs,
            previousMs,
            goalMinutes: record.goalMinutes,
          }),
      });
      clock.setArea(activityAreaOf(pathRef.current));
      clock.start(firstClock ? performance.timeOrigin : Date.now());
      firstClock = false;
      clockRef.current = clock;
    });
    return () => {
      cancelled = true;
      clockRef.current = null;
      void clock?.stop();
    };
  }, [profileId, zone]);

  // Time is booked to the area of the route on screen.
  useEffect(() => {
    pathRef.current = pathname;
    clockRef.current?.setArea(activityAreaOf(pathname));
  }, [pathname]);

  // The tracker: one run after start, then after each burst of events.
  useEffect(() => {
    if (!profileId) return;
    let timer: number | undefined;
    let running = false;
    let again = false;
    let disposed = false;
    const run = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        const context = await whenProfileReady();
        if (disposed || context?.profileId !== profileId) return;
        const { runProgressTracker } = await import('@/lib/progress-tracker');
        const result = await runProgressTracker(context);
        if (!disposed)
          announce(result.unlocked, result.firstRun, () =>
            router.push(href('progress', undefined, { view: 'achievements' })),
          );
      } catch (error) {
        log.warn('progress tracker failed', { error: error instanceof Error ? error.message : String(error) });
      } finally {
        running = false;
        if (again && !disposed) {
          again = false;
          schedule(DEBOUNCE_MS);
        }
      }
    };
    const schedule = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void run(), delay);
    };
    const soon = () => schedule(DEBOUNCE_MS);
    const offs = [
      appEvents.on('progress.recorded', soon),
      appEvents.on('progress.dirty', soon),
      appEvents.on('trade.closed', soon),
      appEvents.on('journal.saved', soon),
      appEvents.on('playbook.saved', soon),
      appEvents.on('activity.flushed', ({ payload }) => {
        const goal = payload.goalMinutes * 60_000;
        if (payload.previousMs < goal && payload.activeMs >= goal) {
          toast.success('Daily goal reached', { description: `${payload.goalMinutes} minutes of study today.` });
          soon();
        }
      }),
    ];
    schedule(FIRST_RUN_MS);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      for (const off of offs) off();
    };
  }, [profileId, router]);

  return null;
}
