/**
 * The compiled Inducement Library: the 20 concepts in their families, their lookalike comparisons and glossary links,
 * the recipe shorthand that drives them, and what their generated examples draw (IDM pools, points of interest tapped
 * by the sweep, decoys traded through).
 */

import { describe, expect, it } from 'vitest';
import { buildBreadcrumbs, routeChain } from '@/components/layout/breadcrumbs-model';
import { activeNav } from '@/config/navigation';
import { LIBRARY_INDEX_ROUTES } from '@/config/routes';
import { matchRoute } from '@/config/route-utils';
import { INDUCEMENT_CONCEPT_GROUPS, INDUCEMENT_CONCEPT_IDS, LIBRARY_FAMILIES, libraryOfFamily } from '@/engines/core';
import { mainTake } from '@/engines/scenario/transform';
import { ScenarioRecipeSchema } from '@/schemas/content/scenario';
import { expandRecipe } from '../../scripts/content/recipes';
import { conceptBundle as bundle, libraryIndex as index, curatedExample } from '../helpers/library';

const shortLabels = (id: string) =>
  curatedExample(id).groundTruth.annotations.map((annotation) => annotation.labels.short);

describe('the inducement library', () => {
  it('has 23 concepts in four families, all in the inducement library', () => {
    expect(INDUCEMENT_CONCEPT_IDS).toHaveLength(23);
    expect(Object.keys(INDUCEMENT_CONCEPT_GROUPS)).toEqual([...LIBRARY_FAMILIES.inducement]);
    for (const [family, ids] of Object.entries(INDUCEMENT_CONCEPT_GROUPS)) {
      expect(ids, family).toHaveLength({ 'structural-inducement': 7, 'trap-inducement': 6 }[family] ?? 5);
      for (const id of ids) {
        const card = index.concepts.find((candidate) => candidate.id === id);
        expect(card?.family, id).toBe(family);
        expect(card?.library, id).toBe('inducement');
      }
    }
    expect(libraryOfFamily('poi-inducement')).toBe('inducement');
    expect(index.concepts.filter((card) => card.library === 'inducement')).toHaveLength(23);
  });

  it('classifies each concept by its recipe’s main take', () => {
    const classes: Record<string, number> = {};
    for (const id of INDUCEMENT_CONCEPT_IDS) {
      const { concept, recipe } = bundle(id);
      const take = mainTake(recipe.events);
      expect(take?.resolution, id).toBe(concept.classification.primary);
      expect(concept.classification.intentNote.length, id).toBeGreaterThan(80);
      classes[concept.classification.primary] = (classes[concept.classification.primary] ?? 0) + 1;
    }
    expect(classes).toEqual({ sweep: 19, reclaim: 3, breakout: 1 });
  });

  it('compares every inducement concept with at least one lookalike, and links the glossary', () => {
    for (const id of INDUCEMENT_CONCEPT_IDS)
      expect(
        index.lookalikes.some((pair) => pair.a === id || pair.b === id),
        `${id} has a lookalike`,
      ).toBe(true);
    const terms = new Map(index.glossary.map((term) => [term.id, term]));
    expect(terms.get('point-of-interest')?.abbreviation).toBe('POI');
    expect(terms.get('inducement')?.relatedConceptIds).toContain('inducement-idm');
    for (const id of ['decoy-poi', 'decisional-poi-term', 'extreme-poi-term', 'release-spike'])
      expect(terms.has(id), id).toBe(true);
  });
});

