'use client';

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/lib/platform';
import { useUiStore } from '@/stores/ui-store';

function reduceMotion(): boolean {
  const override = useUiStore.getState().reducedMotionOverride;
  return override === 'reduce' || (override === 'system' && prefersReducedMotion());
}

export interface Replay {
  /** The chart cursor (UTC ms). */
  at: number;
  playing: boolean;
  /** The replay has reached its end. */
  done: boolean;
  play: () => void;
  pause: () => void;
  step: () => void;
  showAll: () => void;
}

/**
 * Moves a chart cursor from `from` to `to` a bar at a time. With reduced motion, playing jumps to the end. The
 * component that owns it is remounted for each round, which resets it.
 */
export function useReplay(from: number, to: number, barMs: number, delayMs = 160): Replay {
  const [at, setAt] = useState(from);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(to, at + barMs);
      setAt(next);
      if (next >= to) setPlaying(false);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [playing, at, to, barMs, delayMs]);

  return {
    at,
    playing,
    done: at >= to,
    play: () => {
      if (reduceMotion()) {
        setAt(to);
        return;
      }
      if (at >= to) setAt(from);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    step: () => {
      setPlaying(false);
      setAt((value) => Math.min(to, value + barMs));
    },
    showAll: () => {
      setPlaying(false);
      setAt(to);
    },
  };
}
