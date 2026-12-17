/**
 * The achievement catalog (Blueprint §16.3: rules over the learning record) and how far along each one is. Rules are
 * thresholds on the progress facts, so an achievement unlocks whenever its fact reaches the target, whichever source
 * moved it; once unlocked it stays, with the time it first unlocked.
 */

import type { UtcMs } from '../core';
import type {
  AchievementCategory,
  AchievementDefinition,
  AchievementStatus,
  AchievementTier,
  ProgressFacts,
  ProgressMetric,
} from './types';

export const ACHIEVEMENTS_VERSION = '1.0.0';

const define = (
  id: string,
  title: string,
  description: string,
  category: AchievementCategory,
  tier: AchievementTier,
  metric: ProgressMetric,
  target: number,
): AchievementDefinition => ({ id, title, description, category, tier, rule: { metric, target } });

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  // Learning
  define('first-concept', 'First steps', 'Open your first concept.', 'learning', 'bronze', 'conceptsViewed', 1),
  define('explorer', 'Explorer', 'Open 25 concepts.', 'learning', 'silver', 'conceptsViewed', 25),
  define('scholar', 'Scholar', 'Open 100 concepts.', 'learning', 'gold', 'conceptsViewed', 100),
  define(
    'five-libraries',
    'Well read',
    'Open a concept in five of the six libraries.',
    'learning',
    'silver',
    'librariesViewed',
    5,
  ),
  // Practice
  define(
    'first-answer',
    'First answer',
    'Answer your first practice question.',
    'practice',
    'bronze',
    'questionsAnswered',
    1,
  ),
  define(
    'hundred-answers',
    'Question bank',
    'Answer 100 practice questions.',
    'practice',
    'silver',
    'questionsAnswered',
    100,
  ),
  define(
    'five-hundred-right',
    'Sharp',
    'Answer 500 practice questions right.',
    'practice',
    'gold',
    'questionsCorrect',
    500,
  ),
  define(
    'clean-sheet',
    'Clean sheet',
    'Get every question of a self-check right (five or more).',
    'practice',
    'silver',
    'perfectPractice',
    1,
  ),
  // Pattern recognition
  define('first-round', 'Into the lab', 'Play your first Learning Lab round.', 'recognition', 'bronze', 'labRounds', 1),
  define('all-labs', 'All five labs', 'Play a round in every lab.', 'recognition', 'silver', 'labsPlayed', 5),
  define('ten-runs', 'Lab regular', 'Finish 10 lab runs.', 'recognition', 'silver', 'labRunsFinished', 10),
  define(
    'flawless-run',
    'Flawless',
    'Finish a lab run with every round at 100.',
    'recognition',
    'gold',
    'perfectLabRuns',
    1,
  ),
  define(
    'trap-reader',
    'Trap reader',
    'Read 50 trap or failed examples right.',
    'recognition',
    'gold',
    'trapsRight',
    50,
  ),
  define('class-act', 'Class act', 'Classify 100 liquidity takes right.', 'recognition', 'gold', 'classesRight', 100),
  // Simulator
  define('first-trade', 'First fill', 'Close your first simulator trade.', 'simulator', 'bronze', 'simTrades', 1),
  define(
    'good-process',
    'Process over outcome',
    'Take 50 simulator trades with a good process.',
    'simulator',
    'silver',
    'simGoodProcess',
    50,
  ),
  define(
    'disciplined',
    'Disciplined',
    'Take 10 trades in a row with a good process.',
    'simulator',
    'gold',
    'disciplineRun',
    10,
  ),
  define('funded', 'Funded', 'Pass a prop-firm challenge.', 'simulator', 'gold', 'challengesPassed', 1),
  define('gauntlet', 'Ran the gauntlet', 'Finish a gauntlet.', 'simulator', 'silver', 'gauntletsFinished', 1),
  define(
    'by-the-book',
    'By the book',
    'Trade a simulator session by a playbook.',
    'simulator',
    'bronze',
    'playbookSessions',
    1,
  ),
  // Journal
  define('first-entry', 'Dear diary', 'Log your first journal entry.', 'journal', 'bronze', 'journalEntries', 1),
  define('reviewer', 'Reviewer', 'Review 25 journal entries.', 'journal', 'silver', 'journalReviewed', 25),
  define('reflective', 'Reflective', 'Write 10 daily or weekly reviews.', 'journal', 'silver', 'reviewsWritten', 10),
  // Playbooks
  define('rulebook', 'Rulebook', 'Save a playbook version.', 'playbooks', 'bronze', 'playbookVersions', 1),
  define(
    'backtested',
    'Backtested',
    'Scan a playbook on generated markets.',
    'playbooks',
    'bronze',
    'playbookScans',
    1,
  ),
  // Consistency
  define('streak-3', 'Warming up', 'Reach a 3-day streak.', 'consistency', 'bronze', 'longestStreak', 3),
  define('streak-7', 'A week straight', 'Reach a 7-day streak.', 'consistency', 'silver', 'longestStreak', 7),
  define('streak-30', 'Habit', 'Reach a 30-day streak.', 'consistency', 'gold', 'longestStreak', 30),
  define('fifty-goals', 'Goal getter', 'Meet your daily goal on 50 days.', 'consistency', 'silver', 'goalDays', 50),
  define('twenty-five-hours', 'Time in', 'Spend 25 hours of active study.', 'consistency', 'gold', 'activeHours', 25),
  // Mastery
  define('ten-practising', 'Getting a feel', 'Practise 10 concepts.', 'mastery', 'bronze', 'conceptsPractising', 10),
  define('first-proficient', 'Proficient', 'Make a concept proficient.', 'mastery', 'bronze', 'conceptsProficient', 1),
  define(
    'twenty-five-proficient',
    'Broad base',
    'Make 25 concepts proficient.',
    'mastery',
    'silver',
    'conceptsProficient',
    25,
  ),
  define('first-mastered', 'Mastered', 'Master a concept.', 'mastery', 'silver', 'conceptsMastered', 1),
  define(
    'institutional',
    'Institutional',
    'Take a concept to the institutional level.',
    'mastery',
    'gold',
    'conceptsInstitutional',
    1,
  ),
];

/** Every achievement with its progress, given the facts and the unlock times stored. */
export function achievementStatuses(
  facts: ProgressFacts,
  unlocked: ReadonlyMap<string, UtcMs>,
  catalog: readonly AchievementDefinition[] = ACHIEVEMENTS,
): AchievementStatus[] {
  return catalog.map((definition) => {
    const current = facts[definition.rule.metric];
    const unlockedAt = unlocked.get(definition.id) ?? null;
    return {
      definition,
      current,
      progress: Math.min(1, current / definition.rule.target),
      unlocked: unlockedAt !== null,
      unlockedAt,
    };
  });
}

/** Achievements the facts reach that are not stored yet. */
export function newlyUnlocked(
  facts: ProgressFacts,
  unlocked: ReadonlySet<string>,
  catalog: readonly AchievementDefinition[] = ACHIEVEMENTS,
): AchievementDefinition[] {
  return catalog.filter(
    (definition) => !unlocked.has(definition.id) && facts[definition.rule.metric] >= definition.rule.target,
  );
}

/** The locked achievements nearest to unlocking, for "up next". */
export function nextAchievements(statuses: readonly AchievementStatus[], limit = 3): AchievementStatus[] {
  return statuses
    .filter((status) => !status.unlocked && status.current > 0)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, limit);
}
