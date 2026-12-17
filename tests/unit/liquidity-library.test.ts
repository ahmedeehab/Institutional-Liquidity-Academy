/**
 * The compiled Liquidity Library (scripts/content/build.ts output): coverage of the specification's
 * framework, consistency of answers and links, and the Markdown compiler.
 */

import { describe, expect, it } from 'vitest';
import {
  COMPARISON_DIMENSIONS,
  COMPARISON_PAIR_IDS,
  EXAMPLE_ARCHETYPES,
  FRAMEWORK_CONCEPT_GROUPS,
  FRAMEWORK_CONCEPT_IDS,
  MARKET_CONDITIONS,
  MTF_RELATIONSHIPS,
  TIMEFRAME_IDS,
} from '@/engines/core';
import { mainTake } from '@/engines/scenario/transform';
import { compileMarkdown, splitSections } from '../../scripts/content/markdown';
import { allBundles, libraryIndex as index } from '../helpers/library';

const bundles = allBundles();
const byId = new Map(bundles.map((bundle) => [bundle.concept.id, bundle]));

describe('framework coverage', () => {
  it('has every one of the 56 framework concepts, in its family and the liquidity library', () => {
    const liquidity = index.concepts.filter((card) => card.library === 'liquidity').map((card) => card.id);
    expect(liquidity.sort()).toEqual([...FRAMEWORK_CONCEPT_IDS].sort());
    for (const [family, ids] of Object.entries(FRAMEWORK_CONCEPT_GROUPS)) {
      for (const id of ids) expect(byId.get(id)?.concept.family).toBe(family);
    }
  });

  it('rates every concept in all 14 market conditions', () => {
    for (const { concept } of bundles)
      expect(Object.keys(concept.conditions).sort()).toEqual([...MARKET_CONDITIONS].sort());
  });

  it('has nine example slots per concept, all passing scenario QA', () => {
    for (const { concept } of bundles) {
      expect(concept.examples.map((slot) => slot.archetype).sort()).toEqual([...EXAMPLE_ARCHETYPES].sort());
      for (const slot of concept.examples) expect(slot.qaStatus, `${slot.id}`).toBe('passed');
    }
  });

  it('profiles all 8 timeframes and all 6 relationships for every concept', () => {
    for (const { concept } of bundles) {
      expect(Object.keys(concept.mtf.profiles).sort()).toEqual([...TIMEFRAME_IDS].sort());
      expect(Object.keys(concept.mtf.relationships).sort()).toEqual([...MTF_RELATIONSHIPS].sort());
      for (const note of Object.values(concept.mtf.relationships)) expect(note.explanation).not.toContain('{noun}');
    }
  });

  it('fills the six classification fields, with tiers as author assessments only', () => {
    for (const { concept } of bundles) {
      const c = concept.classification;
      expect(['low', 'moderate', 'high']).toContain(c.probability.authorTier);
      expect(['low', 'moderate', 'high']).toContain(c.reliability.authorTier);
      expect(c.failureCharacteristics.length).toBeGreaterThan(0);
      expect(c.intentNote.length).toBeGreaterThan(20);
      expect((c.primary === 'hybrid') === (c.hybridSequence !== null)).toBe(true);
    }
  });

  it('covers 6 comparison pairs across 10 dimensions', () => {
    expect(Object.keys(index.comparisons.matrices).sort()).toEqual([...COMPARISON_PAIR_IDS].sort());
    for (const matrix of Object.values(index.comparisons.matrices)) {
      expect(Object.keys(matrix.cells).sort()).toEqual([...COMPARISON_DIMENSIONS].sort());
    }
  });
});

describe('consistency', () => {
  it('classifies each recipe’s main take as the concept’s class', () => {
    for (const { concept, recipe } of bundles) {
      const take = mainTake(recipe.events);
      if (!take) continue; // a concept built from a structure break alone (mitigation blocks)
      expect(take.resolution, concept.id).toBe(concept.classification.primary);
      if (take.resolution === 'hybrid')
        expect(take.hybridSequence, concept.id).toEqual(concept.classification.hybridSequence);
    }
  });

  it('answers every question with one of its own options', () => {
    for (const { questions } of bundles) {
      for (const question of questions) {
        const ids = new Set(question.options.map((option) => option.id));
        if (question.answer.type === 'single-choice') expect(ids.has(question.answer.optionId), question.id).toBe(true);
        if (question.answer.type === 'multi-select')
          for (const id of question.answer.optionIds) expect(ids.has(id), question.id).toBe(true);
      }
    }
  });

  it('has at least four questions and four flashcards per concept', () => {
    for (const { concept, questions, cards } of bundles) {
      expect(questions.length, concept.id).toBeGreaterThanOrEqual(4);
      expect(cards.length, concept.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('links only to concepts and terms that exist', () => {
    const terms = new Set(index.glossary.map((term) => term.id));
    for (const { concept } of bundles) {
      for (const id of [...concept.prerequisites, ...concept.related])
        expect(byId.has(id), `${concept.id} → ${id}`).toBe(true);
    }
    for (const term of index.glossary) {
      for (const id of term.relatedConceptIds) expect(byId.has(id), `${term.id} → ${id}`).toBe(true);
      for (const id of term.relatedTermIds) expect(terms.has(id), `${term.id} → ${id}`).toBe(true);
    }
  });
});

describe('markdown compiler', () => {
  it('keeps clock times as text instead of directives', () => {
    const { nodes, issues } = compileMarkdown('The release prints at 08:30 New York time.');
    expect(issues).toEqual([]);
    expect(JSON.stringify(nodes)).toContain('08');
    expect(JSON.stringify(nodes)).toContain(':30');
  });

  it('compiles concept and term directives and rejects raw HTML', () => {
    const { nodes, issues } = compileMarkdown('See :concept[sweeps]{id=liquidity-sweeps} and <b>bold</b>.');
    expect(JSON.stringify(nodes)).toContain('"name":"concept"');
    expect(issues.some((issue) => issue.message.includes('HTML'))).toBe(true);
  });

  it('turns lists and tables into the allowed tags only', () => {
    const { nodes } = compileMarkdown('- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |');
    const tags = JSON.stringify(nodes).match(/"tagName":"(\w+)"/g) ?? [];
    expect(new Set(tags.map((tag) => tag.split(':')[1]?.replaceAll('"', '')))).toEqual(
      new Set(['ul', 'li', 'table', 'thead', 'tr', 'th', 'tbody', 'td']),
    );
  });

  it('splits a body into its level-2 sections', () => {
    const sections = splitSections('## Definition\n\nText.\n\n## Entry\n\nMore.');
    expect([...sections.keys()]).toEqual(['definition', 'entry']);
    expect(sections.get('entry')).toBe('More.');
  });
});
