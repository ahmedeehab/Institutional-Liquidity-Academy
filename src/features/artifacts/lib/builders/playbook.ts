/** A personal playbook in full: its rules in words, the checklist on its own page, its versions and its trades. */

import { formatShortDay } from '@/engines/artifacts/dates';
import { markdownBlocks } from '@/engines/artifacts/text';
import type { ArtifactSection, Block } from '@/engines/artifacts/types';
import {
  describeEntry,
  describeManagement,
  describeRisk,
  describeRuleLines,
  describeStop,
  describeTargets,
} from '@/engines/playbook/describe';
import type { PlaybookDefinition, PlaybookRule } from '@/engines/playbook/types';
import { chapter, documentOf, formatCount, heading, paragraph, section, type Builder } from './common';
import { journalChapters } from './reports';

const RULE_SECTIONS: {
  key: 'context' | 'time' | 'liquidity' | 'trigger' | 'invalidation';
  title: string;
  empty: string;
}[] = [
  { key: 'context', title: 'Context', empty: 'Any context.' },
  { key: 'time', title: 'Time', empty: 'Any time.' },
  { key: 'liquidity', title: 'Liquidity', empty: 'No liquidity rule.' },
  { key: 'trigger', title: 'Trigger', empty: 'No trigger rule.' },
  { key: 'invalidation', title: 'Invalidation', empty: 'Nothing cancels the setup besides the stop.' },
];

function ruleBlocks(tree: PlaybookRule, empty: string, title: (id: string) => string): Block[] {
  const lines = describeRuleLines(tree, title);
  if (lines.length === 0) return [paragraph(empty, 'muted')];
  return [
    {
      type: 'list',
      ordered: false,
      items: lines.map((line) => [
        { text: `${'– '.repeat(Math.max(0, line.path.split('.').length - 1))}${line.text}` },
      ]),
    },
  ];
}

function definitionSections(definition: PlaybookDefinition, title: (id: string) => string): ArtifactSection[] {
  const sections: ArtifactSection[] = [];
  const meta: Block[] = [];
  if (definition.meta.description.trim()) meta.push(...markdownBlocks(definition.meta.description));
  meta.push({
    type: 'facts',
    items: [
      { label: 'Instruments', value: definition.meta.instruments.join(', ') || 'Any' },
      { label: 'Timeframes', value: definition.meta.timeframes.join(', ') || 'Any' },
      { label: 'Setups', value: definition.meta.conceptIds.map(title).join(', ') || '–' },
      { label: 'Tags', value: definition.meta.tags.join(', ') || '–' },
    ],
  });
  sections.push(section('about', 'About this playbook', meta));
  for (const rule of RULE_SECTIONS.slice(0, 4))
    sections.push(section(rule.key, rule.title, ruleBlocks(definition[rule.key], rule.empty, title)));
  sections.push(
    section('entry', 'Entry', [
      paragraph(describeEntry(definition)),
      ...ruleBlocks(definition.entry.rule, 'No extra entry condition.', title),
    ]),
    section('risk', 'Risk', [
      { type: 'list', ordered: false, items: describeRisk(definition).map((line) => [{ text: line }]) },
      paragraph(`Stop: ${describeStop(definition.risk.stop)}`),
    ]),
    section('targets', 'Targets and management', [
      paragraph(describeTargets(definition.targets)),
      ...(definition.management.length > 0
        ? [
            {
              type: 'list' as const,
              ordered: false,
              items: definition.management.map((rule) => [{ text: describeManagement(rule) }]),
            },
          ]
        : [paragraph('No management rules: the trade runs to its stop or target.', 'muted')]),
    ]),
    section('invalidation', 'Invalidation', ruleBlocks(definition.invalidation, RULE_SECTIONS[4]!.empty, title)),
  );
  if (definition.examples.length > 0)
    sections.push(
      section('examples', 'Examples', [
        {
          type: 'list',
          ordered: false,
          items: definition.examples.map((example) => [
            {
              text:
                example.type === 'journal-entry'
                  ? 'Journal trade'
                  : `Generated example${example.conceptId ? ` (${title(example.conceptId)})` : ''}`,
              bold: true,
            },
            { text: example.caption ? `: ${example.caption}` : '' },
          ]),
        },
      ]),
    );
  return sections;
}

