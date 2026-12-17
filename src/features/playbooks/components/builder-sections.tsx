'use client';

/**
 * The builder's settings sections (Blueprint §18.1): meta, the entry model, risk, targets and management. The rule
 * sections use the rule tree editor; these are plain fields over the same definition.
 */

import { useId, useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TIMEFRAME_IDS, type TimeframeId } from '@/engines/core';
import { ORDER_TYPES, type OrderType } from '@/engines/execution/types';
import {
  describeManagement,
  ENTRY_MODEL_LABELS,
  STOP_ANCHOR_LABELS,
  TARGET_KIND_LABELS,
} from '@/engines/playbook/describe';
import {
  ENTRY_MODELS,
  MANAGEMENT_KINDS,
  STOP_ANCHORS,
  TARGET_KINDS,
  type EntryModel,
  type ManagementKind,
  type ManagementRule,
  type PlaybookDefinition,
  type StopAnchor,
  type TargetKind,
  type TargetRule,
  type ValidationIssue,
} from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import { carryKeys, stableKey } from '@/lib/stable-keys';

/** The instruments the academy's markets and imports name. */
export const PLAYBOOK_INSTRUMENTS = ['EURUSD', 'GBPUSD', 'NAS100', 'SPX500', 'XAUUSD', 'XAGUSD'] as const;

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  market: 'Market',
  limit: 'Limit',
  stop: 'Stop',
  'stop-limit': 'Stop-limit',
};

const MANAGEMENT_LABELS: Record<ManagementKind, string> = {
  'break-even': 'Stop to break-even',
  partial: 'Partial exit',
  trail: 'Trailing stop',
  'time-stop': 'Time stop',
};

export function BuilderSection({
  id,
  title,
  description,
  issues,
  children,
  aside,
}: {
  id: string;
  title: string;
  description: ReactNode;
  issues?: readonly ValidationIssue[];
  children: ReactNode;
  aside?: ReactNode;
}) {
  const errors = issues?.filter((issue) => issue.severity === 'error').length ?? 0;
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`section-${id}-title`}
      className={cn('scroll-mt-24 rounded-xl border bg-card p-4 sm:p-5', errors > 0 && 'border-destructive/50')}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 id={`section-${id}-title`} className="text-base font-semibold">
            {title}
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function SectionIssues({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-col gap-1">
      {issues.map((issue) => (
        <li
          key={stableKey(issue)}
          className={cn('text-xs', issue.severity === 'error' ? 'text-destructive' : 'text-warning')}
          role={issue.severity === 'error' ? 'alert' : undefined}
        >
          {issue.message}
        </li>
      ))}
    </ul>
  );
}

/** A number field that may be left empty (null). */
function NumberField({
  id,
  label,
  value,
  onChange,
  unit,
  step = 'any',
  placeholder,
  nullable = false,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  step?: number | 'any';
  placeholder?: string;
  nullable?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <span className="flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(event) => {
            const raw = event.target.value.trim();
            onChange(raw === '' ? (nullable ? null : 0) : Number(raw));
          }}
          className="w-28"
        />
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </span>
    </div>
  );
}

