/**
 * A run's settings in the URL: `lab`, `scope` ("all", "library:<id>" or "concept:<id>"), `level`, `condition`,
 * `rounds` and `seed`. The same settings always play the same markets, so a link replays a run exactly.
 */

import { LIBRARY_IDS, MARKET_CONDITIONS, type LibraryId, type MarketCondition } from '@/engines/core';
import {
  LAB_IDS,
  LAB_LEVELS,
  LAB_ROUND_COUNTS,
  type LabId,
  type LabLevel,
  type LabRunSettings,
  type LabScope,
} from '@/engines/lab/types';

export const DEFAULT_LEVEL: LabLevel = 'foundation';
export const DEFAULT_ROUNDS = LAB_ROUND_COUNTS[0];
const MAX_SEED = 2_147_483_647;

const isOneOf = <T extends string>(values: readonly T[], value: string | null): value is T =>
  value !== null && (values as readonly string[]).includes(value);

export function scopeToParam(scope: LabScope): string {
  return scope.kind === 'all'
    ? 'all'
    : scope.kind === 'library'
      ? `library:${scope.library}`
      : `concept:${scope.concept}`;
}

/** Parses a scope parameter; concept ids are checked later, against the chunks. */
export function scopeFromParam(value: string | null): LabScope | null {
  if (value === null || value === '' || value === 'all') return { kind: 'all' };
  const [kind, id = null] = value.split(':', 2);
  if (kind === 'library' && isOneOf<LibraryId>(LIBRARY_IDS, id)) return { kind: 'library', library: id };
  if (kind === 'concept' && id !== null && /^[a-z0-9-]+$/.test(id)) return { kind: 'concept', concept: id };
  return null;
}

export function settingsToQuery(settings: LabRunSettings) {
  return {
    lab: settings.lab,
    scope: scopeToParam(settings.scope),
    level: settings.level,
    condition: settings.condition ?? undefined,
    rounds: String(settings.rounds),
    seed: String(settings.seed),
  };
}

/** Settings read from a link: a link may leave the seed to the player. */
export type DraftSettings = Omit<LabRunSettings, 'seed'> & { seed: number | null };

/** Reads run settings from the query string; a missing seed is left to the caller (`seed: null`). */
export function settingsFromQuery(
  params: Pick<URLSearchParams, 'get'>,
): { ok: true; settings: DraftSettings } | { ok: false; message: string } {
  const lab = params.get('lab');
  if (!isOneOf<LabId>(LAB_IDS, lab)) return { ok: false, message: 'This link does not name a lab.' };
  const scope = scopeFromParam(params.get('scope'));
  if (!scope) return { ok: false, message: 'This link names concepts the lab does not know.' };
  const level = params.get('level') ?? DEFAULT_LEVEL;
  if (!isOneOf<LabLevel>(LAB_LEVELS, level)) return { ok: false, message: 'This link names an unknown level.' };
  const conditionParam = params.get('condition');
  const condition = conditionParam === null || conditionParam === '' ? null : conditionParam;
  if (condition !== null && !isOneOf<MarketCondition>(MARKET_CONDITIONS, condition))
    return { ok: false, message: 'This link names an unknown market condition.' };
  const rounds = Number(params.get('rounds') ?? DEFAULT_ROUNDS);
  if (!(LAB_ROUND_COUNTS as readonly number[]).includes(rounds))
    return { ok: false, message: `A run has ${LAB_ROUND_COUNTS.join(' or ')} rounds.` };
  const seedParam = params.get('seed');
  const seed = seedParam === null || seedParam === '' ? null : Number(seedParam);
  if (seed !== null && !(Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED))
    return { ok: false, message: 'This link has an invalid seed.' };
  return { ok: true, settings: { lab, scope, level, condition, rounds, seed } };
}

/** A fresh seed for a new run. */
export function newSeed(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! % MAX_SEED;
}
