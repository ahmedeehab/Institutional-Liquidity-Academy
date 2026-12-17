'use client';

/**
 * The trade itself (Blueprint §15.2 trade): kind, instrument, direction, fills, stop, targets, fees and risk, with the
 * figures they imply worked out as you type (Blueprint §15.1 derivations), then the outcome the trader adds: MAE, MFE
 * and why the trade closed.
 */

import { useEffect } from 'react';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { StatTile } from '@/components/common/stat-tile';
import { Button } from '@/components/ui/button';
import { Checkbox, ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EXIT_REASON_LABELS, TRADE_KIND_LABELS } from '@/config/labels';
import { EXIT_REASONS } from '@/engines/execution/types';
import { deriveFigures, formatHolding, normaliseSymbol, specPointValue } from '@/engines/journal/derive';
import type { JournalEntryData } from '@/engines/journal/types';
import { INSTRUMENTS } from '@/engines/scenario/instruments';
import { TRADE_KINDS } from '@/engines/statistics/types';
import { formatCurrency, formatR } from '@/lib/format';
import { formToEntry, MAX_FILLS, MAX_TARGETS, type EntryFormValues } from '../lib/form';
import { STATUS_LABELS } from '../lib/labels';
import { EditorSection, FieldError, FieldShell, SelectField, TextField } from './editor-fields';

const SYMBOLS = Object.keys(INSTRUMENTS);

function FillRows({ name, label, timeZone }: { name: 'entries' | 'exits'; label: string; timeZone: string }) {
  const { control, register, getValues } = useFormContext<EntryFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name });
  const lastTime = () => {
    const entries = getValues('entries');
    const exits = getValues('exits');
    const candidates =
      name === 'exits'
        ? [exits[exits.length - 1]?.time, entries[entries.length - 1]?.time]
        : [entries[entries.length - 1]?.time];
    return candidates.find((time): time is string => Boolean(time)) ?? getValues('at');
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {fields.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {name === 'entries' ? 'No fills yet: the entry is a plan.' : 'No exits yet: the trade is open.'}
        </p>
      )}
      {fields.map((field, index) => (
        <div key={field.id} className="grid grid-cols-[1fr_0.7fr_auto] gap-2 sm:grid-cols-[1fr_0.6fr_1.2fr_auto]">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${field.id}-price`} className="text-xs text-muted-foreground">
              Price
            </Label>
            <Input
              id={`${field.id}-price`}
              inputMode="decimal"
              autoComplete="off"
              {...register(`${name}.${index}.price`)}
            />
            <FieldError name={`${name}.${index}.price`} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${field.id}-quantity`} className="text-xs text-muted-foreground">
              Size
            </Label>
            <Input
              id={`${field.id}-quantity`}
              inputMode="decimal"
              autoComplete="off"
              {...register(`${name}.${index}.quantity`)}
            />
            <FieldError name={`${name}.${index}.quantity`} />
          </div>
          <div className="order-last col-span-2 flex flex-col gap-1 sm:order-none sm:col-span-1">
            <Label htmlFor={`${field.id}-time`} className="text-xs text-muted-foreground">
              Time ({timeZone})
            </Label>
            <Input id={`${field.id}-time`} type="datetime-local" {...register(`${name}.${index}.time`)} />
            <FieldError name={`${name}.${index}.time`} />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="mt-5"
            aria-label={`Remove ${name === 'entries' ? 'entry' : 'exit'} ${index + 1}`}
            onClick={() => remove(index)}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      <FieldError name={name} />
      {fields.length < MAX_FILLS && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => {
            const quantity =
              name === 'exits' ? (getValues('entries')[0]?.quantity ?? '') : (getValues('entries')[0]?.quantity ?? '1');
            append({ price: '', quantity, time: lastTime() });
          }}
        >
          <Plus aria-hidden />
          {name === 'entries' ? 'Add an entry fill' : 'Add an exit fill'}
        </Button>
      )}
    </fieldset>
  );
}

