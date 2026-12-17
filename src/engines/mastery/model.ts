/**
 * Bayesian knowledge tracing with breadth gates (Blueprint §16.2). Each concept's evidence is replayed in time order:
 * p moves by the evidence type's parameters, scaled by how hard the example's archetype is, and the level follows
 * from p and from how widely the concept has been recognized — archetypes (failed and trap among them), market
 * conditions and timeframes, retention over time, and finally simulator trades taken with a good process.
 */

import type { ConceptId, Probability, UtcMs } from '../core';
import { DEFAULT_MASTERY_CONFIG, NO_ARCHETYPE_WEIGHT } from './config';
import { evidenceFrom } from './evidence';
import type { LearningStatement } from '../progress/types';
import {
  MASTERY_LEVELS,
  type BktParams,
  type ConceptMastery,
  type CoverageCell,
  type LevelReached,
  type MasteryEvidence,
  type MasteryEvidenceType,
  type MasteryLevel,
  type MasteryModelConfig,
} from './types';

const DAY_MS = 86_400_000;
const P_FLOOR = 0.001;
const P_CEILING = 0.999;

/** Evidence that counts towards the breadth of a concept: answers and trades, not views, self-rated cards or journals. */
const COVERAGE_TYPES = new Set<MasteryEvidenceType>([
  'checkpoint',
  'quiz-choice',
  'quiz-chart',
  'drill',
  'simulator-trade',
]);

export function levelRank(level: MasteryLevel): number {
  return MASTERY_LEVELS.indexOf(level);
}

export function atLeast(level: MasteryLevel, minimum: MasteryLevel): boolean {
  return levelRank(level) >= levelRank(minimum);
}

/**
 * One knowledge-tracing step. The posterior given the answer is blended with the prior by `weight` (an easy clean
 * example moves p less than a trap), then the chance of having learned from the attempt is applied.
 */
export function bktUpdate(p: Probability, correct: boolean, params: BktParams, weight = 1): Probability {
  const { pSlip, pGuess, pLearn } = params;
  const posterior = correct
    ? (p * (1 - pSlip)) / (p * (1 - pSlip) + (1 - p) * pGuess)
    : (p * pSlip) / (p * pSlip + (1 - p) * (1 - pGuess));
  const blended = p + weight * (posterior - p);
  const learned = blended + (1 - blended) * pLearn * weight;
  return Math.min(P_CEILING, Math.max(P_FLOOR, learned));
}

function touch<K extends string>(cells: Partial<Record<K, CoverageCell>>, key: K, correct: boolean, at: UtcMs) {
  const cell = (cells[key] ??= { attempts: 0, correct: 0, lastAt: null });
  cell.attempts++;
  if (correct) cell.correct++;
  cell.lastAt = at;
}

function rightCount(cells: Partial<Record<string, CoverageCell>>): Set<string> {
  const keys = new Set<string>();
  for (const [key, cell] of Object.entries(cells)) if (cell && cell.correct > 0) keys.add(key);
  return keys;
}

/** The level the gates allow for a concept's state (its `level` field is ignored). */
export function levelOf(
  state: Omit<ConceptMastery, 'level'>,
  config: MasteryModelConfig,
  viewed: boolean,
): MasteryLevel {
  if (state.evidenceCount === 0) return viewed ? 'introduced' : 'unseen';
  const { proficient, mastered, institutional } = config.gates;
  const archetypes = rightCount(state.byArchetype);
  if (
    state.p < proficient.minP ||
    archetypes.size < proficient.minArchetypes ||
    !proficient.requiredArchetypes.every((archetype) => archetypes.has(archetype))
  )
    return 'practising';
  const stability = state.retentionStabilityDays ?? state.retentionSpanDays ?? 0;
  if (
    rightCount(state.byCondition).size < mastered.minConditions ||
    rightCount(state.byTimeframe).size < mastered.minTimeframes ||
    stability < mastered.minStabilityDays
  )
    return 'proficient';
  if (
    state.simTrades < institutional.minTrades ||
    state.simAverageProcess === null ||
    state.simAverageProcess < institutional.minAverageProcess
  )
    return 'mastered';
  return 'institutional';
}

export function emptyMastery(
  conceptId: ConceptId,
  config: MasteryModelConfig = DEFAULT_MASTERY_CONFIG,
): ConceptMastery {
  return {
    conceptId,
    p: config.pInit,
    level: 'unseen',
    evidenceCount: 0,
    correctCount: 0,
    firstSeenAt: null,
    lastEvidenceAt: null,
    retentionSpanDays: null,
    byArchetype: {},
    byCondition: {},
    byTimeframe: {},
    retentionStabilityDays: null,
    simTrades: 0,
    simAverageProcess: null,
    updatedAt: 0,
  };
}

