/**
 * The compiled Entry Models library: the 20 models in their families, their model cards (window, timeframes, entry
 * type, checklist, stop, target and typical reward), their lookalike comparisons and glossary links, the recipe
 * shorthand they add (`overlap` and `entry`), and what their generated examples draw: the take inside the model's
 * window, the entry at the edge or the midpoint of its zone, and the unicorn where a breaker and a gap overlap.
 */

import { describe, expect, it } from 'vitest';
import { buildBreadcrumbs, routeChain } from '@/components/layout/breadcrumbs-model';
import { activeNav } from '@/config/navigation';
import { LIBRARY_INDEX_ROUTES } from '@/config/routes';
import { matchRoute } from '@/config/route-utils';
import {
  ENTRY_MODEL_CONCEPT_GROUPS,
  ENTRY_MODEL_CONCEPT_IDS,
  LIBRARY_FAMILIES,
  TIMEFRAME_IDS,
  libraryOfFamily,
} from '@/engines/core';
import { nyMinuteOfDay } from '@/engines/scenario/session-clock';
import { mainTake } from '@/engines/scenario/transform';
import { ScenarioRecipeSchema } from '@/schemas/content/scenario';
import { expandRecipe } from '../../scripts/content/recipes';
import { conceptBundle as bundle, libraryIndex as index, curatedExample } from '../helpers/library';

type Scenario = ReturnType<typeof curatedExample>;
type Annotation = Scenario['groundTruth']['annotations'][number];

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** New York minute of the model's own take: the first event marked with the concept's class. */
function takeMinute(id: string, scenario: Scenario): number {
  const label = capitalized(bundle(id).concept.classification.primary);
  const marks = scenario.groundTruth.annotations
    .flatMap((annotation) =>
      annotation.kind === 'event' && annotation.geometry.type === 'marker' && annotation.labels.short === label
        ? [annotation.geometry.point.time]
        : [],
    )
    .sort((a, b) => a - b);
  expect(marks.length, `${id} marks its take`).toBeGreaterThan(0);
  return nyMinuteOfDay(marks[0]!);
}

const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
/** The three house killzones and the New York PM session, which afternoon models trade the same way. */
const TRADING_WINDOWS = [
  ['02:00', '05:00'],
  ['07:00', '10:00'],
  ['10:00', '12:00'],
  ['13:30', '16:00'],
].map(([from, to]) => [minutes(from!), minutes(to!)] as const);

/** Models whose window is one session: the take must fall inside it. */
const SESSION_WINDOWS: Record<string, readonly [string, string]> = {
  'silver-bullet': ['10:00', '11:00'],
  'london-open-model': ['02:00', '05:00'],
  'power-of-three-daily': ['02:00', '05:00'],
  'ny-open-model': ['07:00', '10:00'],
  'london-close-reversal': ['10:00', '12:00'],
  'ny-pm-continuation': ['13:30', '16:00'],
};

function planEntry(scenario: Scenario): number {
  const entry = scenario.groundTruth.annotations.find((annotation) => annotation.id === 'plan-entry');
  if (entry?.kind !== 'note' || entry.geometry.type !== 'level') throw new Error('no plan entry');
  return entry.geometry.price;
}

