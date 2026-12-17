'use client';

/**
 * The order ticket: side, order type, prices (typed, or picked on the chart), a stop and one to three targets with
 * their shares, and the size by risk or by quantity. The preview is the engine's own bracket for the current quote,
 * so what it shows is what will be placed; a working entry is replaced rather than doubled.
 */

import { useId, useState, type FormEvent } from 'react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { RISK_PERCENTS } from '@/engines/execution/presets';
import { currentQuote } from '@/engines/execution/session';
import { workingEntry } from '@/engines/execution/state';
import { ORDER_TYPES, type OrderIntent, type OrderType } from '@/engines/execution/types';
import { cn } from '@/lib/cn';
import { ORDER_TYPE_LABELS } from '../lib/chart';
import { formatMoney, formatQuantity } from '../lib/format';
import { draftToIntent, previewDraft, TARGET_SHARES, type TicketDraft } from '../lib/ticket';
import type { PickTarget } from './sim-chart';

type PriceField = 'price' | 'limitPrice' | 'stopLoss';

export function OrderTicket({
  state,
  market,
  draft,
  onDraft,
  picking,
  onPick,
  onSubmit,
  disabled,
}: {
  state: SimState;
  market: Market;
  draft: TicketDraft;
  onDraft: (draft: TicketDraft) => void;
  /** The label of the price being picked on the chart. */
  picking: string | null;
  onPick: (target: PickTarget | null) => void;
  onSubmit: (intent: OrderIntent) => string | null;
  disabled: boolean;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const instrument = market.instrument;
  const quote = currentQuote(state, market);
  const working = workingEntry(state);
  const preview = previewDraft(draft, state, market);
  const precision = instrument.pricePrecision;
  const update = (patch: Partial<TicketDraft>) => {
    setError(null);
    onDraft({ ...draft, ...patch });
  };

  const priceLabel: Record<OrderType, string> = {
    market: 'Price',
    limit: 'Limit price',
    stop: 'Stop price',
    'stop-limit': 'Trigger price',
  };
  const pickButton = (label: string, apply: (price: number) => void) => {
    const active = picking === label;
    return (
      <Button
        type="button"
        variant={active ? 'secondary' : 'ghost'}
        size="icon"
        aria-pressed={active}
        aria-label={active ? `Stop picking ${label}` : `Pick ${label} on the chart`}
        title={`Pick ${label} on the chart`}
        onClick={() => onPick(active ? null : { label, apply })}
      >
        <Crosshair aria-hidden />
      </Button>
    );
  };
  const priceInput = (field: PriceField, label: string, pickLabel: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-${field}`} className="text-xs">
        {label}
      </Label>
      <div className="flex items-center gap-1">
        <Input
          id={`${id}-${field}`}
          inputMode="decimal"
          autoComplete="off"
          value={draft[field]}
          placeholder={quote.bid.toFixed(precision)}
          onChange={(event) => update({ [field]: event.target.value })}
          className="h-9 font-mono tabular-nums"
        />
        {pickButton(pickLabel, (price) => update({ [field]: price.toFixed(precision) }))}
      </div>
    </div>
  );

  const setTargetCount = (count: number) => {
    const shares = TARGET_SHARES[count]!;
    const targets = shares.map((share, index) => ({ price: draft.targets[index]?.price ?? '', share }));
    update({ targets });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = draftToIntent(draft);
    if ('problem' in parsed) {
      setError(parsed.problem);
      return;
    }
    const refusal = onSubmit(parsed.intent);
    setError(refusal);
    if (!refusal) onPick(null);
  };

  const buy = draft.side === 'buy';
  const action = working
    ? 'Replace the working order'
    : `${buy ? 'Buy' : 'Sell'}${draft.type === 'market' ? ' at market' : ` ${ORDER_TYPE_LABELS[draft.type].toLowerCase()}`}`;

  return (
    <form onSubmit={submit} aria-label="Order ticket" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <p className="rounded-md bg-muted px-2 py-1.5">
          <span className="text-muted-foreground">Bid </span>
          <span className="font-mono tabular-nums">{quote.bid.toFixed(precision)}</span>
        </p>
        <p className="rounded-md bg-muted px-2 py-1.5">
          <span className="text-muted-foreground">Ask </span>
          <span className="font-mono tabular-nums">{quote.ask.toFixed(precision)}</span>
          {quote.costs.inNews && <span className="ml-1 text-amber-600 dark:text-amber-400">news</span>}
        </p>
      </div>

      <ToggleGroup
        type="single"
        variant="outline"
        value={draft.side}
        onValueChange={(value) => value && update({ side: value as TicketDraft['side'] })}
        aria-label="Side"
        className="w-full"
      >
        <ToggleGroupItem
          value="buy"
          variant="outline"
          className="flex-1 data-[state=on]:bg-bull data-[state=on]:text-white"
        >
          Buy
        </ToggleGroupItem>
        <ToggleGroupItem
          value="sell"
          variant="outline"
          className="flex-1 data-[state=on]:bg-bear data-[state=on]:text-white"
        >
          Sell
        </ToggleGroupItem>
      </ToggleGroup>

      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-type`} className="text-xs">
          Order type
        </Label>
        <Select value={draft.type} onValueChange={(value) => update({ type: value as OrderType })}>
          <SelectTrigger id={`${id}-type`} className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORDER_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {ORDER_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {draft.type !== 'market' && priceInput('price', priceLabel[draft.type], 'the order price')}
      {draft.type === 'stop-limit' && priceInput('limitPrice', 'Limit price', 'the limit price')}
      {priceInput('stopLoss', 'Stop loss', 'the stop')}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 flex w-full items-center justify-between text-xs font-medium">
          <span>Targets</span>
          <span className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="One target fewer"
              disabled={draft.targets.length <= 1}
              onClick={() => setTargetCount(draft.targets.length - 1)}
            >
              <Minus aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="One target more"
              disabled={draft.targets.length >= 3}
              onClick={() => setTargetCount(draft.targets.length + 1)}
            >
              <Plus aria-hidden />
            </Button>
          </span>
        </legend>
        {draft.targets.map((target, index) => (
          <div key={`target-${index + 1}`} className="grid grid-cols-[1fr_4.5rem] items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-target-${index}`} className="text-xs text-muted-foreground">
                Target {index + 1}
              </Label>
              <div className="flex items-center gap-1">
                <Input
                  id={`${id}-target-${index}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={target.price}
                  onChange={(event) =>
                    update({
                      targets: draft.targets.map((item, i) =>
                        i === index ? { ...item, price: event.target.value } : item,
                      ),
                    })
                  }
                  className="h-9 font-mono tabular-nums"
                />
                {pickButton(`target ${index + 1}`, (price) =>
                  update({
                    targets: draft.targets.map((item, i) =>
                      i === index ? { ...item, price: price.toFixed(precision) } : item,
                    ),
                  }),
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-share-${index}`} className="text-xs text-muted-foreground">
                Share %
              </Label>
              <Input
                id={`${id}-share-${index}`}
                inputMode="decimal"
                value={target.share}
                onChange={(event) =>
                  update({
                    targets: draft.targets.map((item, i) =>
                      i === index ? { ...item, share: event.target.value } : item,
                    ),
                  })
                }
                className="h-9 tabular-nums"
              />
            </div>
          </div>
        ))}
      </fieldset>

      <div className="flex flex-col gap-1">
        <span id={`${id}-size`} className="text-xs font-medium">
          Size
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          value={draft.sizing}
          onValueChange={(value) => value && update({ sizing: value as TicketDraft['sizing'] })}
          aria-labelledby={`${id}-size`}
          className="w-full"
        >
          <ToggleGroupItem value="risk" variant="outline" className="flex-1">
            By risk
          </ToggleGroupItem>
          <ToggleGroupItem value="quantity" variant="outline" className="flex-1">
            By size
          </ToggleGroupItem>
        </ToggleGroup>
        {draft.sizing === 'risk' ? (
          <ToggleGroup
            type="single"
            variant="outline"
            value={draft.riskPercent}
            onValueChange={(value) => value && update({ riskPercent: value })}
            aria-label="Risk per trade"
            className="mt-1 w-full"
          >
            {RISK_PERCENTS.map((percent) => (
              <ToggleGroupItem key={percent} value={String(percent)} variant="outline" className="flex-1 text-xs">
                {percent}%
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <Input
            aria-label={`Size in ${instrument.assetClass === 'index-future' ? 'contracts' : 'lots'}`}
            inputMode="decimal"
            value={draft.quantity}
            placeholder={String(instrument.minQuantity)}
            onChange={(event) => update({ quantity: event.target.value })}
            className="mt-1 h-9 tabular-nums"
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-tif`} className="text-xs">
            Good for
          </Label>
          <Select value={draft.tif} onValueChange={(value) => update({ tif: value as TicketDraft['tif'] })}>
            <SelectTrigger id={`${id}-tif`} className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gtc">Until cancelled</SelectItem>
              <SelectItem value="day">The trading day</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-note`} className="text-xs">
            Plan in a line
          </Label>
          <Input
            id={`${id}-note`}
            value={draft.note}
            maxLength={200}
            placeholder="Why this trade"
            onChange={(event) => update({ note: event.target.value })}
            className="h-9"
          />
        </div>
      </div>

      <div aria-live="polite" className="min-h-10 rounded-md border bg-muted/40 px-2.5 py-2 text-xs">
        {'preview' in preview ? (
          <>
            <p>
              <span className="font-medium">
                {formatQuantity(preview.preview.quantity)}{' '}
                {instrument.assetClass === 'index-future' ? 'contracts' : 'lots'}
              </span>{' '}
              risking {formatMoney(preview.preview.riskAmount)} ({preview.preview.riskPercent.toFixed(2)}%)
            </p>
            <p className="text-muted-foreground">
              {preview.preview.rewards.map((reward, index) => `TP${index + 1} ${reward.toFixed(1)} R`).join(' · ')}
            </p>
            {preview.preview.warnings.map((warning) => (
              <p key={warning} className="text-amber-700 dark:text-amber-400">
                {warning}
              </p>
            ))}
          </>
        ) : (
          <p className="text-muted-foreground">{preview.problem}</p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        type="submit"
        disabled={disabled}
        className={cn(
          !working && buy && 'bg-bull text-white hover:bg-bull/90',
          !working && !buy && 'bg-bear text-white hover:bg-bear/90',
        )}
      >
        {action}
      </Button>
      <p className="text-xs text-muted-foreground">
        Chart prices are bids. A buy fills at the ask (the bid plus the spread), so a buy limit fills once the ask
        reaches it.
      </p>
    </form>
  );
}
