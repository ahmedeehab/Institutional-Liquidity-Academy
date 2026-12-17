/**
 * The playbook file (Blueprint §18.5): one playbook with every version and its draft, as JSON another profile or
 * device can import. Imports are checked against the schema in the feature layer, then tidied here.
 */

import { withChecklist } from './definition';
import type { ConceptTitle } from './describe';
import { FEATURE_REGISTRY_VERSION } from './registry';
import { normalizeRule } from './tree';
import { PLAYBOOK_EXPORT_FORMAT, PLAYBOOK_EXPORT_VERSION, type PlaybookDefinition, type PlaybookExport } from './types';

export interface ExportSource {
  name: string;
  status: string;
  tags: string[];
  templateId: string | null;
  versions: { version: number; changelog: string; createdAt: number; definition: PlaybookDefinition }[];
  draft: PlaybookDefinition | null;
}

export function playbookToExport(source: ExportSource, exportedAt: number): PlaybookExport {
  return {
    format: PLAYBOOK_EXPORT_FORMAT,
    version: PLAYBOOK_EXPORT_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    registryVersion: FEATURE_REGISTRY_VERSION,
    playbook: { name: source.name, status: source.status, tags: source.tags, templateId: source.templateId },
    versions: [...source.versions]
      .sort((a, b) => a.version - b.version)
      .map((version) => ({
        version: version.version,
        changelog: version.changelog,
        createdAt: new Date(version.createdAt).toISOString(),
        definition: version.definition,
      })),
    draft: source.draft,
  };
}

/** A definition read from a file or template, tidied: groups normalised and the checklist rewritten. */
export function tidyDefinition(definition: PlaybookDefinition, conceptTitle?: ConceptTitle): PlaybookDefinition {
  return withChecklist(
    {
      ...definition,
      context: normalizeRule(definition.context),
      time: normalizeRule(definition.time),
      liquidity: normalizeRule(definition.liquidity),
      trigger: normalizeRule(definition.trigger),
      entry: { ...definition.entry, rule: normalizeRule(definition.entry.rule) },
      invalidation: normalizeRule(definition.invalidation, 'any'),
    },
    conceptTitle,
  );
}

/** "silver-bullet-v3.playbook.json" */
export function exportFileName(name: string, version: number | null): string {
  const slug =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'playbook';
  return `${slug}${version ? `-v${version}` : ''}.playbook.json`;
}