/** The arrays price has traded into, as [label, bottom, top]. */
function tradedZones(scenario: Scenario) {
  return scenario.groundTruth.annotations.flatMap((annotation: Annotation) =>
    annotation.kind === 'pd-array' && annotation.state !== 'fresh' && annotation.geometry.type === 'zone'
      ? [{ label: annotation.labels.short, bottom: annotation.geometry.bottom, top: annotation.geometry.top }]
      : [],
  );
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('the entry models library', () => {
  it('has 22 models in four families (seven core ICT models, five of each other kind), all in the entry models library', () => {
    expect(ENTRY_MODEL_CONCEPT_IDS).toHaveLength(22);
    expect(Object.keys(ENTRY_MODEL_CONCEPT_GROUPS)).toEqual([...LIBRARY_FAMILIES['entry-models']]);
    for (const [family, ids] of Object.entries(ENTRY_MODEL_CONCEPT_GROUPS)) {
      expect(ids, family).toHaveLength(family === 'ict-model' ? 7 : 5);
      for (const id of ids) {
        const card = index.concepts.find((candidate) => candidate.id === id);
        expect(card?.family, id).toBe(family);
        expect(card?.library, id).toBe('entry-models');
      }
    }
    expect(libraryOfFamily('session-model')).toBe('entry-models');
    expect(index.concepts.filter((card) => card.library === 'entry-models')).toHaveLength(22);
  });

  it('classifies each model by its recipe’s main take', () => {
    const classes: Record<string, number> = {};
    for (const id of ENTRY_MODEL_CONCEPT_IDS) {
      const { concept, recipe } = bundle(id);
      expect(mainTake(recipe.events)?.resolution, id).toBe(concept.classification.primary);
      expect(concept.classification.intentNote.length, id).toBeGreaterThan(80);
      classes[concept.classification.primary] = (classes[concept.classification.primary] ?? 0) + 1;
    }
    expect(classes).toEqual({ sweep: 20, reclaim: 1, breakout: 1 });
  });

  it('gives every model a complete card', () => {
    const entryTypes: Record<string, number> = {};
    for (const id of ENTRY_MODEL_CONCEPT_IDS) {
      const { model, md } = bundle(id);
      expect(model, id).toBeDefined();
      if (!model) continue;
      const rank = (timeframe: string) => TIMEFRAME_IDS.indexOf(timeframe as (typeof TIMEFRAME_IDS)[number]);
      const { bias, setup, entry } = model.timeframes;
      expect(rank(bias), `${id} bias ≥ setup`).toBeLessThanOrEqual(rank(setup));
      expect(rank(setup), `${id} setup ≥ entry`).toBeLessThanOrEqual(rank(entry));
      expect(rank(bias), `${id} bias above entry`).toBeLessThan(rank(entry));
      expect(model.checklist, id).toBeGreaterThanOrEqual(4);
      for (let item = 0; item < model.checklist; item++) expect(md[`model.checklist.${item}`], id).toBeDefined();
      for (const key of ['model.window', 'model.stop', 'model.target']) expect(md[key], `${id} ${key}`).toBeDefined();
      expect(model.rr[0], id).toBeGreaterThan(0);
      expect(model.rr[0], id).toBeLessThanOrEqual(model.rr[1]);
      entryTypes[model.entryType] = (entryTypes[model.entryType] ?? 0) + 1;
    }
    expect(entryTypes).toEqual({ limit: 17, confirmation: 4, market: 1 });
    expect(bundle('liquidity-sweeps').model).toBeUndefined();
  });

  it('compares every model with at least one lookalike, and links the glossary', () => {
    for (const id of ENTRY_MODEL_CONCEPT_IDS)
      expect(
        index.lookalikes.some((pair) => pair.a === id || pair.b === id),
        `${id} has a lookalike`,
      ).toBe(true);
    const terms = new Map(index.glossary.map((term) => [term.id, term]));
    for (const id of ['entry-model', 'limit-entry', 'market-entry', 'unicorn', 'turtle-soup', 'mean-threshold'])
      expect(terms.has(id), id).toBe(true);
    expect(terms.get('market-maker-model')?.abbreviation).toBe('MMBM');
    expect(terms.get('silver-bullet')?.relatedConceptIds).toContain('silver-bullet');
    expect(terms.get('unicorn')?.relatedConceptIds).toContain('unicorn-model');
  });
});

describe('recipe shorthand for entry models', () => {
  const expand = (raw: Record<string, unknown>) =>
    ScenarioRecipeSchema.parse(
      expandRecipe(raw, 'probe', 'probe.yaml', (_file, path, message) => {
        throw new Error(`${path}: ${message}`);
      }),
    );

  it('maps overlap and entry to the retrace', () => {
    const recipe = expand({
      events: [
        { build: { id: 'high', pattern: 'swing-high', side: 'buy-side' } },
        { take: { id: 'take', target: 'high', resolution: 'sweep' } },
        { displace: { id: 'shift', direction: 'down' } },
        { retrace: { id: 'entry', into: 'breaker', overlap: 'fvg', entry: 'edge' } },
      ],
    });
    expect(recipe.events[3]).toMatchObject({ into: 'breaker', overlap: 'fvg', entryAt: 'edge' });
  });

  it('leaves recipes written before Phase 7 unchanged by default', () => {
    const recipe = expand({
      events: [
        { build: { id: 'pool', pattern: 'equal-highs', side: 'buy-side' } },
        { take: { id: 'take', target: 'pool' } },
        { retrace: { id: 'entry', into: 'fvg' } },
      ],
    });
    expect(recipe.events[2]).toMatchObject({ overlap: null, entryAt: null });
  });
});

describe('entry model examples', () => {
  it('takes the pool inside the model’s window', () => {
    for (const id of ENTRY_MODEL_CONCEPT_IDS) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      const minute = takeMinute(id, scenario);
      expect(
        TRADING_WINDOWS.some(([from, to]) => minute >= from && minute < to),
        `${id} takes at ${minute} minutes, inside a killzone or the New York PM session`,
      ).toBe(true);
      const window = SESSION_WINDOWS[id];
      if (window) {
        expect(minute, id).toBeGreaterThanOrEqual(minutes(window[0]));
        expect(minute, id).toBeLessThan(minutes(window[1]));
      }
    }
  });

  it('rests the entry where the model says: the midpoint of the gap, or the edge of the zone', () => {
    for (const id of ['ict-2022-model', 'fvg-ce-entry', 'crt-entry-model']) {
      const scenario = curatedExample(id);
      const entry = planEntry(scenario);
      expect(
        tradedZones(scenario).some((zone) => zone.label.endsWith('FVG') && near(entry, (zone.bottom + zone.top) / 2)),
        `${id} enters at the gap’s midpoint`,
      ).toBe(true);
    }
    for (const id of ['silver-bullet', 'breaker-entry', 'ifvg-entry']) {
      const scenario = curatedExample(id);
      const entry = planEntry(scenario);
      expect(
        tradedZones(scenario).some((zone) => near(entry, zone.top) || near(entry, zone.bottom)),
        `${id} enters at the zone’s edge`,
      ).toBe(true);
    }
  });

  it('draws the unicorn where the breaker and the gap overlap, and trades from its edge', () => {
    const scenario = curatedExample('unicorn-model');
    const zones = tradedZones(scenario);
    const unicorn = zones.find((zone) => zone.label.endsWith('∩ FVG'));
    expect(unicorn).toBeDefined();
    const arrays = scenario.groundTruth.annotations.flatMap((annotation) =>
      annotation.kind === 'pd-array' && annotation.geometry.type === 'zone' && !annotation.labels.short.includes('∩')
        ? [{ label: annotation.labels.short, bottom: annotation.geometry.bottom, top: annotation.geometry.top }]
        : [],
    );
    const breakers = arrays.filter((zone) => zone.label.endsWith('Breaker'));
    const gaps = arrays.filter((zone) => zone.label.endsWith('FVG'));
    expect(
      breakers.some((breaker) =>
        gaps.some(
          (gap) =>
            near(unicorn!.bottom, Math.max(breaker.bottom, gap.bottom)) &&
            near(unicorn!.top, Math.min(breaker.top, gap.top)),
        ),
      ),
      'the unicorn is the intersection of a breaker and a gap',
    ).toBe(true);
    const entry = planEntry(scenario);
    expect(near(entry, unicorn!.top) || near(entry, unicorn!.bottom)).toBe(true);
    expect(scenario.groundTruth.narrative.some((step) => step.text.includes('a fair value gap overlap'))).toBe(true);
  });

  it('brings the twin into the SMT model and the programs into the market maker model', () => {
    expect(curatedExample('smt-reversal-model').correlated).not.toBeNull();
    const steps = curatedExample('market-maker-buy-model').groundTruth.annotations.filter(
      (annotation) => annotation.kind === 'event' && annotation.labels.short === 'Grab',
    );
    expect(steps.length).toBeGreaterThanOrEqual(2);
  });
});

describe('routing', () => {
  it('puts entry models under the entry models library', () => {
    expect(LIBRARY_INDEX_ROUTES['entry-models']).toBe('entryModels');
    expect(matchRoute('/entry-models/')?.id).toBe('entryModels');
    const match = matchRoute('/concepts/unicorn-model/examples/')!;
    expect(buildBreadcrumbs(match).map((item) => item.label)).toEqual([
      'Learn',
      'Entry models',
      'Unicorn Model',
      'Examples',
    ]);
    expect(activeNav('conceptTab', routeChain(match))).toMatchObject({ childId: 'learn.entry-models' });
  });
});
