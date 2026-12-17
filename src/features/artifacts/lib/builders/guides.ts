/**
 * Concept guides (the 19 guide templates), the PDF playbook, the trading checklists and the study notes: chapters
 * built from the guide chunks, one per concept, with the parts the learner chose.
 */

import type { GuideConcept } from '@/content-runtime/guide-types';
import { STUDY_ACCOUNT } from '@/content-runtime/study-types';
import type { ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { TEMPLATE_TEXT } from '@/engines/artifacts/catalog-text';
import type { ArtifactSettings, GuidePart } from '@/engines/artifacts/settings';
import { markdownBlocks } from '@/engines/artifacts/text';
import type { ArtifactSection, Block, ChecklistItem, QaItem } from '@/engines/artifacts/types';
import { describeEntry, describeRisk } from '@/engines/playbook/describe';
import {
  answerKeySection,
  chapter,
  chosenGuides,
  conceptCards,
  conceptQuestions,
  datasetOfCards,
  documentOf,
  formatCount,
  formatMoney,
  heading,
  inlinesOf,
  paragraph,
  section,
  textOf,
  type BuildContext,
  type BuildData,
  type Builder,
} from './common';

interface ChapterOptions {
  parts: ReadonlySet<GuidePart>;
  settings: ArtifactSettings;
  data: BuildData;
  /** Questions printed without answers go to the answer key. */
  answerKey: QaItem[];
  noteFor: (conceptId: string) => string | null;
}

function overview(concept: GuideConcept): Block[] {
  const blocks: Block[] = [...concept.definition];
  blocks.push({
    type: 'facts',
    items: [
      { label: 'Library', value: concept.libraryLabel },
      { label: 'Family', value: concept.familyLabel },
      ...concept.facts,
      ...(concept.aliases.length > 0 ? [{ label: 'Also called', value: concept.aliases.join(', ') }] : []),
    ],
  });
  if (concept.profile.candle.length > 0) blocks.push(heading('Candle profile', 4), ...concept.profile.candle);
  if (concept.profile.structure.length > 0) blocks.push(heading('Structure profile', 4), ...concept.profile.structure);
  return blocks;
}

function narrative(concept: GuideConcept, withFigure: boolean): Block[] {
  const blocks: Block[] = [...concept.smartMoney];
  const story = concept.study.narrative;
  if (story && story.steps.length > 0) {
    blocks.push(paragraph(`How it played out in the clean example (${story.instrument}, ${story.timeframe}):`));
    blocks.push({ type: 'list', ordered: true, items: story.steps.map((step) => [{ text: step }]) });
  }
  if (withFigure && concept.figure) blocks.push({ type: 'figure', ...concept.figure });
  return blocks;
}

function examples(concept: GuideConcept): Block[] {
  return [
    paragraph(
      'Ten ways to study it: five market conditions, the failed, trap and multi-timeframe versions, a real-market walkthrough and a worked risk example. Each generated example can be opened in the academy’s example tabs.',
      'muted',
    ),
    {
      type: 'table',
      columns: [
        { label: 'Example', weight: 14 },
        { label: 'Reliability', weight: 8 },
        { label: 'What to look for', weight: 40 },
      ],
      rows: concept.study.examples.map((example) => [
        example.label,
        example.tier ? example.tier[0]!.toUpperCase() + example.tier.slice(1) : '–',
        example.text,
      ]),
    },
    heading('Curated examples', 4),
    {
      type: 'table',
      columns: [
        { label: 'Archetype', weight: 10 },
        { label: 'Condition', weight: 10 },
        { label: 'Chart', weight: 5 },
        { label: 'Objective', weight: 36 },
      ],
      rows: concept.curated.map((example) => [example.label, example.condition, example.timeframe, example.objective]),
    },
  ];
}

function conditions(concept: GuideConcept): Block[] {
  return [
    {
      type: 'table',
      columns: [
        { label: 'Condition', weight: 10 },
        { label: 'Reliability', weight: 7 },
        { label: 'Behaviour', weight: 30 },
        { label: 'Risk', weight: 30 },
      ],
      rows: concept.conditions.map((row) => [
        row.label,
        row.tier,
        row.behaviour.map((run) => run.text).join(''),
        row.risk.map((run) => run.text).join(''),
      ]),
    },
  ];
}

function timeframes(concept: GuideConcept): Block[] {
  const blocks: Block[] = [
    {
      type: 'table',
      columns: [
        { label: 'Timeframe', weight: 6 },
        { label: 'Role', weight: 7 },
        { label: 'What it adds', weight: 50 },
      ],
      rows: concept.mtf.map((row) => [row.timeframe, row.role, textOf(row.blocks)]),
    },
  ];
  if (concept.relationships.length > 0) {
    blocks.push(heading('Across timeframes', 4));
    blocks.push({
      type: 'list',
      ordered: false,
      items: concept.relationships.map((relationship) => [
        { text: `${relationship.label}: `, bold: true },
        { text: textOf(relationship.blocks) },
      ]),
    });
  }
  return blocks;
}

function mechanicsBlock(concept: GuideConcept, key: string): Block[] {
  return concept.mechanics.find((step) => step.key === key)?.blocks ?? [];
}

function realMarket(concept: GuideConcept): Block[] {
  const items: Block[] = [];
  if (concept.study.timeframes.length > 0) {
    items.push(heading('1. Set up the timeframes', 4));
    items.push({
      type: 'list',
      ordered: false,
      items: concept.study.timeframes.map((item) => [
        { text: `${item.timeframe} (${item.role}): `, bold: true },
        { text: item.note },
      ]),
    });
  }
  let step = concept.study.timeframes.length > 0 ? 2 : 1;
  items.push(heading(`${step}. Mark the structure before it forms`, 4), ...mechanicsBlock(concept, 'formation'));
  step += 1;
  if (concept.study.window) {
    items.push(
      heading(`${step}. Watch the clock`, 4),
      paragraph(
        `In the examples the main run comes in the ${concept.study.window}; outside its window, expect less follow-through.`,
      ),
    );
    step += 1;
  }
  items.push(
    heading(`${step}. Wait for confirmation, then act`, 4),
    ...mechanicsBlock(concept, 'confirmation'),
    ...mechanicsBlock(concept, 'entry'),
  );
  step += 1;
  items.push(heading(`${step}. Know when you are wrong`, 4), ...mechanicsBlock(concept, 'invalidation'));
  step += 1;
  items.push(
    heading(`${step}. Practise on real prices`, 4),
    paragraph(
      `Import your own price history in Replay, step through it bar by bar and log what you find in the journal. The academy ships no historical data of its own, so every example in this guide is generated; your imported history is where you meet ${concept.title} in the wild.`,
    ),
  );
  return items;
}

function risk(concept: GuideConcept): Block[] {
  const plan = concept.study.risk;
  const blocks: Block[] = [];
  if (plan) {
    blocks.push(
      paragraph(
        `The clean example’s trade plan (${plan.instrument}, ${plan.timeframe}), sized for a ${STUDY_ACCOUNT.balance.toLocaleString('en-US')} ${STUDY_ACCOUNT.currency} account that risks ${STUDY_ACCOUNT.riskPercent}% per trade.`,
      ),
      {
        type: 'facts',
        items: [
          { label: 'Direction', value: plan.direction === 'long' ? 'Long' : 'Short' },
          { label: 'Entry', value: plan.entry },
          { label: 'Stop', value: plan.stop },
          { label: 'Target', value: plan.target },
          { label: 'Stop distance', value: `${plan.stopDistance} (${plan.stopTicks} ticks)` },
          { label: 'Reward', value: `${plan.reward} R` },
          { label: 'Position size', value: `${plan.quantity} ${plan.quantityUnit}` },
          { label: 'Risk / reward', value: `${formatMoney(plan.riskAmount)} / ${formatMoney(plan.rewardAmount)}` },
        ],
      },
      paragraph(
        'Size = (balance × risk %) ÷ (stop distance in ticks × tick value), rounded down so the risk never exceeds the plan.',
        'muted',
      ),
    );
    for (const warning of plan.warnings) blocks.push(paragraph(warning, 'small'));
  } else
    blocks.push(
      paragraph(
        `This concept is context rather than a trade on its own: it is traded through an entry model. Size every trade so that the distance from entry to stop costs no more than ${STUDY_ACCOUNT.riskPercent}% of the account.`,
      ),
    );
  const stop = mechanicsBlock(concept, 'stop');
  const management = mechanicsBlock(concept, 'management');
  if (stop.length > 0) blocks.push(heading('Stop rule', 4), ...stop);
  if (management.length > 0) blocks.push(heading('Management', 4), ...management);
  return blocks;
}

function modelCard(concept: GuideConcept, context: BuildContext): Block[] {
  const blocks: Block[] = [];
  const model = concept.model;
  if (model) {
    blocks.push({
      type: 'facts',
      items: [
        { label: 'Bias timeframe', value: model.bias },
        { label: 'Setup timeframe', value: model.setup },
        { label: 'Entry timeframe', value: model.entry },
        { label: 'Entry', value: model.entryType },
        { label: 'Typical reward', value: `${model.rr[0]} to ${model.rr[1]} R` },
      ],
    });
    if (model.window.length > 0) blocks.push(heading('Window', 4), ...model.window);
    if (model.checklist.length > 0) {
      blocks.push(heading('Checklist', 4));
      blocks.push({
        type: 'checklist',
        items: model.checklist.map((runs) => ({ text: runs.map((run) => run.text).join(''), checked: false })),
      });
    }
    if (model.stop.length > 0) blocks.push(heading('Stop', 4), ...model.stop);
    if (model.target.length > 0) blocks.push(heading('Target', 4), ...model.target);
  }
  const grading = concept.grading;
  if (grading) {
    const rubric = context.rubric;
    const gates = rubric ? rubric.factors.filter((factor) => factor.gate).length : null;
    const maxScore = rubric ? rubric.factors.reduce((sum, factor) => sum + factor.weight, 0) : null;
    blocks.push(heading('What makes it A+', 4));
    blocks.push({
      type: 'facts',
      items: [
        { label: 'Upgrades', value: grading.upgradesTitle },
        { label: 'Window', value: grading.windows.length > 0 ? grading.windows.join(', ') : 'Any killzone' },
        {
          label: 'Gates',
          value: `${gates === null ? 'The' : `The ${gates}`} house gates${grading.requires.length > 0 ? `, plus ${grading.requires.map((label) => `“${label}”`).join(' and ')}` : ''}`,
        },
        ...(maxScore !== null
          ? [
              {
                label: 'A+ needs',
                value: `Every gate, ${rubric?.grades[0]?.minScore ?? maxScore} of ${maxScore} points`,
              },
            ]
          : []),
      ],
    });
    blocks.push({
      type: 'table',
      columns: [{ label: 'Curated example' }, { label: 'Grade', align: 'center' }],
      rows: grading.curated.map((row) => [row.label, row.grade ?? 'No plan']),
      caption: 'How the curated examples grade against the rubric.',
    });
  }
  return blocks;
}

function mistakes(concept: GuideConcept): Block[] {
  const blocks: Block[] = [];
  if (concept.failures.length > 0) {
    blocks.push(heading('How it fails', 4));
    blocks.push({ type: 'list', ordered: false, items: concept.failures.map((list) => inlinesOf(list).flat()) });
  }
  if (concept.misconceptions.length > 0) blocks.push(heading('Common misconceptions', 4), ...concept.misconceptions);
  if (concept.lookalikes.length > 0) {
    blocks.push(heading('Do not confuse it with', 4));
    blocks.push({
      type: 'list',
      ordered: false,
      items: concept.lookalikes.map((pair) => [{ text: `${pair.title}: `, bold: true }, ...pair.verdict]),
    });
  }
  return blocks;
}

/** One concept as a chapter with the chosen parts as its sections. */
export function conceptChapter(
  concept: GuideConcept,
  index: number,
  context: BuildContext,
  options: ChapterOptions,
): ArtifactSection[] {
  const { parts } = options;
  const id = (part: string) => `${concept.id}-${part}`;
  const sections: ArtifactSection[] = [
    chapter(concept.id, concept.title, [
      { type: 'paragraph', content: [{ text: concept.summary }], style: 'lead' },
      paragraph(`${concept.libraryLabel} · ${concept.familyLabel} · chapter ${index + 1}`, 'small'),
    ]),
  ];
  if (parts.has('overview')) sections.push(section(id('overview'), 'Definition and profile', overview(concept)));
  if (parts.has('objective') && concept.objective.length > 0)
    sections.push(
      section(id('objective'), 'Institutional objective', [
        { type: 'callout', tone: 'note', title: concept.intentLabel, content: inlinesOf(concept.objective) },
      ]),
    );
  if (parts.has('narrative') || parts.has('figure')) {
    const blocks = parts.has('narrative')
      ? narrative(concept, parts.has('figure'))
      : concept.figure
        ? [{ type: 'figure' as const, ...concept.figure }]
        : [];
    if (blocks.length > 0)
      sections.push(
        section(id('narrative'), parts.has('narrative') ? 'Smart money narrative' : 'Clean example', blocks),
      );
  }
  if (parts.has('mechanics'))
    sections.push(
      section(
        id('mechanics'),
        'Mechanics, step by step',
        concept.mechanics.flatMap((step, position) =>
          step.blocks.length > 0 ? [heading(`${position + 1}. ${step.title}`, 4), ...step.blocks] : [],
        ),
      ),
    );
  if (parts.has('examples')) sections.push(section(id('examples'), 'Ten study examples', examples(concept)));
  if (parts.has('conditions') && concept.conditions.length > 0)
    sections.push(section(id('conditions'), 'Market conditions', conditions(concept)));
  if (parts.has('timeframes') && concept.mtf.length > 0)
    sections.push(section(id('timeframes'), 'Timeframes', timeframes(concept)));
  if (parts.has('real-market'))
    sections.push(section(id('real-market'), 'Real-market walkthrough', realMarket(concept)));
  if (parts.has('risk')) sections.push(section(id('risk'), 'Risk management example', risk(concept)));
  if (parts.has('model') && (concept.model || concept.grading))
    sections.push(
      section(id('model'), concept.grading ? 'Model card and A+ gates' : 'Model card', modelCard(concept, context)),
    );
  if (parts.has('mistakes')) {
    const blocks = mistakes(concept);
    if (blocks.length > 0) sections.push(section(id('mistakes'), 'Failures, misconceptions and lookalikes', blocks));
  }
  if (parts.has('key-points') && concept.keyPoints.length > 0)
    sections.push(
      section(id('key-points'), 'Key points', [
        { type: 'callout', tone: 'tip', title: 'Remember', content: inlinesOf(concept.keyPoints) },
      ]),
    );
  if (parts.has('questions')) {
    const questions = conceptQuestions(
      options.data.practice.get(concept.id),
      options.settings.questionsPerConcept || 3,
      concept.title,
    );
    if (questions.length > 0) {
      const inline = options.settings.answerKey === 'inline';
      if (options.settings.answerKey === 'end') options.answerKey.push(...questions);
      sections.push(
        section(id('questions'), 'Practice questions', [{ type: 'qa', items: questions, showAnswers: inline }]),
      );
    }
  }
  if (parts.has('flashcards')) {
    const cards = conceptCards(options.data.practice.get(concept.id), concept.title);
    if (cards.length > 0) sections.push(section(id('flashcards'), 'Flashcards', [{ type: 'cards', cards }]));
  }
  if (parts.has('notes')) {
    const note = options.noteFor(concept.id);
    sections.push(
      section(id('notes'), 'My notes', [
        ...(note ? markdownBlocks(note) : []),
        { type: 'lines', count: note ? 4 : 8, label: note ? 'More notes' : 'Notes' },
      ]),
    );
  }
  return sections;
}

function noteLookup(data: BuildData) {
  const notes = new Map<string, string>();
  for (const note of [...data.records.conceptNotes].sort((a, b) => a.updatedAt - b.updatedAt)) {
    const previous = notes.get(note.ownerId);
    notes.set(note.ownerId, previous ? `${previous}\n\n${note.body}` : note.body);
  }
  return (conceptId: string) => notes.get(conceptId) ?? null;
}

function missingNote(settings: ArtifactSettings, data: BuildData): Block[] {
  const missing = settings.conceptIds.filter((id) => !data.guides.has(id));
  return missing.length > 0
    ? [
        paragraph(
          `${formatCount(missing.length, 'concept')} could not be found in this version of the content and were left out.`,
          'small',
        ),
      ]
    : [];
}

/** Every concept guide template and the PDF playbook. */
export function buildGuide(templateId: ArtifactTemplateId): Builder {
  return (settings, context, data) => {
    const concepts = chosenGuides(settings, data);
    const parts = new Set(settings.parts);
    const answerKey: QaItem[] = [];
    const noteFor = noteLookup(data);
    const sections = concepts.flatMap((concept, index) =>
      conceptChapter(concept, index, context, { parts, settings, data, answerKey, noteFor }),
    );
    const key = answerKeySection(answerKey);
    if (key) sections.push(key);
    const cards = parts.has('flashcards')
      ? concepts.flatMap((concept) => conceptCards(data.practice.get(concept.id), concept.title))
      : [];
    const libraries = [...new Set(concepts.map((concept) => concept.libraryLabel))];
    const template = TEMPLATE_TEXT[templateId];
    const overviewBlocks: ArtifactSection[] =
      concepts.length > 1
        ? [
            chapter('overview', 'In this guide', [
              paragraph(template.description),
              {
                type: 'table',
                columns: [
                  { label: '#', weight: 3, align: 'right' },
                  { label: 'Concept', weight: 18 },
                  { label: 'Library', weight: 10 },
                  { label: 'Summary', weight: 40 },
                ],
                rows: concepts.map((concept, index) => [
                  String(index + 1),
                  concept.title,
                  concept.libraryLabel,
                  concept.summary,
                ]),
              },
              ...missingNote(settings, data),
            ]),
          ]
        : [];
    return documentOf(templateId, settings, context, {
      summary: `${template.description} ${formatCount(concepts.length, 'concept')}, each with ${settings.parts.length} parts.`,
      facts: [
        { label: 'Concepts', value: String(concepts.length) },
        { label: 'Libraries', value: libraries.join(', ') || '–' },
        { label: 'Parts per concept', value: String(settings.parts.length) },
        {
          label: 'Charts',
          value: String(
            parts.has('figure') || parts.has('narrative') ? concepts.filter((concept) => concept.figure).length : 0,
          ),
        },
      ],
      sections: [...overviewBlocks, ...sections],
      datasets: cards.length > 0 ? [datasetOfCards(cards)] : [],
    });
  };
}

/** Study notes: a short revision sheet per concept. */
export const buildStudyNotes: Builder = (settings, context, data) => {
  const concepts = chosenGuides(settings, data);
  const parts = new Set(settings.parts);
  const answerKey: QaItem[] = [];
  const noteFor = noteLookup(data);
  const sections = concepts.flatMap((concept) => {
    const blocks: Block[] = [{ type: 'paragraph', content: [{ text: concept.summary }], style: 'lead' }];
    if (parts.has('overview')) blocks.push(...concept.definition.slice(0, 3));
    if (parts.has('objective') && concept.objective.length > 0)
      blocks.push({
        type: 'callout',
        tone: 'note',
        title: `Objective: ${concept.intentLabel}`,
        content: inlinesOf(concept.objective).slice(0, 3),
      });
    if (parts.has('figure') && concept.figure) blocks.push({ type: 'figure', ...concept.figure });
    if (parts.has('mechanics')) {
      blocks.push(heading('How to spot it', 4));
      blocks.push({
        type: 'checklist',
        items: concept.mechanics
          .filter((step) => ['formation', 'confirmation', 'invalidation'].includes(step.key))
          .map((step): ChecklistItem => ({ text: `${step.title}: ${textOf(step.blocks)}`, checked: false })),
      });
    }
    if (parts.has('key-points') && concept.keyPoints.length > 0)
      blocks.push({ type: 'callout', tone: 'tip', title: 'Key points', content: inlinesOf(concept.keyPoints) });
    if (parts.has('mistakes') && concept.misconceptions.length > 0)
      blocks.push(heading('Watch out for', 4), ...concept.misconceptions);
    if (parts.has('questions')) {
      const questions = conceptQuestions(
        data.practice.get(concept.id),
        Math.max(1, settings.questionsPerConcept),
        concept.title,
      );
      if (questions.length > 0) {
        if (settings.answerKey === 'end') answerKey.push(...questions);
        blocks.push(heading('Test yourself', 4), {
          type: 'qa',
          items: questions,
          showAnswers: settings.answerKey === 'inline',
        });
      }
    }
    if (parts.has('notes')) {
      const note = noteFor(concept.id);
      if (note) blocks.push(heading('My notes', 4), ...markdownBlocks(note));
      blocks.push({ type: 'lines', count: note ? 3 : 6, label: 'Notes' });
    }
    return [chapter(concept.id, concept.title, blocks)];
  });
  const key = answerKeySection(answerKey);
  if (key) sections.push(key);
  return documentOf('study-notes', settings, context, {
    summary: `Revision notes for ${formatCount(concepts.length, 'concept')}: the definition, how to spot it, the key points and the mistakes to avoid, with your own notes and space to write.`,
    facts: [
      { label: 'Concepts', value: String(concepts.length) },
      { label: 'Your notes included', value: String(concepts.filter((concept) => noteFor(concept.id)).length) },
    ],
    sections,
  });
};

/** The trading checklists: before the session, the A+ gates, each model, risk and review. */
export const buildTradingChecklist: Builder = (settings, context, data) => {
  const sections: ArtifactSection[] = [];
  sections.push(
    chapter('before', 'Before the session', [
      paragraph(
        'Work down this list before the session opens. Anything you cannot tick is a reason to stand aside today.',
        'muted',
      ),
      {
        type: 'checklist',
        items: [
          { text: 'Daily and 4H bias read and written down', checked: false, gate: true },
          {
            text: 'The draw on liquidity is marked: the external pool price is most likely to reach next',
            checked: false,
            gate: true,
          },
          {
            text: 'Buy-side and sell-side liquidity marked: old highs and lows, equal highs and lows, session highs and lows',
            checked: false,
          },
          { text: 'Premium and discount of the dealing range marked', checked: false },
          { text: 'High-impact news checked; no entries in the minutes around a release', checked: false },
          {
            text: 'The killzone I will trade and its times written down',
            checked: false,
            detail: 'London 02:00 to 05:00, New York 07:00 to 10:00 New York time',
          },
          { text: 'Maximum risk per trade and per day set', checked: false, gate: true },
          { text: 'The models I am allowed to trade today chosen', checked: false },
        ],
      },
    ]),
  );
  const rubric = context.rubric;
  if (rubric) {
    const maxScore = rubric.factors.reduce((sum, factor) => sum + factor.weight, 0);
    sections.push(
      chapter('gates', 'The A+ gates', [
        paragraph(
          `The house rubric: ${rubric.factors.length} factors worth ${maxScore} points. Gates must all be in place for an A or A+ grade; the others add points.`,
          'muted',
        ),
        {
          type: 'checklist',
          items: rubric.factors.map((factor) => ({
            text: `${factor.label} (${factor.weight} ${factor.weight === 1 ? 'point' : 'points'})`,
            checked: false,
            gate: factor.gate,
            ...(factor.rule ? { detail: factor.rule } : {}),
          })),
        },
        heading('Grades', 4),
        {
          type: 'table',
          columns: [
            { label: 'Grade', weight: 5 },
            { label: 'Needs', weight: 14 },
            { label: 'What it means', weight: 40 },
          ],
          rows: rubric.grades.map((band) => [
            band.grade,
            `${band.minScore}+ points, ${band.maxMissedGates === 0 ? 'every gate' : `at most ${band.maxMissedGates} gate${band.maxMissedGates === 1 ? '' : 's'} missed`}`,
            band.meaning,
          ]),
        },
      ]),
    );
  }
  const models = chosenGuides(settings, data).filter((concept) => concept.model !== null || concept.grading !== null);
  for (const concept of models) {
    const blocks: Block[] = [{ type: 'paragraph', content: [{ text: concept.summary }], style: 'muted' }];
    if (concept.model) {
      blocks.push({
        type: 'facts',
        items: [
          {
            label: 'Timeframes',
            value: `${concept.model.bias} bias, ${concept.model.setup} setup, ${concept.model.entry} entry`,
          },
          { label: 'Entry', value: concept.model.entryType },
          { label: 'Typical reward', value: `${concept.model.rr[0]} to ${concept.model.rr[1]} R` },
          ...(concept.study.window ? [{ label: 'Window', value: concept.study.window }] : []),
        ],
      });
      blocks.push({
        type: 'checklist',
        items: concept.model.checklist.map((runs) => ({ text: runs.map((run) => run.text).join(''), checked: false })),
      });
      if (concept.model.stop.length > 0) blocks.push(heading('Stop', 4), ...concept.model.stop);
      if (concept.model.target.length > 0) blocks.push(heading('Target', 4), ...concept.model.target);
    }
    if (concept.grading && concept.grading.requires.length > 0)
      blocks.push({
        type: 'callout',
        tone: 'warning',
        title: 'Extra gates for this model',
        content: concept.grading.requires.map((label) => [{ text: label }]),
      });
    sections.push(chapter(concept.id, concept.title, blocks));
  }
  if (settings.includePlaybooks) {
    for (const playbook of data.records.playbooks.filter((item) => item.status !== 'archived')) {
      const versions = data.records.versions.get(playbook.id) ?? [];
      const current = versions.find((version) => version.id === playbook.currentVersionId) ?? versions[0];
      const definition = current?.definition ?? playbook.draft;
      if (!definition || definition.checklist.length === 0) continue;
      sections.push(
        chapter(`playbook-${playbook.id}`, `My playbook: ${playbook.name}`, [
          paragraph(current ? `Version ${current.version}` : 'Draft', 'small'),
          { type: 'checklist', items: definition.checklist.map((item) => ({ text: item.text, checked: false })) },
          heading('Entry', 4),
          paragraph(describeEntry(definition)),
          heading('Risk', 4),
          { type: 'list', ordered: false, items: describeRisk(definition).map((line) => [{ text: line }]) },
        ]),
      );
    }
  }
  sections.push(
    chapter('risk', 'Risk, before the order', [
      {
        type: 'checklist',
        items: [
          { text: 'The stop sits beyond the liquidity the setup took, not inside it', checked: false, gate: true },
          {
            text: `Position sized so the stop costs no more than my risk per trade (${STUDY_ACCOUNT.riskPercent}% in the academy’s examples)`,
            checked: false,
            gate: true,
          },
          { text: 'The target is a real pool of liquidity, and the reward is at least 2R', checked: false },
          { text: 'Not over my maximum trades or loss for the session', checked: false, gate: true },
          { text: 'I know the exact price that proves me wrong', checked: false },
        ],
      },
    ]),
    chapter('after', 'After the trade', [
      {
        type: 'checklist',
        items: [
          { text: 'Logged in the journal with the screenshot, the plan and the result', checked: false },
          { text: 'Graded the setup honestly against the rubric', checked: false },
          { text: 'Noted every rule I broke, and what it cost', checked: false },
          { text: 'Wrote one thing to repeat and one thing to change', checked: false },
        ],
      },
      { type: 'lines', count: 6, label: 'Review notes' },
    ]),
  );
  return documentOf('trading-checklist', settings, context, {
    summary: `Print-ready checklists for the whole trade: the session preparation, ${rubric ? `the ${rubric.factors.length} factors of the A+ rubric, ` : ''}${formatCount(models.length, 'model')}${settings.includePlaybooks ? ', your own playbooks' : ''}, risk and review.`,
    facts: [
      { label: 'Models', value: String(models.length) },
      { label: 'Rubric factors', value: String(rubric?.factors.length ?? 0) },
    ],
    sections,
  });
};
