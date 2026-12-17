/**
 * Scoring for the text question types. Single choice and true or false are right or wrong; multi-select earns
 * partial credit (each correct pick counts, each wrong pick takes one back) but is correct only when the picks match
 * the key exactly.
 */

import type { QuestionInstance, QuestionResponse } from './types';

export interface ItemScore {
  /** 0 to 1, before points. */
  score: number;
  correct: boolean;
  /** The authored feedback of the option chosen, when it has one. */
  feedback: string;
}

export function scoreTextResponse(instance: QuestionInstance, response: QuestionResponse): ItemScore {
  const key = instance.answerKey;
  const feedbackOf = (id: string) => instance.options.find((option) => option.id === id)?.feedback ?? '';
  if (key.type === 'single-choice' && response.type === 'single-choice') {
    const correct = response.optionId === key.optionId;
    return { score: correct ? 1 : 0, correct, feedback: correct ? '' : feedbackOf(response.optionId) };
  }
  if (key.type === 'multi-select' && response.type === 'multi-select') {
    const wanted = new Set(key.optionIds);
    const picked = new Set(response.optionIds);
    const hits = [...picked].filter((id) => wanted.has(id)).length;
    const misses = picked.size - hits;
    const correct = hits === wanted.size && misses === 0;
    const wrong = [...picked]
      .filter((id) => !wanted.has(id))
      .map(feedbackOf)
      .filter(Boolean);
    return {
      score: wanted.size === 0 ? 0 : Math.max(0, (hits - misses) / wanted.size),
      correct,
      feedback: wrong.join(' '),
    };
  }
  if (key.type === 'true-false' && response.type === 'true-false') {
    const correct = response.value === key.value;
    return { score: correct ? 1 : 0, correct, feedback: '' };
  }
  return { score: 0, correct: false, feedback: '' };
}

/** Percent of points earned, rounded. */
export function percentOf(points: number, maxPoints: number): number {
  return maxPoints > 0 ? Math.round((points / maxPoints) * 100) : 0;
}
