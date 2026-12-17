/** Labels and colours of the progress pages. */

import type { MasteryLevel } from '@/engines/mastery/types';
import type { AchievementCategory, ActivityArea, AchievementTier } from '@/engines/progress/types';
import type { ProgressView } from './types';

export const VIEW_LABELS: Record<ProgressView, string> = {
  overview: 'Overview',
  mastery: 'Mastery',
  practice: 'Quizzes',
  recognition: 'Recognition',
  simulator: 'Simulator',
  journal: 'Journal',
  activity: 'Weekly & monthly',
  achievements: 'Achievements',
};

export const AREA_LABELS: Record<ActivityArea, string> = {
  library: 'Libraries & lessons',
  lab: 'Learning Lab',
  practice: 'Practice',
  simulator: 'Simulator & charts',
  journal: 'Journal',
  playbooks: 'Playbooks',
  progress: 'Progress',
  other: 'Elsewhere',
};

export const AREA_TONES: Record<ActivityArea, string> = {
  library: 'bg-chart-1',
  lab: 'bg-chart-4',
  practice: 'bg-chart-3',
  simulator: 'bg-chart-2',
  journal: 'bg-chart-5',
  playbooks: 'bg-chart-1/50',
  progress: 'bg-muted-foreground/50',
  other: 'bg-muted-foreground/25',
};

export const LEVEL_TONES: Record<MasteryLevel, string> = {
  unseen: 'bg-muted',
  introduced: 'bg-chart-3/35',
  practising: 'bg-chart-3',
  proficient: 'bg-chart-1',
  mastered: 'bg-chart-2',
  institutional: 'bg-chart-4',
};

export const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  learning: 'Learning',
  practice: 'Practice',
  recognition: 'Pattern recognition',
  simulator: 'Simulator',
  journal: 'Journal',
  playbooks: 'Playbooks',
  consistency: 'Consistency',
  mastery: 'Mastery',
};

export const TIER_LABELS: Record<AchievementTier, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

export const TIER_TONES: Record<AchievementTier, string> = {
  bronze: 'text-chart-5 bg-chart-5/10 border-chart-5/30',
  silver: 'text-muted-foreground bg-muted border-border',
  gold: 'text-chart-3 bg-chart-3/10 border-chart-3/40',
};

export const SIM_MODE_LABELS: Record<string, string> = {
  'free-replay': 'Free replay',
  'guided-scenario': 'Guided scenario',
  'decision-drill': 'Decision drill',
  challenge: 'Prop challenge',
  gauntlet: 'Gauntlet',
  backtest: 'Backtest',
  unknown: 'Other',
};

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  'single-choice': 'Single choice',
  'multi-select': 'Multiple answers',
  'true-false': 'True or false',
  'classify-event': 'Classify on a chart',
  'grade-setup': 'Grade a setup',
};

export const WEAK_SPOT_TEXT = {
  'low-accuracy': 'Accuracy is low: go back over the mechanics, then practise again.',
  'missing-archetypes': 'Accurate, but not yet in',
  'missing-conditions': 'Proficient; read it next in',
  stale: 'Not practised for a month: a refresher keeps it.',
  'not-practised': 'Opened but not practised yet.',
} as const;

/** "12 min", "1 h 05 min". */
export function formatMinutes(minutes: number): string {
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  return `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, '0')} min`;
}

export const MASTERY_LEVEL_LABELS: Record<MasteryLevel, string> = {
  unseen: 'Not started',
  introduced: 'Introduced',
  practising: 'Practising',
  proficient: 'Proficient',
  mastered: 'Mastered',
  institutional: 'Institutional',
};

/** What each mastery level takes (Blueprint §16.2), for legends and tooltips. */
export const MASTERY_LEVEL_HINTS: Record<MasteryLevel, string> = {
  unseen: 'Not opened yet.',
  introduced: 'Opened, not practised yet.',
  practising: 'Answers, lab rounds or trades on it, still building accuracy and breadth.',
  proficient: 'Recognized reliably (80% or more) in five archetypes or more, failed and trap examples among them.',
  mastered: 'Proficient in four market conditions and three timeframes or more, with right answers three weeks apart.',
  institutional: 'Mastered, with ten simulator trades or more on it at an average process of 80 or more.',
};
