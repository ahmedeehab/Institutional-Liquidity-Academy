/**
 * Replay: bar-by-bar reveal with synchronized forming candles on higher timeframes (Blueprint §12.3).
 */

import type { AnnotationId, TimeframeId, UtcMs } from '@/engines/core';
import type { FormingCandle } from '@/engines/mtf';

export const REPLAY_STATUSES = ['idle', 'playing', 'paused', 'ended'] as const;
export type ReplayStatus = (typeof REPLAY_STATUSES)[number];

/** Bars revealed per second. */
export const REPLAY_SPEEDS = [1, 2, 5, 10, 25] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export interface ReplayCursor {
  time: UtcMs;
  /** Index in the driving (lowest) timeframe. */
  index: number;
  timeframe: TimeframeId;
}

export interface ReplayBookmark {
  id: string;
  time: UtcMs;
  label: string;
}

/** Ticks on the scrubber: confirmed events the learner can jump to. */
export interface ReplayEventTick {
  time: UtcMs;
  annotationId: AnnotationId;
  label: string;
}

export interface ReplayFrame {
  cursor: ReplayCursor;
  forming: FormingCandle[];
}

export interface ReplayController {
  status(): ReplayStatus;
  cursor(): ReplayCursor;
  play(speed: ReplaySpeed): void;
  pause(): void;
  step(bars: number): void;
  seek(time: UtcMs): void;
  jumpToNextEvent(): void;
  setHideFuture(hide: boolean): void;
  onFrame(handler: (frame: ReplayFrame) => void): () => void;
}