/** One concept's mastery from its evidence (any order), and when it first reached each level. */
export function replayConcept(
  conceptId: ConceptId,
  evidence: readonly MasteryEvidence[],
  config: MasteryModelConfig = DEFAULT_MASTERY_CONFIG,
  stabilityDays: number | null = null,
): { mastery: ConceptMastery; reached: LevelReached[] } {
  const state = emptyMastery(conceptId, config);
  state.retentionStabilityDays = stabilityDays;
  const reached: LevelReached[] = [];
  let viewed = false;
  let best = 0;
  let firstRight: UtcMs | null = null;
  let lastRight: UtcMs | null = null;
  let processSum = 0;
  let processCount = 0;
  const ordered = [...evidence].sort((a, b) => a.at - b.at);
  for (const item of ordered) {
    state.firstSeenAt ??= item.at;
    if (item.type === 'lesson-view') {
      viewed = true;
    } else {
      state.evidenceCount++;
      state.lastEvidenceAt = item.at;
      if (item.correct) {
        state.correctCount++;
        firstRight ??= item.at;
        lastRight = item.at;
      }
      const params = config.bkt[item.type];
      if (params) {
        const weight = item.archetype ? config.archetypeWeights[item.archetype] : NO_ARCHETYPE_WEIGHT;
        state.p = bktUpdate(state.p, item.correct, params, weight);
      }
      if (COVERAGE_TYPES.has(item.type)) {
        if (item.archetype) touch(state.byArchetype, item.archetype, item.correct, item.at);
        if (item.condition) touch(state.byCondition, item.condition, item.correct, item.at);
        if (item.timeframe) touch(state.byTimeframe, item.timeframe, item.correct, item.at);
      }
      if (item.type === 'simulator-trade') {
        state.simTrades++;
        if (item.score !== null) {
          processSum += item.score * 100;
          processCount++;
        }
      }
    }
    state.simAverageProcess = processCount > 0 ? Math.round(processSum / processCount) : null;
    state.retentionSpanDays =
      firstRight !== null && lastRight !== null ? Math.floor((lastRight - firstRight) / DAY_MS) : null;
    state.level = levelOf(state, config, viewed);
    const rank = levelRank(state.level);
    for (let level = best + 1; level <= rank; level++)
      reached.push({ conceptId, level: MASTERY_LEVELS[level]!, at: item.at });
    best = Math.max(best, rank);
  }
  state.updatedAt = state.lastEvidenceAt ?? state.firstSeenAt ?? 0;
  return { mastery: state, reached };
}

/** Every concept's mastery from the learning record, with the levels reached along the way (in time order). */
export function computeMastery(
  statements: readonly LearningStatement[],
  config: MasteryModelConfig = DEFAULT_MASTERY_CONFIG,
  stability: ReadonlyMap<ConceptId, number> = new Map(),
): { concepts: Map<ConceptId, ConceptMastery>; reached: LevelReached[] } {
  const byConcept = new Map<ConceptId, MasteryEvidence[]>();
  for (const item of evidenceFrom(statements, config)) {
    const list = byConcept.get(item.conceptId);
    if (list) list.push(item);
    else byConcept.set(item.conceptId, [item]);
  }
  const concepts = new Map<ConceptId, ConceptMastery>();
  const reached: LevelReached[] = [];
  for (const [conceptId, evidence] of byConcept) {
    const result = replayConcept(conceptId, evidence, config, stability.get(conceptId) ?? null);
    concepts.set(conceptId, result.mastery);
    reached.push(...result.reached);
  }
  reached.sort((a, b) => a.at - b.at);
  return { concepts, reached };
}

/** Whether a stored mastery differs from a computed one in anything shown (so only changed records are written). */
export function masteryChanged(stored: ConceptMastery | undefined, computed: ConceptMastery): boolean {
  if (!stored) return true;
  return (
    stored.level !== computed.level ||
    Math.abs(stored.p - computed.p) > 1e-9 ||
    stored.evidenceCount !== computed.evidenceCount ||
    stored.correctCount !== computed.correctCount ||
    stored.updatedAt !== computed.updatedAt ||
    stored.simTrades !== computed.simTrades ||
    stored.retentionSpanDays !== computed.retentionSpanDays
  );
}
