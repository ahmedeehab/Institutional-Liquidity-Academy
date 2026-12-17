'use client';

/**
 * The ticket's playbook gate (Blueprint §5 OrderTicket → ChecklistGate): the version's checklist to tick before an
 * entry, and, where the mode allows it, its rules read on the market at the clock. An entry with the checklist not
 * complete goes in only when placed against the plan on purpose, and is recorded so.
 */

import { useId } from 'react';
import { RuleCheck } from '@/components/domain/rule-check';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import type { SimPlaybookRef } from '@/engines/execution/events';
import type { ConceptTitle } from '@/engines/playbook/describe';
import type { PlaybookDefinition, PlaybookEvaluation } from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import type { GateState } from '../lib/gate';

export function PlaybookGate({
  playbook,
  definition,
  gate,
  onGate,
  evaluation,
  live,
  conceptTitle,
}: {
  playbook: SimPlaybookRef;
  definition: PlaybookDefinition;
  gate: GateState;
  onGate: (gate: GateState) => void;
  /** The rules on the market now (null when the mode keeps them for the debrief). */
  evaluation: PlaybookEvaluation | null;
  live: boolean;
  conceptTitle: ConceptTitle;
}) {
  const id = useId();
  const items = definition.checklist;
  const ticked = items.filter((item) => gate.ticks[item.id] === true).length;
  const complete = ticked === items.length;
  return (
    <details open className="mb-3 rounded-lg border">
      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
        <span className="truncate">
          {playbook.name} v{playbook.version}
        </span>
        <span className={cn('numeric shrink-0 text-xs', complete ? 'text-bull' : 'text-muted-foreground')}>
          {ticked}/{items.length} ticked
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t px-3 py-2">
        <fieldset className="flex flex-col gap-1.5">
          <legend className="sr-only">The playbook’s checklist</legend>
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <Checkbox
                id={`${id}-${item.id}`}
                checked={gate.ticks[item.id] === true}
                onCheckedChange={(checked) =>
                  onGate({ ...gate, ticks: { ...gate.ticks, [item.id]: checked === true } })
                }
                className="mt-0.5"
              />
              <Label htmlFor={`${id}-${item.id}`} className="text-xs leading-snug font-normal">
                {item.text}
              </Label>
            </div>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-override`}
              checked={gate.override}
              disabled={complete}
              onCheckedChange={(checked) => onGate({ ...gate, override: checked === true })}
            />
            <Label htmlFor={`${id}-override`} className="text-xs font-normal">
              Place it against the plan
            </Label>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={ticked === 0 && !gate.override}
            onClick={() => onGate({ ticks: {}, override: false })}
          >
            Clear
          </Button>
        </div>
        {live && evaluation ? (
          <RuleCheck
            evaluation={evaluation}
            conceptTitle={conceptTitle}
            compact
            unknownNote="Unknown: what has not happened by the clock, or what the ticket does not say yet (a stop, a target)."
          />
        ) : (
          <p className="text-xs text-muted-foreground">
            {live
              ? 'The rules cannot be read on this market.'
              : 'The rules are checked on the market when the order goes in; the debrief shows the result.'}
          </p>
        )}
      </div>
    </details>
  );
}
