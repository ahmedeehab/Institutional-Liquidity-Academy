/**
 * Learning statements read as mastery evidence (Blueprint §16.1 → §16.2): one piece of evidence per concept a
 * statement names. What counts as right depends on the source: a lab round at its pass score, a simulator trade at a
 * good process score, a question by its key.
 */

import type { LearningStatement } from '../progress/types';
import { DEFAULT_MASTERY_CONFIG } from './config';
import type { MasteryEvidence, MasteryEvidenceType, MasteryModelConfig } from './types';

/** Question types answered on a chart: they count as chart recognition. */
const CHART_QUESTION_TYPES = new Set([
  'classify-event',
  'grade-setup',
  'chart-tap',
  'chart-draw',
  'scenario-predict',
  'error-spot',
]);

/** The question type a practice answer recorded, if it did. */
export function answerType(statement: LearningStatement): string | null {
  const response = statement.result.response;
  if (typeof response !== 'object' || response === null || !('type' in response)) return null;
  return typeof response.type === 'string' ? response.type : null;
}

function evidenceType(statement: LearningStatement): MasteryEvidenceType | null {
  const { verb, objectType, context } = statement;
  if (objectType === 'concept' && verb === 'viewed') return 'lesson-view';
  if (objectType === 'lesson' && (verb === 'viewed' || verb === 'completed' || verb === 'started'))
    return 'lesson-view';
  if (objectType === 'question' && verb === 'answered') {
    if (context.source === 'lesson') return 'checkpoint';
    return CHART_QUESTION_TYPES.has(answerType(statement) ?? '') ? 'quiz-chart' : 'quiz-choice';
  }
  if ((objectType === 'scenario' || objectType === 'drill') && verb === 'scored') return 'drill';
  if (objectType === 'trade' && verb === 'traded') return 'simulator-trade';
  if (objectType === 'trade' && verb === 'reviewed') return 'journal-trade';
  if (objectType === 'card' && verb === 'reviewed') return 'flashcard';
  return null;
}

function isCorrect(statement: LearningStatement, type: MasteryEvidenceType, config: MasteryModelConfig): boolean {
  const { result } = statement;
  if (type === 'lesson-view') return true;
  if (type === 'simulator-trade') return result.score !== null && result.score * 100 >= config.goodProcess;
  if (type === 'journal-trade') return result.score !== null && result.score >= 0.8;
  if (result.success !== null) return result.success;
  return result.score !== null && result.score >= 0.7;
}

/** Every concept's evidence from the statements, in time order. */
export function evidenceFrom(
  statements: readonly LearningStatement[],
  config: MasteryModelConfig = DEFAULT_MASTERY_CONFIG,
): MasteryEvidence[] {
  const out: MasteryEvidence[] = [];
  for (const statement of statements) {
    const type = evidenceType(statement);
    if (!type) continue;
    const correct = isCorrect(statement, type, config);
    for (const conceptId of statement.conceptIds)
      out.push({
        conceptId,
        type,
        correct,
        score: statement.result.score,
        archetype: statement.context.archetype,
        condition: statement.context.condition,
        timeframe: statement.context.timeframe,
        at: statement.at,
      });
  }
  return out.sort((a, b) => a.at - b.at);
}
