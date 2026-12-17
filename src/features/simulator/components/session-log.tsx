'use client';

/**
 * The session's notes and what has happened: trades, rule events and notes in time order, newest first. A note is
 * stamped with the market time and goes into the journal draft.
 */

import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { clockTime, formatR } from '../lib/format';

interface LogLine {
  key: string;
  at: number;
  text: string;
  kind: 'note' | 'trade' | 'rule';
}

export function SessionLog({
  state,
  market,
  onNote,
}: {
  state: SimState;
  market: Market | null;
  onNote: (text: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const precision = market?.instrument.pricePrecision ?? 5;
  const lines: LogLine[] = [
    ...state.notes.map((note, index) => ({
      key: `note-${index}`,
      at: note.at,
      text: note.text,
      kind: 'note' as const,
    })),
    ...state.trades.map((trade) => ({
      key: trade.id,
      at: trade.closedAt,
      kind: 'trade' as const,
      text: `${trade.direction === 'long' ? 'Long' : 'Short'} ${trade.instrument} ${trade.averageEntry.toFixed(precision)} → ${trade.averageExit.toFixed(precision)}, ${trade.exitReason.replace('-', ' ')}: ${formatR(trade.rMultiple)}`,
    })),
    ...state.breaches.map((breach) => ({
      key: `${breach.ruleId}-${breach.at}`,
      at: breach.at,
      kind: 'rule' as const,
      text: breach.message,
    })),
  ].sort((a, b) => b.at - a.at);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    onNote(text);
    setText('');
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-col gap-2">
        <Label htmlFor={`${id}-note`} className="text-sm font-semibold">
          Note
        </Label>
        <Textarea
          id={`${id}-note`}
          value={text}
          maxLength={2000}
          rows={3}
          placeholder="What you see, what you expect, how you feel"
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="sm" variant="outline" className="self-end" disabled={!text.trim()}>
          Add note
        </Button>
      </form>
      <section aria-labelledby={`${id}-log`} className="flex flex-col gap-2">
        <h3 id={`${id}-log`} className="text-sm font-semibold">
          Log
        </h3>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">Trades, rule events and notes appear here.</p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {lines.map((line) => (
              <li key={line.key} className="flex gap-2 text-sm">
                <span className="w-11 shrink-0 font-mono text-xs leading-5 text-muted-foreground tabular-nums">
                  {market ? clockTime(market, line.at) : ''}
                </span>
                <span className={line.kind === 'rule' ? 'text-amber-700 dark:text-amber-400' : undefined}>
                  {line.text}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