export const buildPersonalPlaybook: Builder = (settings, context, data) => {
  const { playbooks, versions } = data.records;
  const playbook =
    playbooks.find((item) => item.id === settings.playbookId) ??
    playbooks.find((item) => item.status === 'active') ??
    playbooks[0];
  const title = (id: string) => context.conceptById.get(id)?.title ?? id;
  if (!playbook)
    return documentOf('personal-playbook', settings, context, {
      summary: 'No playbook yet. Create one in Journal → Playbooks, then make its PDF here.',
      facts: [],
      sections: [
        chapter('none', 'No playbook', [
          paragraph('There is no playbook on this profile yet. Build one from a template in Journal → Playbooks.'),
        ]),
      ],
    });
  const history = [...(versions.get(playbook.id) ?? [])].sort((a, b) => b.version - a.version);
  const current = history.find((version) => version.id === playbook.currentVersionId) ?? history[0];
  const definition = current?.definition ?? playbook.draft;
  const sections: ArtifactSection[] = [];
  if (!definition)
    sections.push(chapter('empty', 'Rules', [paragraph('This playbook has no saved version yet.', 'muted')]));
  else {
    sections.push(
      chapter('rules', 'The rules', [
        paragraph(
          current
            ? `Version ${current.version}, saved ${formatShortDay(current.createdAt, context.zone)}.`
            : 'Unsaved draft.',
          'muted',
        ),
      ]),
    );
    sections.push(...definitionSections(definition, title));
    sections.push(
      chapter('checklist', 'Checklist', [
        paragraph('Tick every item before the order goes in. One empty box means no trade.', 'muted'),
        { type: 'checklist', items: definition.checklist.map((item) => ({ text: item.text, checked: false })) },
        { type: 'lines', count: 5, label: 'Notes for this trade' },
      ]),
    );
  }
  if (history.length > 0)
    sections.push(
      chapter('versions', 'Versions', [
        {
          type: 'table',
          columns: [
            { label: 'Version', weight: 5, align: 'right' },
            { label: 'Saved', weight: 8 },
            { label: 'What changed', weight: 40 },
          ],
          rows: history.map((version) => [
            String(version.version),
            formatShortDay(version.createdAt, context.zone),
            version.changelog || '–',
          ]),
        },
      ]),
    );
  const entries = data.records.journal.filter((entry) => entry.playbookId === playbook.id);
  sections.push(
    chapter('performance', 'How its trades have done', [
      paragraph(`${formatCount(entries.length, 'journal entry', 'journal entries')} use this playbook.`, 'muted'),
    ]),
  );
  if (entries.length > 0) sections.push(...journalChapters(entries, data.records, context, 'playbook', false));
  if (playbook.draft && current)
    sections.push(
      chapter('draft', 'Unsaved draft', [
        paragraph('This playbook also has an unsaved draft; the PDF shows the saved version.', 'muted'),
        heading('Draft checklist', 4),
        { type: 'checklist', items: playbook.draft.checklist.map((item) => ({ text: item.text, checked: false })) },
      ]),
    );
  return documentOf('personal-playbook', settings, context, {
    title: playbook.name,
    subtitle: current
      ? `Version ${current.version} · ${playbook.status === 'active' ? 'Active' : playbook.status === 'draft' ? 'Draft' : 'Archived'}`
      : 'Draft',
    summary: definition?.meta.description.trim()
      ? definition.meta.description.trim().split('\n')[0]!.slice(0, 400)
      : `The rules, checklist and record of the playbook “${playbook.name}”.`,
    facts: [
      { label: 'Version', value: current ? String(current.version) : 'Draft' },
      { label: 'Checklist items', value: String(definition?.checklist.length ?? 0) },
      { label: 'Journal entries', value: String(entries.length) },
    ],
    sections,
  });
};