function Targets() {
  const { control, register } = useFormContext<EntryFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'targets' });
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Targets</legend>
      {fields.map((field, index) => (
        <div key={field.id} className="flex items-start gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor={`${field.id}-target`} className="sr-only">
              Target {index + 1}
            </Label>
            <Input
              id={`${field.id}-target`}
              inputMode="decimal"
              autoComplete="off"
              placeholder={`Target ${index + 1}`}
              {...register(`targets.${index}.price`)}
            />
            <FieldError name={`targets.${index}.price`} />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove target ${index + 1}`}
            onClick={() => remove(index)}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      {fields.length < MAX_TARGETS && (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => append({ price: '' })}>
          <Plus aria-hidden />
          Add a target
        </Button>
      )}
    </fieldset>
  );
}

export function TradeFields({ timeZone }: { timeZone: string }) {
  const { control, setValue, getValues } = useFormContext<EntryFormValues>();
  const instrument = useWatch({ control, name: 'instrument' });
  const entries = useWatch({ control, name: 'entries' });

  // A known instrument fills in its point value, unless one was typed.
  useEffect(() => {
    const symbol = normaliseSymbol(instrument ?? '');
    const point = specPointValue(symbol);
    if (point !== null && getValues('pointValue') === '') setValue('pointValue', String(point), { shouldDirty: true });
  }, [instrument, getValues, setValue]);

  return (
    <EditorSection
      id="trade"
      title="Trade"
      description="What you traded and how it filled. Leave the fills empty for a plan or an idea."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          name="kind"
          label="Kind"
          options={TRADE_KINDS.map((kind) => ({ value: kind, label: TRADE_KIND_LABELS[kind] }))}
        />
        <TextField name="instrument" label="Instrument" list="journal-symbols" placeholder="EURUSD" />
        <datalist id="journal-symbols">
          {SYMBOLS.map((symbol) => (
            <option key={symbol} value={symbol} />
          ))}
        </datalist>
        <FieldShell label="Direction" name="direction">
          <Controller
            control={control}
            name="direction"
            render={({ field }) => (
              <ToggleGroup
                type="single"
                value={field.value}
                onValueChange={(value) => value && field.onChange(value)}
                aria-label="Direction"
                className="gap-0"
              >
                <ToggleGroupItem value="long" className="h-9 px-4">
                  Long
                </ToggleGroupItem>
                <ToggleGroupItem value="short" className="h-9 px-4">
                  Short
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          />
        </FieldShell>
        {entries.length === 0 && <TextField name="at" type="datetime-local" label={`Time (${timeZone})`} />}
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <FillRows name="entries" label="Entries" timeZone={timeZone} />
        <FillRows name="exits" label="Exits" timeZone={timeZone} />
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          name="stopLoss"
          label="Stop loss"
          inputMode="decimal"
          description="The initial stop: R is measured from it."
        />
        <TextField
          name="fees"
          label="Fees"
          inputMode="decimal"
          description="Commission and swap paid (a credit is negative)."
        />
        <TextField
          name="riskAmount"
          label="Risk amount"
          inputMode="decimal"
          description="Only needed without a stop or a point value."
        />
        <TextField name="riskPercent" label="Risk %" inputMode="decimal" description="Of the account, as planned." />
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Targets />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="pointValue"
            label="Point value"
            inputMode="decimal"
            description="Money a 1.0 move makes per unit of size. Filled in for the academy’s instruments."
          />
          <TextField name="currency" label="Currency" maxLength={8} />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Controller
          control={control}
          name="cancelled"
          render={({ field }) => (
            <Checkbox
              id="entry-cancelled"
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
          )}
        />
        <Label htmlFor="entry-cancelled" className="text-sm font-normal">
          The trade was cancelled (it did not fill, or the idea was dropped)
        </Label>
      </div>
    </EditorSection>
  );
}

/** The figures the trade implies, as you type, then MAE, MFE and the exit reason. */
export function OutcomeSummary({ base, timeZone }: { base: JournalEntryData; timeZone: string }) {
  const { control } = useFormContext<EntryFormValues>();
  const values = useWatch({ control }) as EntryFormValues;
  const figures = deriveFigures(formToEntry(values, base, { timeZone, playbookId: null, grade: null }));
  const currency = values.currency || base.currency;
  const money = (value: number | null) => (value === null ? '—' : formatCurrency(value, currency, { showSign: true }));
  return (
    <EditorSection
      id="outcome"
      title="Outcome"
      description="Worked out from the fills, stop and point value. Add how far price went for and against you."
      aside={<span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">{STATUS_LABELS[figures.status]}</span>}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-live="polite">
        <StatTile
          label="Result"
          value={figures.rMultiple === null ? '—' : formatR(figures.rMultiple)}
          caption={figures.netPnl === null ? 'needs a closed trade and a stop' : `${money(figures.netPnl)} net`}
          tone={
            figures.rMultiple === null
              ? 'neutral'
              : figures.rMultiple > 0
                ? 'positive'
                : figures.rMultiple < 0
                  ? 'negative'
                  : 'neutral'
          }
        />
        <StatTile
          label="Risk"
          value={figures.riskAmount === null ? '—' : formatCurrency(figures.riskAmount, currency)}
          caption={figures.riskFromStop ? 'from the stop' : figures.riskAmount === null ? 'set a stop' : 'as entered'}
          tone="neutral"
        />
        <StatTile
          label="Planned reward"
          value={figures.plannedR === null ? '—' : `${figures.plannedR.toFixed(2)} R`}
          caption="final target over the risk"
          tone="neutral"
        />
        <StatTile
          label="Held for"
          value={formatHolding(figures.holdingMs)}
          caption={figures.grossPnl === null ? null : `${money(figures.grossPnl)} gross`}
          tone="neutral"
        />
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <TextField name="maeR" label="MAE (R)" inputMode="decimal" description="Furthest against you, in R." />
        <TextField name="mfeR" label="MFE (R)" inputMode="decimal" description="Furthest in your favour, in R." />
        <SelectField
          name="exitReason"
          label="Exit reason"
          noneLabel="Not given"
          options={EXIT_REASONS.map((reason) => ({ value: reason, label: EXIT_REASON_LABELS[reason] }))}
        />
      </div>
      {figures.plannedR === null && (
        <div className="mt-4 max-w-xs">
          <TextField
            name="plannedR"
            label="Planned reward (R)"
            inputMode="decimal"
            description="For plans without fills."
          />
        </div>
      )}
    </EditorSection>
  );
}
