/**
 * The custom learning package: for the concepts the learner chose, any of guide chapters, study notes, a quiz with
 * its answer key, flashcards and the models' checklists, in one document (and one ZIP with every format).
 */

import { DEPTH_PARTS } from '@/engines/artifacts/settings';
import type { ArtifactSection, QaItem } from '@/engines/artifacts/types';
import {
  answerKeySection,
  chapter,
  chosenGuides,
  conceptCards,
  conceptQuestions,
  datasetOfCards,
  documentOf,
  formatCount,
  paragraph,
  section,
  type Builder,
} from './common';
import { buildGuide, buildStudyNotes, buildTradingChecklist } from './guides';

const withoutIntro = (sections: ArtifactSection[]) =>
  sections.filter((item) => item.id !== 'introduction' && item.id !== 'answer-key' && item.id !== 'overview');

export const buildLearningPackage: Builder = (settings, context, data) => {
  const parts = new Set(settings.packageParts);
  const concepts = chosenGuides(settings, data);
  const quiet = { ...settings, intro: '', title: '', subtitle: '' };
  const sections: ArtifactSection[] = [];
  const answerKey: QaItem[] = [];
  let part = 0;
  const divider = (id: string, title: string, text: string) => {
    part += 1;
    sections.push(chapter(`part-${id}`, `Part ${part}: ${title}`, [paragraph(text, 'muted')]));
  };
  if (parts.has('guide')) {
    divider(
      'guide',
      'Guide',
      `A chapter for each of the ${formatCount(concepts.length, 'concept')}: definition, objective, narrative, chart, mechanics, examples, walkthrough, risk and mistakes.`,
    );
    const guide = buildGuide('learning-package')({ ...quiet, parts: DEPTH_PARTS.standard }, context, data);
    sections.push(...withoutIntro(guide.sections));
  }
  if (parts.has('notes')) {
    divider('notes', 'Study notes', 'One revision sheet per concept, with space for your own notes.');
    const notes = buildStudyNotes(
      { ...quiet, parts: ['overview', 'objective', 'mechanics', 'mistakes', 'key-points', 'notes'], answerKey: 'none' },
      context,
      data,
    );
    sections.push(
      ...withoutIntro(notes.sections).map((item) => ({
        ...item,
        id: `notes-${item.id}`,
        title: `Notes: ${item.title}`,
      })),
    );
  }
  if (parts.has('quiz')) {
    divider(
      'quiz',
      'Quiz',
      settings.answerKey === 'end'
        ? 'Answer every question, then check the answer key at the end.'
        : 'Questions on every concept.',
    );
    for (const concept of concepts) {
      const questions = conceptQuestions(
        data.practice.get(concept.id),
        Math.max(1, settings.questionsPerConcept),
        concept.title,
      );
      if (questions.length === 0) continue;
      if (settings.answerKey === 'end') answerKey.push(...questions);
      sections.push(
        section(`quiz-${concept.id}`, concept.title, [
          { type: 'qa', items: questions, showAnswers: settings.answerKey === 'inline' },
        ]),
      );
    }
  }
  const cards = parts.has('flashcards')
    ? concepts.flatMap((concept) => conceptCards(data.practice.get(concept.id), concept.title))
    : [];
  if (parts.has('flashcards')) {
    divider(
      'flashcards',
      'Flashcards',
      'Cut along the dashed outline, fold along the middle line. The ZIP export carries the same cards for Anki.',
    );
    for (const concept of concepts) {
      const own = cards.filter((card) => card.tag === concept.title);
      if (own.length > 0) sections.push(section(`cards-${concept.id}`, concept.title, [{ type: 'cards', cards: own }]));
    }
  }
  if (parts.has('checklist')) {
    const models = concepts.filter((concept) => concept.model !== null || concept.grading !== null);
    divider(
      'checklist',
      'Checklists',
      models.length > 0
        ? 'Before the session, the A+ gates, each model, risk and review.'
        : 'Before the session, the A+ gates, risk and review.',
    );
    const checklist = buildTradingChecklist(
      { ...quiet, includePlaybooks: false, conceptIds: models.map((concept) => concept.id) },
      context,
      data,
    );
    sections.push(...withoutIntro(checklist.sections).map((item) => ({ ...item, id: `check-${item.id}` })));
  }
  const key = answerKeySection(answerKey);
  if (key) sections.push(key);
  const included = settings.packageParts.length;
  return documentOf('learning-package', settings, context, {
    summary: `${formatCount(concepts.length, 'concept')} in ${formatCount(included, 'part')}: ${settings.packageParts.join(', ')}.`,
    facts: [
      { label: 'Concepts', value: concepts.map((concept) => concept.title).join(', ') || '–' },
      { label: 'Parts', value: String(included) },
      { label: 'Questions', value: String(answerKey.length) },
      { label: 'Flashcards', value: String(cards.length) },
    ],
    sections,
    datasets: cards.length > 0 ? [datasetOfCards(cards)] : [],
  });
};
