'use client';

/**
 * One text question (single choice, multi-select, true or false) with its options, the check, and the feedback that
 * follows: right or wrong, the chosen option's feedback and the explanation. Shared by quizzes, module assessments
 * and lesson checkpoints.
 */

import { Check, X } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Button } from '@/components/ui/button';
import type { ContentNode } from '@/engines/content';
import type { QuestionInstance, QuestionResponse } from '@/engines/quiz';
import { cn } from '@/lib/cn';

export interface QuestionOutcome {
  correct: boolean;
  feedback: string;
}

export interface QuestionCardProps {
  item: QuestionInstance;
  /** Compiled Markdown of the question (stem and explanation), when the chunk carries it. */
  md?: Record<string, ContentNode[]>;
  response: QuestionResponse | null;
  onRespond: (response: QuestionResponse) => void;
  /** Set once the answer has been checked. */
  outcome: QuestionOutcome | null;
  onCheck: () => void;
  number?: number;
  total?: number;
}

function selectedIds(response: QuestionResponse | null): string[] {
  if (!response) return [];
  if (response.type === 'single-choice') return [response.optionId];
  if (response.type === 'multi-select') return response.optionIds;
  return [];
}

function isKey(item: QuestionInstance, optionId: string): boolean {
  const key = item.answerKey;
  if (key.type === 'single-choice') return key.optionId === optionId;
  if (key.type === 'multi-select') return key.optionIds.includes(optionId);
  return false;
}

export function QuestionCard({ item, md, response, onRespond, outcome, onCheck, number, total }: QuestionCardProps) {
  const checked = outcome !== null;
  const stem = md?.[`question.${item.questionId ?? item.instanceId}.stem`];
  const explanation = md?.[`question.${item.questionId ?? item.instanceId}.explanation`];
  const selected = selectedIds(response);
  const multi = item.type === 'multi-select';

  const choose = (optionId: string) => {
    if (checked) return;
    if (multi) {
      const ids = selected.includes(optionId) ? selected.filter((id) => id !== optionId) : [...selected, optionId];
      onRespond({ type: 'multi-select', optionIds: ids });
    } else onRespond({ type: 'single-choice', optionId });
  };

  const answered = response !== null && (response.type !== 'multi-select' || response.optionIds.length > 0);

  return (
    <article className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5" aria-live="polite">
      {number !== undefined && total !== undefined ? (
        <p className="numeric text-xs text-muted-foreground">
          Question {number} of {total}
          {multi ? ' · choose every answer that applies' : ''}
        </p>
      ) : null}
      {stem ? <ContentBlocks nodes={stem} className="font-medium" /> : <p className="font-medium">{item.stem}</p>}

      {item.type === 'true-false' ? (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="True or false">
          {[true, false].map((value) => {
            const picked = response?.type === 'true-false' && response.value === value;
            const key = item.answerKey.type === 'true-false' && item.answerKey.value === value;
            return (
              <Button
                key={String(value)}
                type="button"
                variant={picked ? 'default' : 'outline'}
                aria-pressed={picked}
                disabled={checked}
                onClick={() => onRespond({ type: 'true-false', value, justificationOptionId: null })}
                className={cn(checked && key && 'ring-2 ring-emerald-500/70')}
              >
                {value ? 'True' : 'False'}
              </Button>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-2" role={multi ? 'group' : 'radiogroup'} aria-label="Answers">
          {item.options.map((option) => {
            const picked = selected.includes(option.id);
            const right = checked && isKey(item, option.id);
            const wrong = checked && picked && !isKey(item, option.id);
            return (
              <li key={option.id}>
                <button
                  type="button"
                  role={multi ? 'checkbox' : 'radio'}
                  aria-checked={picked}
                  disabled={checked}
                  onClick={() => choose(option.id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                    picked ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
                    right && 'border-emerald-500/70 bg-emerald-500/10',
                    wrong && 'border-destructive/70 bg-destructive/10',
                    checked && 'cursor-default',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center border',
                      multi ? 'rounded-sm' : 'rounded-full',
                      picked && 'border-primary bg-primary text-primary-foreground',
                    )}
                  >
                    {picked ? <Check className="size-3" /> : null}
                  </span>
                  <span className="flex-1">{option.text}</span>
                  {right ? <Check className="size-4 shrink-0 text-emerald-600" aria-label="Correct answer" /> : null}
                  {wrong ? <X className="size-4 shrink-0 text-destructive" aria-label="Wrong answer" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {checked ? (
        <div
          className={cn(
            'flex flex-col gap-2 rounded-lg border p-3 text-sm',
            outcome.correct ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-destructive/40 bg-destructive/5',
          )}
        >
          <p className="flex items-center gap-2 font-medium">
            {outcome.correct ? (
              <Check className="size-4 text-emerald-600" aria-hidden />
            ) : (
              <X className="size-4 text-destructive" aria-hidden />
            )}
            {outcome.correct ? 'Correct' : 'Not quite'}
          </p>
          {outcome.feedback ? <p className="text-muted-foreground">{outcome.feedback}</p> : null}
          {explanation ? (
            <ContentBlocks nodes={explanation} className="text-muted-foreground" />
          ) : item.explanation ? (
            <p className="text-muted-foreground">{item.explanation}</p>
          ) : null}
        </div>
      ) : (
        <div>
          <Button type="button" onClick={onCheck} disabled={!answered}>
            Check answer
          </Button>
        </div>
      )}
    </article>
  );
}
