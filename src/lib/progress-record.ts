/**
 * Recording learning from pages: a concept opened, a practice question answered, a flashcard rated. Pages call these
 * and move on; the call waits for the active profile (boot may still be loading it), then loads the writer on demand,
 * so a page carries only this small module. Without a profile nothing is recorded.
 */

import type { ProfileId } from '@/engines/core';
import { logger } from '@/lib/diagnostics';
import { useProfileStore } from '@/stores/profile-store';
import type * as ProgressLog from './progress-log';
import type { CardReviewInput, LessonProgressInput, PracticeAnswerInput } from './progress-log';

const log = logger('progress');
const PROFILE_WAIT_MS = 20_000;

export interface ProgressContext {
  profileId: ProfileId;
  zone: string;
  goalMinutes: number;
}

function readyContext(): ProgressContext | null {
  const state = useProfileStore.getState();
  if (state.status !== 'ready' || !state.activeProfileId || !state.profile) return null;
  return {
    profileId: state.activeProfileId,
    zone: state.profile.preferences.displayTimeZone,
    goalMinutes: state.profile.preferences.dailyGoalMinutes,
  };
}

/** The active profile once boot has loaded it; null when there is none. */
export function whenProfileReady(timeoutMs = PROFILE_WAIT_MS): Promise<ProgressContext | null> {
  const ready = readyContext();
  if (ready) return Promise.resolve(ready);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: ProgressContext | null) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      clearTimeout(timer);
      resolve(value);
    };
    const unsubscribe = useProfileStore.subscribe((state) => {
      if (state.status === 'ready') finish(readyContext());
      else if (state.status === 'no-profile' || state.status === 'error') finish(null);
    });
    const timer = setTimeout(() => finish(readyContext()), timeoutMs);
  });
}

async function run(what: string, write: (writer: typeof ProgressLog, context: ProgressContext) => Promise<void>) {
  try {
    const context = await whenProfileReady();
    if (!context) return;
    const writer = await import('./progress-log');
    await write(writer, context);
  } catch (error) {
    log.warn(`could not record ${what}`, { error: error instanceof Error ? error.message : String(error) });
  }
}

/** A concept page was opened (recorded once a day per concept: it introduces the concept). */
export function recordConceptView(conceptId: string): Promise<void> {
  return run('a concept view', (writer, context) => writer.logConceptView(context, conceptId));
}

/** A lesson was opened or completed. */
export function recordLessonProgress(input: LessonProgressInput): Promise<void> {
  return run('lesson progress', (writer, context) => writer.logLessonProgress(context, input));
}

/** A practice question was checked. */
export function recordPracticeAnswer(input: PracticeAnswerInput): Promise<void> {
  return run('a practice answer', (writer, context) => writer.logPracticeAnswer(context, input));
}

/** A quiz ended before every item was answered (time ran out, or the learner finished early). */
export function recordQuizFinish(attemptId: string): Promise<void> {
  return run('a finished quiz', (writer, context) => writer.finishQuizAttempt(context, attemptId));
}

/** A flashcard was rated. */
export function recordCardReview(input: CardReviewInput): Promise<void> {
  return run('a card review', (writer, context) => writer.logCardReview(context, input));
}
