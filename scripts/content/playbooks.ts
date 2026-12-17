/**
 * Compiler stage: the starter playbook templates (Blueprint §18.5). Each template is checked against its schema, its
 * library setups must exist, and its definition must pass the playbook engine's own validation with no errors, so a
 * template the app offers can always be saved as a version. The checklist is generated here from the rules.
 */

import { basename } from 'node:path';
import type { PlaybookTemplate } from '../../src/engines/content';
import { tidyDefinition } from '../../src/engines/playbook/exchange';
import { validatePlaybook } from '../../src/engines/playbook/validate';
import type { ContentNode } from '../../src/engines/content';
import { PlaybookTemplateSchema } from '../../src/schemas/content/reference';

type Report = (severity: 'error' | 'warning', file: string, path: string, message: string) => void;

export interface TemplateStage {
  files: readonly string[];
  read: (file: string) => unknown;
  validate: <T>(schema: { safeParse: (value: unknown) => unknown }, value: unknown, file: string) => T | null;
  report: Report;
  compile: (key: string, markdown: string, file: string) => ContentNode[];
  md: Record<string, ContentNode[]>;
  /** Library concepts by id: their titles, and whether their markets have a setup to trade. */
  concepts: ReadonlyMap<string, { title: string; tradable: boolean }>;
}

export function compilePlaybookTemplates(stage: TemplateStage): PlaybookTemplate[] {
  const templates: PlaybookTemplate[] = [];
  const title = (id: string) => stage.concepts.get(id)?.title ?? id;
  for (const file of stage.files) {
    const template = stage.validate<PlaybookTemplate>(PlaybookTemplateSchema, stage.read(file), file);
    if (!template) continue;
    if (basename(file, '.yaml') !== template.id) stage.report('error', file, 'id', 'file name must match the id');
    for (const id of new Set([...template.conceptIds, ...template.definition.meta.conceptIds])) {
      const concept = stage.concepts.get(id);
      if (!concept) stage.report('error', file, 'conceptIds', `unknown concept "${id}"`);
      else if (!concept.tradable)
        stage.report('warning', file, 'conceptIds', `"${id}" has no setup to trade, so a scan cannot play it`);
    }
    const definition = tidyDefinition(template.definition, title);
    for (const issue of validatePlaybook(definition))
      stage.report(issue.severity, file, `definition.${issue.path}`, issue.message);
    stage.md[`playbook-template.${template.id}.description`] = stage.compile('description', template.description, file);
    templates.push({ ...template, definition });
  }
  return templates.sort((a, b) => a.title.localeCompare(b.title));
}
