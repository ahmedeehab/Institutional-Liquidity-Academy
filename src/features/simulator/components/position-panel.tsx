'use client';

/**
 * The open position and the working order: the position's open result in money and R, its stop (moved by typing,
 * by picking on the chart, or to break-even) and its targets (moved or cancelled), closing at the market; the working
 * entry with its bracket, to edit in the ticket or cancel. Below, the session's closed trades.
 */

import { useId, useState, type ReactNode } from 'react';
import { Crosshair, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { currentQuote } from '@/engines/execution/session';
import { positionOrders, positionPnl, workingEntry } from '@/engines/execution/state';
import type { Order } from '@/engines/execution/types';
import { cn } from '@/lib/cn';
import { orderName } from '../lib/chart';
import { formatMoney, formatQuantity, formatR } from '../lib/format';
import type { PickTarget } from './sim-chart';

function LevelEditor({
  label,
  value,
  precision,
  picking,
  onPick,
  onMove,
  extra,
}: {
  label: string;
  value: number;
  precision: number;
  picking: string | null;
  onPick: (target: PickTarget | null) => void;
  onMove: (price: number) => string | null;
  extra?: ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState(value.toFixed(precision));
  const [shown, setShown] = useState(value);
  const [error, setError] = useState<string | null>(null);
  // Follow the level when it moves (a fill, a break-even), unless the learner is editing.
  if (shown !== value) {
    setShown(value);
    setText(value.toFixed(precision));
  }
  const move = (price: number) => {
    const refusal = onMove(price);
    setError(refusal);
    if (refusal) setText(value.toFixed(precision));
  };
  const pickLabel = label.toLowerCase();
  const active = picking === pickLabel;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="flex items-center gap-1">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-9 font-mono tabular-nums"
        />
        <Button
          type="button"
          variant={active ? 'secondary' : 'ghost'}
          size="icon"
          aria-pressed={active}
          aria-label={active ? `Stop picking ${pickLabel}` : `Pick ${pickLabel} on the chart`}
          onClick={() => onPick(active ? null : { label: pickLabel, apply: (price) => move(price) })}
        >
          <Crosshair aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const price = Number(text.replace(',', '.'));
            if (!Number.isFinite(price) || price <= 0) setError('Type a price.');
            else move(price);
          }}
        >
          Move
        </Button>
        {extra}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function PositionPanel({
  state,
  market,
  picking,
  onPick,
  onMoveStop,
  onMoveTarget,
  onBreakEven,
  onClose,
  onCancel,
  onEdit,
  scores,
}: {
  state: SimState;
  market: Market;
  picking: string | null;
  onPick: (target: PickTarget | null) => void;
  onMoveStop: (price: number) => string | null;
  onMoveTarget: (orderId: string, price: number) => string | null;
  onBreakEven: () => string | null;
  onClose: () => string | null;
  onCancel: (orderId: string) => string | null;
  onEdit: (order: Order) => void;
  scores: Readonly<Record<string, number | null>>;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const precision = market.instrument.pricePrecision;
  const price = (value: number) => value.toFixed(precision);
  const position = state.position;
  const entry = workingEntry(state);
  const { stop, targets } = positionOrders(state);
  const quote = currentQuote(state, market);
  const open = position ? positionPnl(position, quote.bid, quote.costs.spread, market.instrument) : 0;
  const unit = market.instrument.assetClass === 'index-future' ? 'contracts' : 'lots';
  const children = entry
    ? state.orders.filter((order) => order.parentId === entry.id && order.status === 'pending')
    : [];
  const trades = [...state.trades].reverse();

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="sim-position" className="flex flex-col gap-3">
        <h3 id="sim-position" className="text-sm font-semibold">
          Position
        </h3>
        {position ? (
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                <Badge variant={position.direction === 'long' ? 'default' : 'destructive'}>
                  {position.direction === 'long' ? 'Long' : 'Short'}
                </Badge>{' '}
                {formatQuantity(position.quantity)} {unit} at{' '}
                <span className="font-mono tabular-nums">{price(position.averageEntry)}</span>
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMessage(onClose())}
                aria-label="Close the position at the market"
              >
                Close
              </Button>
            </div>
            <p className={cn('text-sm tabular-nums', open >= 0 ? 'text-bull' : 'text-bear')}>
              {formatMoney(open, 'USD', true)}
              {position.initialRiskAmount > 0 &&
                ` · ${formatR((open + position.realizedPnl - position.fees) / position.initialRiskAmount)}`}
              <span className="text-muted-foreground"> open</span>
            </p>
            {stop && stop.price !== null && (
              <LevelEditor
                label="Stop"
                value={stop.price}
                precision={precision}
                picking={picking}
                onPick={onPick}
                onMove={onMoveStop}
                extra={
                  <Button type="button" variant="ghost" size="sm" onClick={() => setMessage(onBreakEven())}>
                    BE
                  </Button>
                }
              />
            )}
            {targets.map((target) =>
              target.price === null ? null : (
                <LevelEditor
                  key={target.id}
                  label={`Target ${target.target ?? ''}`.trim()}
                  value={target.price}
                  precision={precision}
                  picking={picking}
                  onPick={onPick}
                  onMove={(value) => onMoveTarget(target.id, value)}
                  extra={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Cancel target ${target.target ?? ''}`}
                      onClick={() => setMessage(onCancel(target.id))}
                    >
                      <X aria-hidden />
                    </Button>
                  }
                />
              ),
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No open position.</p>
        )}
        {message && (
          <p role="alert" className="text-xs text-destructive">
            {message}
          </p>
        )}
      </section>

      {entry && (
        <section aria-labelledby="sim-working" className="flex flex-col gap-2">
          <h3 id="sim-working" className="text-sm font-semibold">
            Working order
          </h3>
          <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <p>
              {orderName(entry)} {formatQuantity(entry.quantity)} {unit} at{' '}
              <span className="font-mono tabular-nums">{entry.price !== null ? price(entry.price) : 'market'}</span>
              {entry.type === 'stop-limit' && entry.limitPrice !== null && (
                <>
                  , limit <span className="font-mono tabular-nums">{price(entry.limitPrice)}</span>
                  {entry.triggered && ' (triggered)'}
                </>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {children
                .map((child) =>
                  child.price === null
                    ? ''
                    : `${child.role === 'stop-loss' ? 'Stop' : `TP${child.target ?? ''}`} ${price(child.price)}`,
                )
                .filter(Boolean)
                .join(' · ')}
              {entry.tif === 'day' && ' · expires at the day’s end'}
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => onEdit(entry)}>
                Edit in ticket
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setMessage(onCancel(entry.id))}>
                Cancel
              </Button>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="sim-trades" className="flex flex-col gap-2">
        <h3 id="sim-trades" className="text-sm font-semibold">
          Closed trades
        </h3>
        {trades.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {trades.map((trade) => {
              const score = scores[trade.id];
              return (
                <li
                  key={trade.id}
                  className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-sm"
                >
                  <span>
                    {trade.direction === 'long' ? 'Long' : 'Short'} · market {trade.market + 1}
                    <span className="ml-1 text-xs text-muted-foreground">{trade.exitReason.replace('-', ' ')}</span>
                  </span>
                  <span className="flex items-center gap-2 tabular-nums">
                    <span className={trade.rMultiple >= 0 ? 'text-bull' : 'text-bear'}>{formatR(trade.rMultiple)}</span>
                    {typeof score === 'number' && (
                      <Badge variant="outline" title="Process score">
                        {score}
                      </Badge>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
