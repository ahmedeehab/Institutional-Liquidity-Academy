/**
 * Guide chunks for the artifact builder (Phase 14): one JSON file per library with every concept's teaching content
 * in the artifact document model, its study guide and a printable chart of its clean example. Written next to the
 * practice chunks, runtime-cached by the service worker and never precached.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ARCHETYPE_LABELS,
  DOMAIN_LABELS,
  FAMILY_LABELS,
  INTENT_LABELS,
  LIBRARY_LABELS,
  MTF_RELATIONSHIP_LABELS,
  MTF_ROLE_LABELS,
  TIER_LABELS,
} from '../../src/config/labels';
import type {
  GuideCatalog,
  GuideChunk,
  GuideChunkIndex,
  GuideConcept,
  GuideGrading,
  GuideModel,
} from '../../src/content-runtime/guide-types';
import type { CompiledConceptBundle, ConceptCard } from '../../src/content-runtime/library-types';
import { cleanExample, studyGuideOf } from '../../src/content-runtime/study-guide';
import { contentBlocks, contentInlines } from '../../src/engines/artifacts/from-content';
import { chartFigure } from '../../src/engines/artifacts/figure';
import { plain } from '../../src/engines/artifacts/text';
import type { Block } from '../../src/engines/artifacts/types';
import type { ContentNode } from '../../src/engines/content/blocks';
import { CLASS_LABELS, CONDITION_LABELS } from '../../src/engines/core/labels';
import {
  EXAMPLE_ARCHETYPES,
  LIBRARY_IDS,
  MARKET_CONDITIONS,
  type LibraryId,
  type TimeframeId,
} from '../../src/engines/core';
import type { GradingRubric } from '../../src/engines/grading/types';
import type { ScenarioInputs } from '../../src/engines/scenario/examples';
import { windowLabels } from '../../src/engines/scenario/session-clock';

const MECHANICS = [
  ['formation', 'Formation'],
  ['confirmation', 'Confirmation'],
  ['invalidation', 'Invalidation'],
  ['entry', 'Entry'],
  ['stop', 'Stop'],
  ['targets', 'Targets'],
  ['management', 'Management'],
] as const;

const ENTRY_TYPE_LABELS = {
  limit: 'Limit order in the zone',
  confirmation: 'Entry-timeframe confirmation first',
  market: 'Market order on the close',
} as const;

const VOLATILITY_LABELS = { low: 'Low', normal: 'Normal', high: 'High', any: 'Any' } as const;

/** Highest timeframe first, as the concept pages list them. */
const TIMEFRAME_ORDER: TimeframeId[] = ['MN1', 'W1', 'D1', 'H4', 'H1', 'M15', 'M5', 'M1'];

function writeHashed(outDir: string, publicPath: string, name: string, value: unknown): string {
  const json = JSON.stringify(value);
  const hash = createHash('sha256').update(json).digest('hex').slice(0, 12);
  const file = `${name}.${hash}.json`;
  writeFileSync(join(outDir, file), json);
  return `${publicPath}/${file}`;
}

export interface GuideSources {
  bundles: CompiledConceptBundle[];
  cards: ConceptCard[];
  /** The library index's own Markdown (lookalike verdicts). */
  indexMd: Record<string, ContentNode[]>;
  lookalikes: { id: string; a: string; b: string }[];
  rubric: GradingRubric | null;
  inputs: ScenarioInputs;
}