describe('recipe shorthand for inducement', () => {
  const expand = (raw: Record<string, unknown>) =>
    ScenarioRecipeSchema.parse(
      expandRecipe(raw, 'probe', 'probe.yaml', (_file, path, message) => {
        throw new Error(`${path}: ${message}`);
      }),
    );

  it('maps idm, offset, front, poi, decoy and news to the full recipe', () => {
    const recipe = expand({
      title: 'Probe',
      news: { clock: '08:30', title: 'US CPI', jump: 2 },
      events: [
        { displace: { id: 'bos', direction: 'up' } },
        { build: { id: 'idm', pattern: 'swing-low', side: 'sell-side', idm: true, front: 'order-block' } },
        { build: { id: 'eql', pattern: 'equal-lows', side: 'sell-side', offset: [0.4, 0.6] } },
        { take: { id: 'take', target: 'idm', resolution: 'sweep', poi: 'ote' } },
        { retrace: { id: 'decoy', into: 'order-block', decoy: true } },
      ],
    });
    const [, idm, eql, take, decoy] = recipe.events;
    expect(idm).toMatchObject({ inducement: true, frontOf: 'order-block', offsetAtr: null });
    expect(eql).toMatchObject({ inducement: false, frontOf: null, offsetAtr: [0.4, 0.6] });
    expect(take).toMatchObject({ poi: 'ote' });
    expect(decoy).toMatchObject({ decoy: true, respect: true });
    expect(recipe.news).toHaveLength(1);
    expect(recipe.news[0]).toMatchObject({ title: 'US CPI', jumpAtr: 2, anchor: { type: 'clock' } });
  });

  it('leaves recipes written before Phase 6 unchanged by default', () => {
    const recipe = expand({
      events: [
        { build: { id: 'pool', pattern: 'equal-highs', side: 'buy-side' } },
        { take: { id: 'take', target: 'pool' } },
        { retrace: { id: 'entry', into: 'fvg' } },
      ],
    });
    expect(recipe.news).toEqual([]);
    expect(recipe.events[0]).toMatchObject({ inducement: false, offsetAtr: null, frontOf: null });
    expect(recipe.events[1]).toMatchObject({ poi: null });
    expect(recipe.events[2]).toMatchObject({ decoy: false });
  });
});

describe('inducement examples', () => {
  it('labels the IDM and sweeps it on the clean examples that build one', () => {
    for (const id of ['inducement-idm', 'inducement-shift', 'equal-level-inducement', 'smt-inducement']) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      const idms = scenario.groundTruth.annotations.filter(
        (annotation) => annotation.kind === 'pool' && annotation.labels.short === 'IDM',
      );
      expect(idms.length, id).toBeGreaterThan(0);
      expect(
        idms.some((annotation) => annotation.kind === 'pool' && annotation.state !== 'resting'),
        `${id} takes its IDM`,
      ).toBe(true);
    }
  });

  it('taps the point of interest with the sweep on the clean examples that aim at one', () => {
    for (const id of ['inducement-idm', 'decisional-poi', 'equal-level-inducement', 'ote-inducement']) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      expect(
        shortLabels(id).some((label) => label.endsWith('· POI')),
        `${id} taps a POI`,
      ).toBe(true);
      expect(
        scenario.groundTruth.narrative.some((step) => step.text.includes('point of interest')),
        `${id} narrates the POI`,
      ).toBe(true);
    }
  });

  it('trades through the decoy on the clean examples that have one', () => {
    for (const id of ['extreme-poi', 'order-block-inducement', 'fvg-inducement']) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      const decoy = scenario.groundTruth.annotations.find(
        (annotation) => annotation.kind === 'pd-array' && annotation.labels.short.endsWith('· decoy'),
      );
      expect(decoy, `${id} draws a decoy`).toBeDefined();
      expect(decoy?.kind === 'pd-array' ? decoy.state : null, id).toBe('invalidated');
      expect(
        scenario.groundTruth.narrative.some((step) => step.text.includes('a decoy')),
        `${id} narrates the decoy`,
      ).toBe(true);
    }
  });

  it('brings the release into the news inducement and the twin into the SMT inducement', () => {
    expect(curatedExample('news-inducement').news.length).toBeGreaterThan(0);
    expect(curatedExample('smt-inducement').correlated).not.toBeNull();
  });
});

describe('routing', () => {
  it('puts inducement concepts under the inducement library', () => {
    expect(LIBRARY_INDEX_ROUTES.inducement).toBe('inducement');
    expect(matchRoute('/inducement/')?.id).toBe('inducement');
    const match = matchRoute('/concepts/inducement-idm/examples/')!;
    expect(buildBreadcrumbs(match).map((item) => item.label)).toEqual([
      'Learn',
      'Inducement library',
      'Inducement (IDM)',
      'Examples',
    ]);
    expect(activeNav('conceptTab', routeChain(match))).toMatchObject({ childId: 'learn.inducement' });
  });
});
