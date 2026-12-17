/** Display words for the journal's own vocabularies. */

import type { Outcome } from '@/engines/journal/filter';
import type { EntryTiming, JournalEntryStatus, ReviewStatus, StopPlacement } from '@/engines/journal/types';
import type { WindowSide } from '@/engines/statistics/types';

export const STATUS_LABELS: Record<JournalEntryStatus, string> = {
  planned: 'Planned',
  open: 'Open',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  unreviewed: 'To review',
  reviewed: 'Reviewed',
  flagged: 'Flagged',
};

export const STOP_PLACEMENT_LABELS: Record<StopPlacement, string> = {
  'beyond-sweep': 'Beyond the sweep’s extreme',
  'inside-sweep': 'Inside the sweep',
  'no-sweep': 'No sweep to place it beyond',
};

export const ENTRY_TIMING_LABELS: Record<EntryTiming, string> = {
  'after-confirmation': 'After confirmation',
  'before-confirmation': 'Before confirmation',
};

export const OUTCOME_LABELS: Record<Outcome, string> = { win: 'Wins', loss: 'Losses', breakeven: 'Scratches' };

export const WINDOW_LABELS: Record<WindowSide, string> = {
  inside: 'Inside my session windows',
  outside: 'Outside my session windows',
};

export const CONFIDENCE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Very low',
  2: 'Low',
  3: 'Moderate',
  4: 'High',
  5: 'Very high',
};

export const SOURCE_LABELS = { manual: 'Logged by hand', simulator: 'From the simulator', import: 'Imported' } as const;
