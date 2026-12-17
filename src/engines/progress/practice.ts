/**
 * Quiz and practice history: each attempt with what was answered and how, totals with an interval on the accuracy,
 * and the questions most often missed. The first answer to each question in an attempt is the one that counts;
 * a retry after the explanation is practice, not evidence.
 */

import type { UtcMs } from '../core';
import { wilson } from '../statistics/summary';
import type { AttemptInput } from './inputs';
import type { PracticeAttemptSummary, PracticeItemResult, PracticeStats, QuestionHistory } from './types';

/** An attempt left this long without an answer counts as abandoned. */
export const ABANDON_AFTER_MS = 12 * 3_600_000;
/** How many missed questions the history lists. */
export const MISSED_LIMIT = 10;

type Response = AttemptInput['responses'][number];

/** The first response to each item, in answer order. */
export function firstResponses(attempt: AttemptInput): Response[] {
  const seen = new Set<string>();
  const first: Response[] = [];
  for (const response of attempt.responses) {
    if (seen.has(response.instanceId)) continue;
    seen.add(response.instanceId);
    first.push(response);
  }
  return first;
}

/** Markdown as one line of plain text (for stems in lists). */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function attemptSummary(attempt: AttemptInput, now: UtcMs): PracticeAttemptSummary {
  const items = new Map(attempt.assembled.items.map((item) => [item.instanceId, item]));
  const results: PracticeItemResult[] = [];
  for (const response of firstResponses(attempt)) {
    const item = items.get(response.instanceId);
    if (!item) continue;
    results.push({
      instanceId: item.instanceId,
      questionId: item.questionId,
      type: item.type,
      conceptIds: [...item.tags.conceptIds],
      correct: response.correct,
      timeMs: response.timeMs,
      stem: plainText(item.stem),
    });
  }
  const correct = results.filter((result) => result.correct).length;
  const total = attempt.assembled.items.length;
  const conceptIds = [...new Set(attempt.assembled.items.flatMap((item) => item.tags.conceptIds))];
  const lastAt = attempt.finishedAt ?? attempt.startedAt + results.reduce((sum, result) => sum + result.timeMs, 0);
  const status = attempt.status === 'in-progress' && now - lastAt > ABANDON_AFTER_MS ? 'abandoned' : attempt.status;
  const scoreBase = status === 'finished' ? total : results.length;
  return {
    id: attempt.id,
    quizId: attempt.quizId,
    title: attempt.assembled.title,
    mode: attempt.mode,
    conceptIds,
    startedAt: attempt.startedAt,
    finishedAt: attempt.finishedAt,
    status,
    answered: results.length,
    total,
    correct,
    score: scoreBase > 0 ? Math.round((correct / scoreBase) * 100) : null,
    items: results,
  };
}

export function practiceStats(attempts: readonly AttemptInput[], now: UtcMs): PracticeStats {
  const summaries = attempts.map((attempt) => attemptSummary(attempt, now)).sort((a, b) => b.startedAt - a.startedAt);
  const byType: PracticeStats['byType'] = {};
  const history = new Map<string, QuestionHistory>();
  let questions = 0;
  let correct = 0;
  let perfect = 0;
  for (const summary of summaries) {
    if (summary.status === 'finished' && summary.total > 0 && summary.correct === summary.total) perfect++;
    for (const item of summary.items) {
      questions++;
      if (item.correct) correct++;
      const cell = (byType[item.type] ??= { answered: 0, correct: 0 });
      cell.answered++;
      if (item.correct) cell.correct++;
      const key = item.questionId ?? `${summary.quizId ?? summary.id}:${item.instanceId}`;
      const at = summary.finishedAt ?? summary.startedAt;
      const entry = history.get(key);
      if (entry) {
        entry.attempts++;
        if (item.correct) entry.correct++;
        entry.lastAt = Math.max(entry.lastAt, at);
      } else {
        history.set(key, {
          questionId: key,
          stem: item.stem,
          conceptIds: item.conceptIds,
          type: item.type,
          attempts: 1,
          correct: item.correct ? 1 : 0,
          lastAt: at,
        });
      }
    }
  }
  const missed = [...history.values()]
    .filter((entry) => entry.correct < entry.attempts)
    .sort(
      (a, b) =>
        b.attempts - b.correct - (a.attempts - a.correct) ||
        a.correct / a.attempts - b.correct / b.attempts ||
        b.lastAt - a.lastAt,
    )
    .slice(0, MISSED_LIMIT);
  return {
    attempts: summaries,
    questions,
    correct,
    accuracy: questions > 0 ? wilson(correct, questions) : null,
    distinctQuestions: history.size,
    perfectAttempts: perfect,
    byType,
    missed,
  };
}
