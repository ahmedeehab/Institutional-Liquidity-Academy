/**
 * Reading mastery across concepts: the domain radar (13 domains, each concept weighted by how many concepts build on
 * it), the competency matrix by archetype, condition or timeframe, and the weak spots to work on next.
 */

import {
  EXAMPLE_ARCHETYPES,
  MARKET_CONDITIONS,
  TIMEFRAME_IDS,
  type ConceptId,
  type DomainId,
  type UtcMs,
} from '../core';
import { DEFAULT_MASTERY_CONFIG } from './config';
import { atLeast } from './model';
import type { ConceptMastery, CoverageCell, DomainMastery, MasteryModelConfig, WeakSpot } from './types';

const DAY_MS = 86_400_000;
/** Practised concepts untouched for this long are stale. */
export const STALE_DAYS = 30;
/** Below this p, with a few answers in, a concept's accuracy is the problem. */
export const LOW_P = 0.5;
const LOW_P_MIN_EVIDENCE = 3;

export interface ConceptRef {
  id: ConceptId;
  domainIds: readonly string[];
  prerequisites: readonly ConceptId[];
}

/** 1 + how many concepts list each concept as a prerequisite. */
export function dependentWeights(concepts: readonly ConceptRef[]): Map<ConceptId, number> {
  const weights = new Map<ConceptId, number>(concepts.map((concept) => [concept.id, 1]));
  for (const concept of concepts)
    for (const prerequisite of concept.prerequisites)
      if (weights.has(prerequisite)) weights.set(prerequisite, weights.get(prerequisite)! + 1);
  return weights;
}

/** Each domain's weighted mean p (concepts never practised count as 0), in the order of `domainIds`. */
export function domainScores(
  concepts: readonly ConceptRef[],
  mastery: ReadonlyMap<ConceptId, ConceptMastery>,
  domainIds: readonly DomainId[],
): DomainMastery[] {
  const weights = dependentWeights(concepts);
  return domainIds.map((domainId) => {
    let weighted = 0;
    let total = 0;
    let count = 0;
    let practised = 0;
    for (const concept of concepts) {
      if (!concept.domainIds.includes(domainId)) continue;
      const weight = weights.get(concept.id) ?? 1;
      const state = mastery.get(concept.id);
      const scored = state !== undefined && state.evidenceCount > 0;
      weighted += weight * (scored ? state.p : 0);
      total += weight;
      count++;
      if (scored) practised++;
    }
    return { domainId, score: total > 0 ? weighted / total : 0, conceptCount: count, practised };
  });
}

export const COVERAGE_AXES = ['archetype', 'condition', 'timeframe'] as const;
export type CoverageAxis = (typeof COVERAGE_AXES)[number];

export const AXIS_VALUES: Record<CoverageAxis, readonly string[]> = {
  archetype: EXAMPLE_ARCHETYPES,
  condition: MARKET_CONDITIONS,
  timeframe: TIMEFRAME_IDS,
};

/** A concept's coverage cells on one axis. */
export function coverageOf(state: ConceptMastery, axis: CoverageAxis): Partial<Record<string, CoverageCell>> {
  return axis === 'archetype' ? state.byArchetype : axis === 'condition' ? state.byCondition : state.byTimeframe;
}

/** The axis values any concept has evidence on, in the axis's own order (the matrix's columns). */
export function coveredValues(states: Iterable<ConceptMastery>, axis: CoverageAxis): string[] {
  const seen = new Set<string>();
  for (const state of states) for (const key of Object.keys(coverageOf(state, axis))) seen.add(key);
  return AXIS_VALUES[axis].filter((value) => seen.has(value));
}

const REASON_ORDER: Record<WeakSpot['reason'], number> = {
  'low-accuracy': 0,
  'missing-archetypes': 1,
  stale: 2,
  'missing-conditions': 3,
  'not-practised': 4,
};

/** Concepts to work on, most pressing first. */
export function weakSpots(
  mastery: Iterable<ConceptMastery>,
  now: UtcMs,
  limit = 8,
  config: MasteryModelConfig = DEFAULT_MASTERY_CONFIG,
): WeakSpot[] {
  const spots: WeakSpot[] = [];
  const { proficient, mastered } = config.gates;
  for (const state of mastery) {
    const spot = (reason: WeakSpot['reason'], missing: string[] = []) =>
      spots.push({ conceptId: state.conceptId, p: state.p, level: state.level, reason, missing });
    if (state.level === 'unseen') continue;
    if (state.level === 'introduced') {
      spot('not-practised');
      continue;
    }
    if (state.p < LOW_P && state.evidenceCount >= LOW_P_MIN_EVIDENCE) {
      spot('low-accuracy');
      continue;
    }
    if (state.lastEvidenceAt !== null && now - state.lastEvidenceAt > STALE_DAYS * DAY_MS) {
      spot('stale');
      continue;
    }
    if (state.level === 'practising' && state.p >= proficient.minP) {
      const right = new Set(
        Object.entries(state.byArchetype)
          .filter(([, cell]) => cell && cell.correct > 0)
          .map(([key]) => key),
      );
      const missing = proficient.requiredArchetypes.filter((archetype) => !right.has(archetype));
      if (missing.length > 0 || right.size < proficient.minArchetypes) {
        spot(
          'missing-archetypes',
          missing.length > 0 ? missing : EXAMPLE_ARCHETYPES.filter((archetype) => !right.has(archetype)).slice(0, 3),
        );
        continue;
      }
    }
    if (state.level === 'proficient') {
      const right = Object.values(state.byCondition).filter((cell) => cell && cell.correct > 0).length;
      if (right < mastered.minConditions)
        spot(
          'missing-conditions',
          MARKET_CONDITIONS.filter((condition) => !(state.byCondition[condition]?.correct ?? 0)).slice(0, 3),
        );
    }
  }
  return spots.sort((a, b) => REASON_ORDER[a.reason] - REASON_ORDER[b.reason] || a.p - b.p).slice(0, limit);
}

/** Concepts at each level, from unseen (concepts without a record) up. */
export function levelCounts(
  conceptIds: readonly ConceptId[],
  mastery: ReadonlyMap<ConceptId, ConceptMastery>,
): Record<ConceptMastery['level'], number> {
  const counts = { unseen: 0, introduced: 0, practising: 0, proficient: 0, mastered: 0, institutional: 0 };
  for (const id of conceptIds) counts[mastery.get(id)?.level ?? 'unseen']++;
  return counts;
}

/** How many of the states are at the level or above. */
export function countAtLeast(states: Iterable<ConceptMastery>, minimum: ConceptMastery['level']): number {
  let count = 0;
  for (const state of states) if (atLeast(state.level, minimum)) count++;
  return count;
}