export function MetaFields({
  definition,
  onChange,
  concepts,
}: {
  definition: PlaybookDefinition;
  onChange: (meta: PlaybookDefinition['meta']) => void;
  concepts: readonly { id: string; title: string; tradable: boolean }[];
}) {
  const id = useId();
  const { meta } = definition;
  const set = (patch: Partial<PlaybookDefinition['meta']>) => onChange({ ...meta, ...patch });
  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input
          id={`${id}-name`}
          value={meta.name}
          maxLength={80}
          onChange={(event) => set({ name: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          value={meta.description}
          rows={3}
          maxLength={2000}
          onChange={(event) => set({ description: event.target.value })}
          placeholder="What the setup is and why it works, in a few lines (Markdown)."
        />
      </div>
      <ConceptChooser
        id={`${id}-concepts`}
        chosen={meta.conceptIds}
        concepts={concepts}
        onChange={(conceptIds) => set({ conceptIds })}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium" id={`${id}-instruments`}>
          Instruments
        </span>
        <ToggleGroup
          type="multiple"
          value={meta.instruments}
          onValueChange={(instruments: string[]) => set({ instruments })}
          aria-labelledby={`${id}-instruments`}
          className="flex-wrap"
        >
          {PLAYBOOK_INSTRUMENTS.map((symbol) => (
            <ToggleGroupItem key={symbol} value={symbol} variant="outline" size="sm" className="px-2.5 text-xs">
              {symbol}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium" id={`${id}-timeframes`}>
          Timeframes
        </span>
        <ToggleGroup
          type="multiple"
          value={meta.timeframes}
          onValueChange={(timeframes: string[]) =>
            set({ timeframes: TIMEFRAME_IDS.filter((item): item is TimeframeId => timeframes.includes(item)) })
          }
          aria-labelledby={`${id}-timeframes`}
          className="flex-wrap"
        >
          {TIMEFRAME_IDS.map((timeframe) => (
            <ToggleGroupItem key={timeframe} value={timeframe} variant="outline" size="sm" className="px-2.5 text-xs">
              {timeframe}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <TagsInput id={`${id}-tags`} tags={meta.tags} onChange={(tags) => set({ tags })} />
    </div>
  );
}

/** Tags typed with commas, kept as typed while editing and split when the field is left. */
function TagsInput({
  id,
  tags,
  onChange,
}: {
  id: string;
  tags: readonly string[];
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState(tags.join(', '));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : tags.join(', ');
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Tags</Label>
      <Input
        id={id}
        value={shown}
        onFocus={() => {
          setText(tags.join(', '));
          setFocused(true);
        }}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          setFocused(false);
          onChange(
            [
              ...new Set(
                text
                  .split(',')
                  .map((tag) => tag.trim())
                  .filter((tag) => tag.length > 0),
              ),
            ]
              .map((tag) => tag.slice(0, 40))
              .slice(0, 20),
          );
        }}
        placeholder="reversal, new york"
      />
    </div>
  );
}

function ConceptChooser({
  id,
  chosen,
  concepts,
  onChange,
}: {
  id: string;
  chosen: readonly string[];
  concepts: readonly { id: string; title: string; tradable: boolean }[];
  onChange: (ids: string[]) => void;
}) {
  const tradable = concepts.filter((concept) => concept.tradable);
  const add = (conceptId: string) => {
    if (!chosen.includes(conceptId)) onChange([...chosen, conceptId]);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Library setups</Label>
      <p className="text-xs text-muted-foreground">
        The setups the playbook trades. A scan plays their generated markets.
      </p>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Chosen library setups">
          {chosen.map((conceptId) => (
            <li
              key={conceptId}
              className="flex items-center gap-1 rounded-md border bg-muted/40 py-0.5 pr-0.5 pl-2 text-xs"
            >
              {concepts.find((concept) => concept.id === conceptId)?.title ?? conceptId}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6"
                aria-label={`Remove ${concepts.find((concept) => concept.id === conceptId)?.title ?? conceptId}`}
                onClick={() => onChange(chosen.filter((item) => item !== conceptId))}
              >
                <Trash2 aria-hidden className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Select value="" onValueChange={add}>
        <SelectTrigger id={id} className="w-full max-w-md">
          <SelectValue placeholder="Add a setup from the library…" />
        </SelectTrigger>
        <SelectContent>
          {tradable
            .filter((concept) => !chosen.includes(concept.id))
            .map((concept) => (
              <SelectItem key={concept.id} value={concept.id}>
                {concept.title}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function EntryFields({
  definition,
  onChange,
}: {
  definition: PlaybookDefinition;
  onChange: (entry: Omit<PlaybookDefinition['entry'], 'rule'>) => void;
}) {
  const id = useId();
  const { model, orderType } = definition.entry;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-model`}>Entry model</Label>
        <Select value={model} onValueChange={(value) => onChange({ model: value as EntryModel, orderType })}>
          <SelectTrigger id={`${id}-model`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ENTRY_MODELS.map((item) => (
              <SelectItem key={item} value={item}>
                {ENTRY_MODEL_LABELS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-order`}>Order type</Label>
        <Select value={orderType} onValueChange={(value) => onChange({ model, orderType: value as OrderType })}>
          <SelectTrigger id={`${id}-order`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORDER_TYPES.map((item) => (
              <SelectItem key={item} value={item}>
                {ORDER_TYPE_LABELS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function RiskFields({
  risk,
  onChange,
}: {
  risk: PlaybookDefinition['risk'];
  onChange: (risk: PlaybookDefinition['risk']) => void;
}) {
  const id = useId();
  const set = (patch: Partial<PlaybookDefinition['risk']>) => onChange({ ...risk, ...patch });
  const stop = risk.stop;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5 sm:col-span-3">
          <Label htmlFor={`${id}-anchor`}>Stop</Label>
          <Select
            value={stop?.anchor ?? 'none'}
            onValueChange={(value) =>
              set({
                stop:
                  value === 'none'
                    ? null
                    : {
                        anchor: value as StopAnchor,
                        bufferTicks: value === 'fixed-atr' ? null : (stop?.bufferTicks ?? 2),
                        bufferAtr: value === 'fixed-atr' ? (stop?.bufferAtr ?? 1.5) : (stop?.bufferAtr ?? null),
                      },
              })
            }
          >
            <SelectTrigger id={`${id}-anchor`} className="w-full max-w-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STOP_ANCHORS.map((anchor) => (
                <SelectItem key={anchor} value={anchor}>
                  {STOP_ANCHOR_LABELS[anchor]}
                </SelectItem>
              ))}
              <SelectItem value="none">No stop rule</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {stop && stop.anchor !== 'fixed-atr' && (
          <NumberField
            id={`${id}-ticks`}
            label="Buffer in ticks"
            value={stop.bufferTicks}
            nullable
            step={1}
            onChange={(bufferTicks) => set({ stop: { ...stop, bufferTicks } })}
          />
        )}
        {stop && (
          <NumberField
            id={`${id}-atr`}
            label={stop.anchor === 'fixed-atr' ? 'Distance from the entry' : 'Buffer in ATR'}
            value={stop.bufferAtr}
            nullable
            step={0.1}
            unit="ATR"
            onChange={(bufferAtr) => set({ stop: { ...stop, bufferAtr } })}
          />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField
          id={`${id}-risk`}
          label="Risk a trade"
          value={risk.riskPercent}
          step={0.25}
          unit="% of the account"
          onChange={(riskPercent) => set({ riskPercent: riskPercent ?? 0 })}
        />
        <NumberField
          id={`${id}-min-r`}
          label="Minimum reward"
          value={risk.minPlannedR}
          nullable
          step={0.5}
          unit="R"
          placeholder="none"
          onChange={(minPlannedR) => set({ minPlannedR })}
        />
        <NumberField
          id={`${id}-max`}
          label="Most trades a day"
          value={risk.maxTradesPerSession}
          nullable
          step={1}
          placeholder="no limit"
          onChange={(maxTradesPerSession) => set({ maxTradesPerSession })}
        />
      </div>
    </div>
  );
}

function defaultTarget(kind: TargetKind, fraction: number): TargetRule {
  return kind === 'fixed-r' ? { kind, r: 2, fraction } : { kind, fraction };
}

export function TargetsFields({
  targets,
  onChange: change,
}: {
  targets: readonly TargetRule[];
  onChange: (targets: TargetRule[]) => void;
}) {
  const id = useId();
  const onChange = (next: TargetRule[]) => {
    carryKeys(targets, next);
    change(next);
  };
  const replace = (index: number, target: TargetRule) =>
    onChange(targets.map((item, position) => (position === index ? target : item)));
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2" aria-label="Targets">
        {targets.map((target, index) => {
          const last = index === targets.length - 1;
          return (
            <li
              key={stableKey(target)}
              role="group"
              aria-label={`Target ${index + 1}`}
              className="flex flex-wrap items-end gap-3 rounded-lg border p-2.5"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-${index}-kind`}>Target {index + 1}</Label>
                <Select
                  value={target.kind}
                  onValueChange={(value) => replace(index, defaultTarget(value as TargetKind, target.fraction))}
                >
                  <SelectTrigger id={`${id}-${index}-kind`} className="w-72">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TARGET_KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {TARGET_KIND_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {target.kind === 'fixed-r' && (
                <NumberField
                  id={`${id}-${index}-r`}
                  label="Reward"
                  value={target.r}
                  step={0.5}
                  unit="R"
                  onChange={(r) => replace(index, { ...target, r: r ?? 0 })}
                />
              )}
              {last ? (
                <p className="pb-2 text-sm text-muted-foreground">
                  {targets.length > 1 ? 'Closes the rest' : 'Closes the whole position'}
                </p>
              ) : (
                <NumberField
                  id={`${id}-${index}-share`}
                  label="Share closed"
                  value={Math.round(target.fraction * 100)}
                  step={5}
                  unit="%"
                  onChange={(share) => replace(index, { ...target, fraction: (share ?? 0) / 100 })}
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove target ${index + 1}`}
                disabled={targets.length === 1}
                onClick={() => onChange(targets.filter((_, position) => position !== index))}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
      {targets.length < 3 && (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([
                ...targets.map((target, index) =>
                  index === targets.length - 1 ? { ...target, fraction: targets.length === 1 ? 0.5 : 0.25 } : target,
                ),
                defaultTarget('fixed-r', 1),
              ])
            }
          >
            <Plus aria-hidden />
            Add a target
          </Button>
        </div>
      )}
    </div>
  );
}

function defaultManagement(kind: ManagementKind): ManagementRule {
  switch (kind) {
    case 'break-even':
      return { kind, atR: 1 };
    case 'partial':
      return { kind, atR: 1, fraction: 0.5 };
    case 'trail':
      return { kind, method: 'atr', atrMultiple: 2 };
    case 'time-stop':
      return { kind, bars: 12, timeframe: 'M15' };
  }
}

export function ManagementFields({
  rules,
  onChange: change,
}: {
  rules: readonly ManagementRule[];
  onChange: (rules: ManagementRule[]) => void;
}) {
  const id = useId();
  const onChange = (next: ManagementRule[]) => {
    carryKeys(rules, next);
    change(next);
  };
  const replace = (index: number, rule: ManagementRule) =>
    onChange(rules.map((item, position) => (position === index ? rule : item)));
  return (
    <div className="flex flex-col gap-3">
      {rules.length === 0 && (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          No management: the trade runs to its stop or its targets.
        </p>
      )}
      <ol className="flex flex-col gap-2" aria-label="Management rules">
        {rules.map((rule, index) => (
          <li
            key={stableKey(rule)}
            role="group"
            aria-label={`Management rule ${index + 1}`}
            className="flex flex-col gap-2 rounded-lg border p-2.5"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-${index}-kind`}>Rule</Label>
                <Select
                  value={rule.kind}
                  onValueChange={(value) => replace(index, defaultManagement(value as ManagementKind))}
                >
                  <SelectTrigger id={`${id}-${index}-kind`} className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MANAGEMENT_KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {MANAGEMENT_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(rule.kind === 'break-even' || rule.kind === 'partial') && (
                <NumberField
                  id={`${id}-${index}-at`}
                  label="At"
                  value={rule.atR}
                  step={0.5}
                  unit="R"
                  onChange={(atR) => replace(index, { ...rule, atR: atR ?? 0 })}
                />
              )}
              {rule.kind === 'partial' && (
                <NumberField
                  id={`${id}-${index}-share`}
                  label="Share closed"
                  value={Math.round(rule.fraction * 100)}
                  step={5}
                  unit="%"
                  onChange={(share) => replace(index, { ...rule, fraction: (share ?? 0) / 100 })}
                />
              )}
              {rule.kind === 'trail' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-${index}-method`}>Trail</Label>
                    <Select
                      value={rule.method}
                      onValueChange={(value) =>
                        replace(index, {
                          ...rule,
                          method: value as 'atr' | 'structure',
                          atrMultiple: value === 'atr' ? (rule.atrMultiple ?? 2) : null,
                        })
                      }
                    >
                      <SelectTrigger id={`${id}-${index}-method`} className="w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="atr">A distance in ATR</SelectItem>
                        <SelectItem value="structure">Behind each new swing</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {rule.method === 'atr' && (
                    <NumberField
                      id={`${id}-${index}-atr`}
                      label="Distance"
                      value={rule.atrMultiple}
                      step={0.5}
                      unit="ATR"
                      nullable
                      onChange={(atrMultiple) => replace(index, { ...rule, atrMultiple })}
                    />
                  )}
                </>
              )}
              {rule.kind === 'time-stop' && (
                <>
                  <NumberField
                    id={`${id}-${index}-bars`}
                    label="After"
                    value={rule.bars}
                    step={1}
                    unit="bars"
                    onChange={(bars) => replace(index, { ...rule, bars: Math.round(bars ?? 0) })}
                  />
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-${index}-timeframe`}>Of</Label>
                    <Select
                      value={rule.timeframe}
                      onValueChange={(value) => replace(index, { ...rule, timeframe: value as TimeframeId })}
                    >
                      <SelectTrigger id={`${id}-${index}-timeframe`} className="w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(['M1', 'M5', 'M15', 'H1', 'H4'] as const).map((timeframe) => (
                          <SelectItem key={timeframe} value={timeframe}>
                            {timeframe}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove management rule ${index + 1}`}
                onClick={() => onChange(rules.filter((_, position) => position !== index))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{describeManagement(rule)}</p>
          </li>
        ))}
      </ol>
      {rules.length < 6 && (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...rules, defaultManagement('break-even')])}
          >
            <Plus aria-hidden />
            Add a management rule
          </Button>
        </div>
      )}
    </div>
  );
}
