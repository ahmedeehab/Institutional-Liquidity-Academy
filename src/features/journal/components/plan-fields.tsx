'use client';

/**
 * The plan (Blueprint §15.2 plan): the playbook version the trade followed and its checklist, or, without a playbook,
 * the house A+ rubric as a checklist that grades the setup with the same rules as the pre-trade checklist. The share of
 * the checklist met is the trade's process compliance (the playbook-drift insight compares it across versions).
 */

import { useMemo } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import Link from 'next/link';
import { FactorPoints, GateChip, GradeBadge } from '@/components/domain/chips';
import { Checkbox } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { href } from '@/config/route-utils';
import { GRADE_FACTOR_GROUPS, type GradeFactorGroup, type GradingRubric } from '@/engines/grading/types';
import { RuleCheck } from '@/components/domain/rule-check';
import { checklistCompliance } from '@/engines/journal/samples';
import { journalEvaluation } from '@/engines/playbook/journal';
import type { PlaybookVersionOption } from '../hooks/use-journal';
import { rubricGrade } from '../lib/checklist';
import { formRuleInput, type EntryFormValues } from '../lib/form';
import type { JournalConceptOption } from '../types';
import { EditorSection, SelectField } from './editor-fields';

const GROUP_LABELS: Record<GradeFactorGroup, string> = {
  narrative: 'Narrative',
  time: 'Time',
  liquidity: 'Liquidity',
  structure: 'Structure',
  location: 'Location',
  risk: 'Risk',
};

interface ChecklistRow {
  id: string;
  label: string;
  group: string | null;
  weight: number | null;
  gate: boolean;
}

export function PlanFields({
  rubric,
  versions,
  concepts,
  timeZone,
}: {
  rubric: GradingRubric;
  versions: readonly PlaybookVersionOption[];
  concepts: readonly JournalConceptOption[];
  timeZone: string;
}) {
  const { control, setValue, getValues } = useFormContext<EntryFormValues>();
  const versionId = useWatch({ control, name: 'playbookVersionId' });
  const checklist = useWatch({ control, name: 'checklist' });
  const version = versions.find((item) => item.id === versionId) ?? null;
  // Archived and deleted playbooks are not offered, but an entry already linked to one keeps it.
  const choices = versions.filter((item) => item.selectable || item.id === versionId);
  const rows: ChecklistRow[] = useMemo(
    () =>
      version
        ? version.definition.checklist.map((item) => ({
            id: item.id,
            label: item.text,
            group: null,
            weight: null,
            gate: false,
          }))
        : rubric.factors.map((factor) => ({
            id: factor.id,
            label: factor.label,
            group: GROUP_LABELS[factor.group],
            weight: factor.weight,
            gate: factor.gate,
          })),
    [version, rubric],
  );
  const grade = version ? null : rubricGrade(rubric, checklist);
  const compliance = checklistCompliance(Object.fromEntries(rows.map((row) => [row.id, checklist[row.id] === true])));
  const groups = version ? [null] : GRADE_FACTOR_GROUPS.map((group) => GROUP_LABELS[group]);

  return (
    <EditorSection
      id="plan"
      title="Plan"
      description={
        version
          ? `The checklist of ${version.label}. What you met is your process compliance for the trade.`
          : 'The house A+ checklist grades the setup the way the library grades its examples. Link a playbook to use its own checklist.'
      }
      aside={
        <div className="flex items-center gap-2">
          {grade && <GradeBadge grade={grade.grade} size="md" />}
          {compliance !== null && (
            <span className="numeric rounded-md bg-muted px-2 py-1 text-xs font-medium">{compliance}% met</span>
          )}
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {choices.length > 0 ? (
          <SelectField
            name="playbookVersionId"
            label="Playbook"
            noneLabel="None: the house A+ checklist"
            options={choices.map((item) => ({ value: item.id, label: item.label }))}
          />
        ) : (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            No saved playbooks yet.{' '}
            <Link href={href('playbooks')} className="text-primary underline-offset-4 hover:underline">
              Build one
            </Link>{' '}
            to journal trades against its own rules.
          </p>
        )}
      </div>
      <fieldset className="mt-4 flex flex-col gap-3">
        <legend className="sr-only">Checklist</legend>
        {groups.map((group) => {
          const items = rows.filter((row) => row.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group ?? 'items'} className="flex flex-col gap-1.5">
              {group && <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{group}</p>}
              <ul className="grid gap-1.5 md:grid-cols-2">
                {items.map((row) => (
                  <li key={row.id} className="flex items-start gap-2 rounded-md border p-2">
                    <Controller
                      control={control}
                      name={`checklist.${row.id}`}
                      render={({ field }) => (
                        <Checkbox
                          id={`checklist-${row.id}`}
                          checked={field.value === true}
                          onCheckedChange={(checked) => {
                            // Unticked items are stored as false, so the share met counts the whole checklist.
                            const next = { ...getValues('checklist') };
                            for (const item of rows) next[item.id] = next[item.id] === true;
                            next[row.id] = checked === true;
                            setValue('checklist', next, { shouldDirty: true });
                          }}
                          className="mt-0.5"
                        />
                      )}
                    />
                    <Label htmlFor={`checklist-${row.id}`} className="text-sm leading-snug font-normal">
                      {row.label}
                      {row.weight !== null && <FactorPoints weight={row.weight} />}
                      {row.gate && <GateChip />}
                    </Label>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </fieldset>
      {version && <PlanRuleCheck version={version} concepts={concepts} timeZone={timeZone} />}
      {grade && grade.missedGates.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Gates not met:{' '}
          {grade.missedGates.map((id) => rubric.factors.find((factor) => factor.id === id)?.label ?? id).join('; ')}.
        </p>
      )}
    </EditorSection>
  );
}

/** The version's rules against what the entry records, updated as the form changes. */
function PlanRuleCheck({
  version,
  concepts,
  timeZone,
}: {
  version: PlaybookVersionOption;
  concepts: readonly JournalConceptOption[];
  timeZone: string;
}) {
  const { control } = useFormContext<EntryFormValues>();
  const [
    direction,
    at,
    entries,
    riskPercent,
    conceptIds,
    conditions,
    htfBias,
    triggerClassification,
    pdArray,
    entryTiming,
    stopPlacement,
    plannedR,
  ] = useWatch({
    control,
    name: [
      'direction',
      'at',
      'entries',
      'riskPercent',
      'conceptIds',
      'conditions',
      'htfBias',
      'triggerClassification',
      'pdArray',
      'entryTiming',
      'stopPlacement',
      'plannedR',
    ],
  });
  const input = formRuleInput(
    {
      direction,
      at,
      entries,
      riskPercent,
      conceptIds,
      conditions,
      htfBias,
      triggerClassification,
      pdArray,
      entryTiming,
      stopPlacement,
      plannedR,
    },
    timeZone,
  );
  if (!input) return null;
  const evaluation = journalEvaluation(input, version.definition);
  return (
    <div className="mt-4 flex flex-col gap-2 rounded-lg border p-3">
      <h3 className="text-sm font-medium">Rules of {version.label}</h3>
      <RuleCheck
        evaluation={evaluation}
        conceptTitle={(id) => concepts.find((concept) => concept.id === id)?.title ?? id}
        unknownNote="The journal records the context, the plan’s reward, the risk and the time; the rules about the take, the shift and the entry’s level are checked in the simulator and by scans."
      />
    </div>
  );
}
