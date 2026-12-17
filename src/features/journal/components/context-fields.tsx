'use client';

/**
 * The liquidity context of the trade (Blueprint §15.2 context): session, market condition, HTF bias, draw on
 * liquidity, the trigger's classification, the PD array, the timeframes, where the stop sat against the sweep and
 * whether the entry waited for confirmation, the concepts behind it, and its setup and confluence tags.
 */

import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { BIAS_LABELS, CLASS_LABELS, CONDITION_LABELS, LIBRARY_LABELS, PD_ARRAY_LABELS } from '@/config/labels';
import { LIQUIDITY_CLASSES, MARKET_CONDITIONS, PD_ARRAY_TYPES, TIMEFRAMES, type TimeframeId } from '@/engines/core';
import { JOURNAL_SESSIONS, normaliseSymbol, sessionOfTime } from '@/engines/journal/derive';
import { makeCustomTag, type Taxonomy, type TagCategory } from '@/engines/journal/taxonomy';
import { ENTRY_TIMINGS, STOP_PLACEMENTS } from '@/engines/journal/types';
import { fromLocalInput, type EntryFormValues } from '../lib/form';
import { ENTRY_TIMING_LABELS, STOP_PLACEMENT_LABELS } from '../lib/labels';
import type { JournalConceptOption } from '../types';
import { EditorSection, FieldShell, SelectField, TextField } from './editor-fields';
import { TagPicker } from './tag-picker';

const CHART_TIMEFRAMES: TimeframeId[] = ['D1', 'H4', 'H1', 'M15', 'M5', 'M1'];

export interface TagCreator {
  create: (category: TagCategory, label: string) => Promise<{ id: string } | { error: string }>;
}

/** Creates a custom tag for a category, through the profile's settings. */
export function tagCreator(
  taxonomy: Taxonomy,
  save: (tag: { id: string; category: TagCategory; label: string }) => Promise<void>,
): TagCreator {
  return {
    create: async (category, label) => {
      const made = makeCustomTag(taxonomy, category, label);
      if (!made.ok) return { error: made.reason };
      await save(made.tag);
      return { id: made.tag.id };
    },
  };
}