function guideConcept(
  bundle: CompiledConceptBundle,
  card: ConceptCard,
  sources: GuideSources,
  titles: Map<string, string>,
): GuideConcept {
  const { concept, md } = bundle;
  const blocks = (key: string): Block[] => contentBlocks(md[key]);
  const clean = cleanExample(bundle, sources.inputs);
  const study = studyGuideOf(bundle, clean);
  const figure = clean.scenario ? chartFigure(clean.scenario, clean.timeframe) : null;

  const model: GuideModel | null = bundle.model
    ? {
        bias: bundle.model.timeframes.bias,
        setup: bundle.model.timeframes.setup,
        entry: bundle.model.timeframes.entry,
        entryType: ENTRY_TYPE_LABELS[bundle.model.entryType],
        rr: bundle.model.rr,
        window: blocks('model.window'),
        checklist: Array.from({ length: bundle.model.checklist }, (_, index) =>
          contentInlines(md[`model.checklist.${index}`]),
        ),
        stop: blocks('model.stop'),
        target: blocks('model.target'),
      }
    : null;

  const factorLabel = (id: string) => sources.rubric?.factors.find((factor) => factor.id === id)?.label ?? id;
  const grading: GuideGrading | null = bundle.grading
    ? {
        upgradesId: bundle.grading.upgrades,
        upgradesTitle: titles.get(bundle.grading.upgrades) ?? bundle.grading.upgrades,
        windows: windowLabels(bundle.grading.windows),
        requires: bundle.grading.requires.map(factorLabel),
        curated: EXAMPLE_ARCHETYPES.map((archetype) => ({
          label: ARCHETYPE_LABELS[archetype],
          grade: bundle.grading?.curated[archetype] ?? null,
        })),
      }
    : null;

  const lookalikes = sources.lookalikes
    .filter((pair) => pair.a === concept.id || pair.b === concept.id)
    .map((pair) => ({
      title: `${titles.get(pair.a) ?? pair.a} vs ${titles.get(pair.b) ?? pair.b}`,
      verdict: contentInlines(sources.indexMd[`lookalike.${pair.id}.verdict`]),
    }))
    .filter((pair) => pair.verdict.length > 0);

  return {
    id: concept.id,
    title: concept.title,
    library: card.library!,
    libraryLabel: LIBRARY_LABELS[card.library!],
    family: concept.family,
    familyLabel: FAMILY_LABELS[concept.family],
    aliases: concept.aliases,
    summary: card.summary,
    facts: [
      { label: 'Classification', value: CLASS_LABELS[card.classification] },
      { label: 'Institutional intent', value: INTENT_LABELS[card.intent] },
      { label: 'Probability', value: TIER_LABELS[card.probabilityTier] },
      { label: 'Reliability', value: TIER_LABELS[card.reliabilityTier] },
      { label: 'Volatility', value: VOLATILITY_LABELS[card.volatilityRegime] },
      { label: 'Difficulty', value: `${card.difficulty} of 5` },
      { label: 'Study time', value: `${card.estimatedMinutes} min` },
      { label: 'Domains', value: card.domainIds.map((id) => DOMAIN_LABELS[id]).join(', ') },
    ],
    definition: blocks('definition'),
    intentLabel: INTENT_LABELS[card.intent],
    objective: blocks('institutionalIntent'),
    smartMoney: blocks('intentNote'),
    mechanics: MECHANICS.map(([key, title]) => ({ key, title, blocks: blocks(`mechanics.${key}`) })),
    profile: { candle: blocks('profile.candle'), structure: blocks('profile.structure') },
    failures: [0, 1, 2].map((index) => blocks(`failure.${index}`)).filter((list) => list.length > 0),
    keyPoints: blocks('keyPoints'),
    misconceptions: blocks('misconceptions'),
    relationships: Object.keys(concept.mtf.relationships).flatMap((key) => {
      const list = blocks(`relationships.${key}`);
      return list.length > 0
        ? [{ key, label: MTF_RELATIONSHIP_LABELS[key as keyof typeof MTF_RELATIONSHIP_LABELS] ?? key, blocks: list }]
        : [];
    }),
    conditions: MARKET_CONDITIONS.flatMap((id) => {
      const behaviour = concept.conditions[id];
      return behaviour
        ? [
            {
              id,
              label: CONDITION_LABELS[id],
              tier: TIER_LABELS[behaviour.reliabilityTier],
              behaviour: contentInlines(md[`conditions.${id}.behaviour`]),
              risk: contentInlines(md[`conditions.${id}.risk`]),
            },
          ]
        : [];
    }),
    mtf: TIMEFRAME_ORDER.flatMap((timeframe) => {
      const profile = concept.mtf.profiles[timeframe];
      return profile ? [{ timeframe, role: MTF_ROLE_LABELS[profile.role], blocks: blocks(`mtf.${timeframe}`) }] : [];
    }),
    curated: concept.examples.map((slot) => ({
      archetype: slot.archetype,
      label: ARCHETYPE_LABELS[slot.archetype],
      condition: CONDITION_LABELS[slot.condition],
      timeframe: slot.primaryTimeframe,
      objective: slot.objective,
    })),
    study,
    figure:
      figure && clean.scenario
        ? {
            title: `Clean example: ${clean.scenario.instrument.symbol} ${clean.timeframe}, ${CONDITION_LABELS[clean.condition].toLowerCase()}`,
            caption: `A generated teaching market, not real price history. ${study.narrative?.steps[0] ?? ''}`.trim(),
            figure,
          }
        : null,
    model,
    grading,
    related: concept.related.flatMap((id) => (titles.has(id) ? [{ id, title: titles.get(id)! }] : [])),
    prerequisites: concept.prerequisites.flatMap((id) => (titles.has(id) ? [{ id, title: titles.get(id)! }] : [])),
    lookalikes,
  };
}

/** Writes the guide chunks; every concept shown by a library gets its guide. */
export function writeGuideChunks(outDir: string, publicPath: string, sources: GuideSources): GuideChunkIndex {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const bundles = new Map(sources.bundles.map((bundle) => [bundle.concept.id, bundle]));
  const titles = new Map(sources.cards.map((card) => [card.id, card.title]));
  let concepts = 0;
  let figures = 0;
  const libraries = Object.fromEntries(
    LIBRARY_IDS.map((library: LibraryId) => {
      const chunk: GuideChunk = {
        library,
        concepts: sources.cards
          .filter((card) => card.library === library)
          .flatMap((card) => {
            const bundle = bundles.get(card.id);
            if (!bundle) return [];
            const guide = guideConcept(bundle, card, sources, titles);
            concepts += 1;
            if (guide.figure) figures += 1;
            return [guide];
          }),
      };
      return [library, writeHashed(outDir, publicPath, library, chunk)];
    }),
  ) as Record<LibraryId, string>;
  const rubric = sources.rubric;
  const catalog: GuideCatalog = {
    concepts: sources.cards.flatMap((card) =>
      card.library
        ? [
            {
              id: card.id,
              title: card.title,
              library: card.library,
              domains: card.domainIds,
              prerequisites: card.prerequisites,
              classification: card.classification,
            },
          ]
        : [],
    ),
    rubric: rubric
      ? {
          version: rubric.version,
          factors: rubric.factors.map((factor) => ({
            id: factor.id,
            group: factor.group,
            label: factor.label,
            weight: factor.weight,
            gate: factor.gate,
            rule: plain(contentInlines(sources.indexMd[`grading.factor.${factor.id}`])),
          })),
          grades: rubric.grades.map((band) => ({
            grade: band.grade,
            minScore: band.minScore,
            maxMissedGates: band.maxMissedGates,
            meaning: plain(contentInlines(sources.indexMd[`grading.grade.${band.grade}`])),
          })),
        }
      : null,
  };
  return { libraries, catalog: writeHashed(outDir, publicPath, 'catalog', catalog), concepts, figures };
}
