/**
 * Runtime behaviour of the boundary schemas: valid input parses, invalid input is rejected
 * with a useful path.
 */

import { describe, expect, it } from 'vitest';
import { MARKET_CONDITIONS, EXAMPLE_ARCHETYPES } from '@/engines/core';
import {
  BackupManifestSchema,
  ChartContextSchema,
  ConceptConditionsFileSchema,
  ConceptExamplesFileSchema,
  DIRECTIVE_ATTRIBUTE_SCHEMAS,
  GeometrySchema,
  ScenarioRecipeSchema,
  UnlockRuleSchema,
} from '@/schemas';

const behaviour = {
  behaviour: 'Equal highs form more slowly and are swept less often.',
  parameterAdjustments: {},
  reliabilityTier: 'moderate',
  riskNotes: '',
  exampleSlotIds: [],
};

const slot = (archetype: string, index: number) => ({
  id: `slot-${index}`,
  archetype,
  condition: 'bull',
  recipeId: 'eqh-sweep-ny-open',
  seeds: [index + 1],
  primaryTimeframe: 'M15',
  timeframes: ['H4', 'M15'],
  objective: 'Recognise the engineered equal highs before the sweep.',
  narrative: [],
  qaStatus: 'pending',
});

const recipe = {
  id: 'eqh-sweep-ny-open',
  title: 'Equal highs swept at the New York open',
  version: 1,
  description: null,
  conceptIds: ['engineered-equal-highs'],
  orientation: 'fixed',
  instrumentProfile: 'fx-major',
  horizon: { contextTimeframe: 'D1', contextBars: 60, focusTimeframe: 'M1', focusBars: 2880, focusPlacement: 'end' },
  regimeScript: [{ regime: 'range', timeframe: 'H1', bars: 48, driftAtrPerBar: null, volatilityMultiplier: null }],
  sessionProfileId: 'ny-clock-default',
  events: [
    {
      id: 'build',
      type: 'build-liquidity',
      anchor: { type: 'session', sessionId: 'london', offsetMinutes: 0, dayOffset: 0 },
      timeframe: 'M15',
      label: null,
      pattern: 'equal-highs',
      side: 'buy-side',
      tier: 'external',
      zone: 'premium',
      touches: 3,
      toleranceAtr: 0.1,
      durationBars: 24,
    },
    {
      id: 'sweep',
      type: 'take-liquidity',
      anchor: { type: 'after-event', eventId: 'build', bars: 6, timeframe: 'M15' },
      timeframe: 'M15',
      label: null,
      target: { type: 'event-output', eventId: 'build' },
      resolution: 'sweep',
      hybridSequence: null,
      penetrationAtr: [0.1, 0.4],
      closesBeyond: [0, 0],
      resolveWithinBars: 3,
    },
  ],
  news: [],
  correlated: null,
  constraints: [{ type: 'equal-levels', eventId: 'build', toleranceAtr: 0.1 }],
  labels: ['pool', 'event', 'structure'],
};

describe('content schemas', () => {
  it('requires all 14 market conditions in conditions.yaml', () => {
    const full = Object.fromEntries(MARKET_CONDITIONS.map((condition) => [condition, behaviour]));
    expect(ConceptConditionsFileSchema.safeParse(full).success).toBe(true);

    const { news: _omitted, ...missingNews } = full;
    const result = ConceptConditionsFileSchema.safeParse(missingNews);
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path.includes('news'))).toBe(true);
  });

  it('requires all nine archetypes in examples.yaml', () => {
    const complete = { examples: EXAMPLE_ARCHETYPES.map(slot) };
    expect(ConceptExamplesFileSchema.safeParse(complete).success).toBe(true);

    const withoutTrap = { examples: EXAMPLE_ARCHETYPES.filter((a) => a !== 'trap').map(slot) };
    const result = ConceptExamplesFileSchema.safeParse(withoutTrap);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('trap');
  });

  it('accepts a valid recipe and rejects an anchor to an unknown event', () => {
    expect(ScenarioRecipeSchema.safeParse(recipe).success).toBe(true);

    const broken = structuredClone(recipe);
    broken.events[1]!.anchor = { type: 'after-event', eventId: 'missing', bars: 6, timeframe: 'M15' };
    const result = ScenarioRecipeSchema.safeParse(broken);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['events', 1, 'anchor']);
  });

  it('parses nested unlock rules', () => {
    const rule = {
      op: 'all',
      children: [
        { op: 'leaf', leaf: { type: 'lesson-completed', lessonId: 'what-is-liquidity' } },
        { op: 'not', child: { op: 'leaf', leaf: { type: 'tested-out', conceptId: 'liquidity-sweeps' } } },
      ],
    };
    expect(UnlockRuleSchema.safeParse(rule).success).toBe(true);
    expect(UnlockRuleSchema.safeParse({ op: 'leaf', leaf: { type: 'unknown' } }).success).toBe(false);
  });

  it('parses directive attributes into typed values', () => {
    const parsed = DIRECTIVE_ATTRIBUTE_SCHEMAS.scenario.parse({
      recipe: 'eqh-sweep-ny-open',
      seed: '4821',
      tf: 'H4, M15',
    });
    expect(parsed).toEqual({
      recipe: 'eqh-sweep-ny-open',
      seed: 4821,
      timeframes: ['H4', 'M15'],
      overlays: ['liquidity', 'structure'],
      height: null,
      cursorEvent: null,
      narrative: null,
    });
    expect(DIRECTIVE_ATTRIBUTE_SCHEMAS.scenario.safeParse({ recipe: 'x', seed: '1', tf: 'H3' }).success).toBe(false);
  });
});

describe('boundary schemas', () => {
  it('decodes a scenario deep link', () => {
    const params = Object.fromEntries(
      new URLSearchParams(
        'src=scenario&recipe=eqh-sweep-ny-open&seed=4821&tf=H4,M15,M1&ov=liquidity,structure&t=1718022600&mode=replay',
      ),
    );
    const context = ChartContextSchema.parse(params);
    expect(context.source).toEqual({
      type: 'scenario',
      scenario: { recipeId: 'eqh-sweep-ny-open', seed: 4821, condition: null, archetype: null, generatorVersion: null },
    });
    expect(context.timeframes).toEqual(['H4', 'M15', 'M1']);
    expect(context.cursor).toBe(1718022600000);
    expect(context.mode).toBe('replay');
  });

  it('rejects a scenario link without a seed', () => {
    expect(ChartContextSchema.safeParse({ src: 'scenario', recipe: 'eqh-sweep-ny-open', tf: 'M15' }).success).toBe(
      false,
    );
  });

  it('validates geometry and backup manifests', () => {
    expect(GeometrySchema.safeParse({ type: 'zone', top: 2, bottom: 1, from: 0, to: null, midline: 1.5 }).success).toBe(
      true,
    );
    expect(
      BackupManifestSchema.safeParse({
        format: 'ila-backup',
        formatVersion: 1,
        createdAt: '2026-12-15T09:00:00+02:00',
        appVersion: '0.2.0',
        schemaVersion: 1,
        contentVersion: '0.1.0+abc123',
        profileIds: ['3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90'],
        tableCounts: { journalEntries: 12 },
        attachmentCount: 3,
        datasetChunkCount: 0,
      }).success,
    ).toBe(true);
  });
});