export function ContextFields({
  taxonomy,
  concepts,
  creator,
  timeZone,
}: {
  taxonomy: Taxonomy;
  concepts: readonly JournalConceptOption[];
  creator: TagCreator;
  timeZone: string;
}) {
  const { control } = useFormContext<EntryFormValues>();
  const entries = useWatch({ control, name: 'entries' });
  const at = useWatch({ control, name: 'at' });
  const firstTime = fromLocalInput(entries[0]?.time ?? at, timeZone);
  const clockSession = firstTime === null ? null : sessionOfTime(firstTime);
  const tagOptions = (category: TagCategory) =>
    taxonomy.byCategory[category].map((tag) => ({
      id: tag.id,
      label: tag.label,
      group: tag.system ? undefined : 'Yours',
    }));
  const instrument = normaliseSymbol(useWatch({ control, name: 'instrument' }) ?? '');

  return (
    <EditorSection
      id="context"
      title="Context"
      description="The liquidity story behind the trade: where price was drawn, what was taken and how you entered."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField
          name="session"
          label="Session"
          noneLabel={clockSession ? `By the clock (${clockSession})` : 'By the clock'}
          options={JOURNAL_SESSIONS.map((session) => ({ value: session, label: session }))}
          description="Read from the New York clock unless you choose one."
        />
        <SelectField
          name="htfBias"
          label="Higher-timeframe bias"
          noneLabel="Not set"
          options={(['bullish', 'bearish', 'neutral'] as const).map((bias) => ({
            value: bias,
            label: BIAS_LABELS[bias],
          }))}
        />
        <TextField
          name="drawOnLiquidity"
          label="Draw on liquidity"
          placeholder="e.g. the Asian session high"
          maxLength={200}
          description={`The pool price was drawn to${instrument ? ` on ${instrument}` : ''}.`}
        />
        <SelectField
          name="triggerClassification"
          label="Trigger classification"
          noneLabel="Not classified"
          options={LIQUIDITY_CLASSES.map((item) => ({ value: item, label: CLASS_LABELS[item] }))}
          description="How price dealt with the pool it took."
        />
        <SelectField
          name="pdArray"
          label="PD array"
          noneLabel="None"
          options={PD_ARRAY_TYPES.map((item) => ({ value: item, label: PD_ARRAY_LABELS[item] }))}
          description="The array the entry was taken from."
        />
        <SelectField
          name="stopPlacement"
          label="Stop placement"
          noneLabel="Not recorded"
          options={STOP_PLACEMENTS.map((item) => ({ value: item, label: STOP_PLACEMENT_LABELS[item] }))}
          description="Against the extreme of the sweep."
        />
        <SelectField
          name="entryTiming"
          label="Entry timing"
          noneLabel="Not recorded"
          options={ENTRY_TIMINGS.map((item) => ({ value: item, label: ENTRY_TIMING_LABELS[item] }))}
          description="Before or after the shift that confirmed the setup."
        />
        <FieldShell label="Timeframes" name="timeframes" className="sm:col-span-2">
          <Controller
            control={control}
            name="timeframes"
            render={({ field }) => (
              <ToggleGroup
                type="multiple"
                value={field.value}
                onValueChange={(value) => field.onChange(CHART_TIMEFRAMES.filter((item) => value.includes(item)))}
                aria-label="Timeframes used"
                className="flex-wrap gap-1"
              >
                {CHART_TIMEFRAMES.map((timeframe) => (
                  <ToggleGroupItem key={timeframe} value={timeframe} variant="outline" className="h-8 px-3 text-xs">
                    {TIMEFRAMES[timeframe].label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />
        </FieldShell>
      </div>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <FieldShell label="Market condition" name="conditions">
          <Controller
            control={control}
            name="conditions"
            render={({ field }) => (
              <TagPicker
                label="Conditions"
                options={MARKET_CONDITIONS.map((item) => ({ id: item, label: CONDITION_LABELS[item] }))}
                value={field.value}
                onChange={(value) => field.onChange(value)}
                max={6}
              />
            )}
          />
        </FieldShell>
        <FieldShell label="Concepts" name="conceptIds">
          <Controller
            control={control}
            name="conceptIds"
            render={({ field }) => (
              <TagPicker
                label="Concepts"
                options={concepts.map((concept) => ({
                  id: concept.id,
                  label: concept.title,
                  group: LIBRARY_LABELS[concept.library],
                }))}
                value={field.value}
                onChange={(value) => field.onChange(value)}
                fallbackLabel={(id) => id.replace(/-/g, ' ')}
              />
            )}
          />
        </FieldShell>
        <FieldShell label="Setup" name="tags">
          <Controller
            control={control}
            name="tags"
            render={({ field }) => {
              const setups = field.value.filter((id) => taxonomy.byId.get(id)?.category !== 'confluence');
              const others = field.value.filter((id) => taxonomy.byId.get(id)?.category === 'confluence');
              return (
                <TagPicker
                  label="Setups"
                  options={tagOptions('setup')}
                  value={setups}
                  onChange={(value) => field.onChange([...value, ...others])}
                  onCreate={(label) => creator.create('setup', label)}
                  fallbackLabel={(id) => id.replace(/-/g, ' ')}
                />
              );
            }}
          />
        </FieldShell>
        <FieldShell label="Confluences" name="tags">
          <Controller
            control={control}
            name="tags"
            render={({ field }) => {
              const confluences = field.value.filter((id) => taxonomy.byId.get(id)?.category === 'confluence');
              const others = field.value.filter((id) => taxonomy.byId.get(id)?.category !== 'confluence');
              return (
                <TagPicker
                  label="Confluences"
                  options={tagOptions('confluence')}
                  value={confluences}
                  onChange={(value) => field.onChange([...others, ...value])}
                  onCreate={(label) => creator.create('confluence', label)}
                />
              );
            }}
          />
        </FieldShell>
      </div>
    </EditorSection>
  );
}
