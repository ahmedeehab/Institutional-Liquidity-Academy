'use client';

/**
 * Psychology and review (Blueprint §15.2): the state before the trade, emotions, rules broken and confidence; then the
 * review: its status, the mistakes made, review notes and lessons, with the liquidity questions as a prompt.
 */

import { useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LIQUIDITY_PROMPTS } from '@/engines/journal/review';
import { CAUTION_EMOTIONS, type Taxonomy } from '@/engines/journal/taxonomy';
import { REVIEW_STATUSES } from '@/engines/journal/types';
import { MAX_NOTES, MAX_RULE_BREAKS, type EntryFormValues } from '../lib/form';
import { CONFIDENCE_LABELS, REVIEW_STATUS_LABELS } from '../lib/labels';
import type { TagCreator } from './context-fields';
import { EditorSection, FieldError, FieldShell, TextField } from './editor-fields';
import { NotesEditor } from './notes-editor';
import { TagPicker } from './tag-picker';

function RuleBreaks() {
  const { control } = useFormContext<EntryFormValues>();
  const [text, setText] = useState('');
  return (
    <Controller
      control={control}
      name="ruleBreaks"
      render={({ field }) => {
        const add = () => {
          const item = text.trim();
          if (!item || field.value.includes(item) || field.value.length >= MAX_RULE_BREAKS) return;
          field.onChange([...field.value, item]);
          setText('');
        };
        return (
          <FieldShell label="Rules broken" htmlFor="rule-break-input" name="ruleBreaks">
            {field.value.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Rules broken">
                {field.value.map((item) => (
                  <li key={item}>
                    <Badge variant="outline" className="gap-1 pr-1 text-xs font-normal">
                      {item}
                      <button
                        type="button"
                        className="rounded-sm p-0.5 hover:bg-foreground/10"
                        aria-label={`Remove “${item}”`}
                        onClick={() => field.onChange(field.value.filter((value) => value !== item))}
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input
                id="rule-break-input"
                value={text}
                maxLength={160}
                placeholder="e.g. Took a second trade after a loss"
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    add();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={add} disabled={!text.trim()}>
                <Plus aria-hidden />
                Add
              </Button>
            </div>
          </FieldShell>
        );
      }}
    />
  );
}

export function PsychologyFields({ taxonomy, creator }: { taxonomy: Taxonomy; creator: TagCreator }) {
  const { control } = useFormContext<EntryFormValues>();
  return (
    <EditorSection id="psychology" title="Psychology" description="How you were before and during the trade.">
      <div className="grid gap-5 md:grid-cols-2">
        <TextField
          name="preTradeState"
          label="State before the trade"
          placeholder="e.g. Rested, focused after the morning review"
          maxLength={500}
        />
        <FieldShell label="Confidence" name="confidence">
          <Controller
            control={control}
            name="confidence"
            render={({ field }) => (
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                className="flex flex-wrap gap-3"
                aria-label="Confidence from 1 (very low) to 5 (very high)"
              >
                {(['1', '2', '3', '4', '5'] as const).map((level) => (
                  <div key={level} className="flex items-center gap-1.5">
                    <RadioGroupItem value={level} id={`confidence-${level}`} />
                    <Label
                      htmlFor={`confidence-${level}`}
                      className="text-sm font-normal"
                      title={CONFIDENCE_LABELS[Number(level) as 1]}
                    >
                      {level}
                    </Label>
                  </div>
                ))}
                {field.value !== '' && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => field.onChange('')}>
                    Clear
                  </Button>
                )}
              </RadioGroup>
            )}
          />
        </FieldShell>
        <FieldShell label="Emotions" name="emotions">
          <Controller
            control={control}
            name="emotions"
            render={({ field }) => (
              <TagPicker
                label="Emotions"
                options={taxonomy.byCategory.emotion.map((tag) => ({
                  id: tag.id,
                  label: tag.label,
                  caution: CAUTION_EMOTIONS.includes(tag.id),
                  group: tag.system ? undefined : 'Yours',
                }))}
                value={field.value}
                onChange={field.onChange}
                onCreate={(label) => creator.create('emotion', label)}
              />
            )}
          />
        </FieldShell>
        <RuleBreaks />
      </div>
    </EditorSection>
  );
}

export function ReviewFields({ taxonomy, creator }: { taxonomy: Taxonomy; creator: TagCreator }) {
  const { control } = useFormContext<EntryFormValues>();
  return (
    <EditorSection
      id="review"
      title="Review"
      description="Look back at the trade once it is over: what the liquidity did, and what you did."
    >
      <div className="flex flex-col gap-5">
        <FieldShell label="Status" name="reviewStatus">
          <Controller
            control={control}
            name="reviewStatus"
            render={({ field }) => (
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                className="flex flex-wrap gap-4"
                aria-label="Review status"
              >
                {REVIEW_STATUSES.map((status) => (
                  <div key={status} className="flex items-center gap-1.5">
                    <RadioGroupItem value={status} id={`review-${status}`} />
                    <Label htmlFor={`review-${status}`} className="text-sm font-normal">
                      {REVIEW_STATUS_LABELS[status]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            )}
          />
        </FieldShell>
        <FieldShell label="Mistakes" name="mistakes">
          <Controller
            control={control}
            name="mistakes"
            render={({ field }) => (
              <TagPicker
                label="Mistakes"
                options={taxonomy.byCategory.mistake.map((tag) => ({
                  id: tag.id,
                  label: tag.label,
                  group: tag.system ? undefined : 'Yours',
                }))}
                value={field.value}
                onChange={field.onChange}
                onCreate={(label) => creator.create('mistake', label)}
              />
            )}
          />
        </FieldShell>
        <Controller
          control={control}
          name="reviewNotes"
          render={({ field }) => (
            <FieldShell label="Review notes" htmlFor="review-notes" name="reviewNotes">
              <NotesEditor
                id="review-notes"
                label="Review notes"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                maxLength={MAX_NOTES}
                placeholder={LIQUIDITY_PROMPTS.join('\n')}
                actions={
                  field.value.trim() === '' ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => field.onChange(LIQUIDITY_PROMPTS.map((prompt) => `**${prompt}**\n\n`).join('\n'))}
                    >
                      Start from the liquidity questions
                    </Button>
                  ) : null
                }
              />
            </FieldShell>
          )}
        />
        <Controller
          control={control}
          name="lessonsLearned"
          render={({ field }) => (
            <FieldShell label="Lessons learned" htmlFor="lessons" name="lessonsLearned">
              <NotesEditor
                id="lessons"
                label="Lessons learned"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                rows={4}
                maxLength={MAX_NOTES}
                placeholder="One thing to repeat, one thing to change."
              />
            </FieldShell>
          )}
        />
        <FieldError name="reviewStatus" />
      </div>
    </EditorSection>
  );
}
