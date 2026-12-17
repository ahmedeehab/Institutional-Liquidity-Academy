/** Flashcard packs: cut-out cards, a revision list, and CSV and Anki files of the same cards. */

import { formatShortDay } from '@/engines/artifacts/dates';
import type { ArtifactSection } from '@/engines/artifacts/types';
import {
  chapter,
  conceptCards,
  datasetOfCards,
  documentOf,
  formatCount,
  paragraph,
  section,
  type Builder,
} from './common';

const WEEK_MS = 7 * 86_400_000;

export const buildFlashcardPack: Builder = (settings, context, data) => {
  const states = new Map(data.records.cardStates.map((state) => [state.cardId, state]));
  const horizon = context.now + WEEK_MS;
  const groups = settings.conceptIds.flatMap((id) => {
    const concept = context.conceptById.get(id);
    if (!concept) return [];
    const cards = conceptCards(data.practice.get(id), concept.title).filter((card) => {
      if (settings.cardSource === 'all') return true;
      const state = states.get(card.id);
      if (!state || state.suspended) return false;
      return settings.cardSource === 'learning' || state.due <= horizon;
    });
    return cards.length > 0 ? [{ concept, cards }] : [];
  });
  const cards = groups.flatMap((group) => group.cards);
  const sections: ArtifactSection[] = [
    chapter('how-to', 'How to use this pack', [
      {
        type: 'list',
        ordered: true,
        items: [
          [{ text: 'Print single-sided. Cut along the dashed outline of each card.' }],
          [{ text: 'Fold along the dashed middle line: the question on one side, the answer on the other.' }],
          [{ text: 'Say the answer out loud before you turn the card. Put the cards you missed back in the pile.' }],
          [
            {
              text: 'The ZIP and CSV exports carry the same cards for Anki or any flashcard app (Anki: File → Import, tab-separated).',
            },
          ],
        ],
      },
      paragraph(
        settings.cardSource === 'all'
          ? `Every academy card of the ${formatCount(groups.length, 'concept')} chosen.`
          : settings.cardSource === 'learning'
            ? 'Only the cards you have started in the academy’s flashcard review, with their next review date.'
            : 'Only the cards due in the next seven days.',
        'muted',
      ),
      ...(cards.length === 0
        ? [
            {
              type: 'callout' as const,
              tone: 'note' as const,
              title: 'No cards',
              content: [
                [
                  {
                    text:
                      settings.cardSource === 'all'
                        ? 'The chosen concepts have no cards.'
                        : 'No started or due cards for the chosen concepts yet. Choose “Every academy card” or review some cards first.',
                  },
                ],
              ],
            },
          ]
        : []),
    ]),
  ];
  if (settings.cardLayout !== 'list' && cards.length > 0)
    sections.push(
      chapter('cards', 'Cards', []),
      ...groups.map((group) =>
        section(`cards-${group.concept.id}`, group.concept.title, [{ type: 'cards', cards: group.cards }]),
      ),
    );
  if (settings.cardLayout !== 'cut-out' && cards.length > 0)
    sections.push(
      chapter('list', 'Revision list', [
        {
          type: 'table',
          columns: [
            { label: 'Concept', weight: 10 },
            { label: 'Front', weight: 22 },
            { label: 'Back', weight: 30 },
            ...(settings.cardSource === 'all' ? [] : [{ label: 'Next review', weight: 8 }]),
          ],
          rows: groups.flatMap((group) =>
            group.cards.map((card) => {
              const state = states.get(card.id);
              return [
                group.concept.title,
                card.front,
                card.back,
                ...(settings.cardSource === 'all' ? [] : [state ? formatShortDay(state.due, context.zone) : '–']),
              ];
            }),
          ),
        },
      ]),
    );
  return documentOf('flashcard-pack', settings, context, {
    summary: `${formatCount(cards.length, 'card')} from ${formatCount(groups.length, 'concept')}, to cut out, to revise from, or to import into a flashcard app.`,
    facts: [
      { label: 'Cards', value: String(cards.length) },
      { label: 'Concepts', value: String(groups.length) },
    ],
    sections,
    datasets: cards.length > 0 ? [datasetOfCards(cards)] : [],
  });
};
