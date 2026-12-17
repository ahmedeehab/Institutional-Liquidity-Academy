/**
 * The mastery model's defaults (Blueprint §16.2: "parameters per evidence type, stored in config"). Chart recognition
 * (the lab, chart questions) and simulator trades are harder to guess than multiple choice, so they carry lower
 * guess rates and move p further; messy, failed, trap and multi-inducement examples count more than clean ones.
 */

import type { MasteryModelConfig } from './types';

export const MASTERY_MODEL_VERSION = '1.0.0';

export const DEFAULT_MASTERY_CONFIG: MasteryModelConfig = {
  pInit: 0.1,
  bkt: {
    'quiz-choice': { pInit: 0.1, pLearn: 0.08, pSlip: 0.1, pGuess: 0.25 },
    checkpoint: { pInit: 0.1, pLearn: 0.08, pSlip: 0.1, pGuess: 0.25 },
    'quiz-chart': { pInit: 0.1, pLearn: 0.1, pSlip: 0.1, pGuess: 0.12 },
    drill: { pInit: 0.1, pLearn: 0.12, pSlip: 0.1, pGuess: 0.08 },
    'simulator-trade': { pInit: 0.1, pLearn: 0.1, pSlip: 0.15, pGuess: 0.08 },
    flashcard: { pInit: 0.1, pLearn: 0.05, pSlip: 0.1, pGuess: 0.3 },
  },
  archetypeWeights: {
    clean: 0.7,
    complex: 0.85,
    messy: 1,
    failed: 1,
    trap: 1,
    advanced: 0.9,
    'multi-timeframe': 0.9,
    'multi-liquidity': 0.9,
    'multi-inducement': 1,
  },
  goodProcess: 70,
  gates: {
    proficient: { minP: 0.8, minArchetypes: 5, requiredArchetypes: ['failed', 'trap'] },
    mastered: { minConditions: 4, minTimeframes: 3, minStabilityDays: 21 },
    institutional: { minTrades: 10, minAverageProcess: 80 },
  },
};

/** The share of an update evidence without an archetype (a definition question, a journal entry) makes. */
export const NO_ARCHETYPE_WEIGHT = 0.8;
