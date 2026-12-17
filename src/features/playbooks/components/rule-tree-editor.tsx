'use client';

/**
 * A rule section's tree (Blueprint §5 RuleSection → RuleRow): conditions picked from the feature registry, grouped
 * with "all of" or "any of", negated, nested and reordered, so no one types code. Each row shows the validator's
 * issues for its path.
 */

import { useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Brackets, ChevronsUpDown, MoreHorizontal, Plus, Slash, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { describeCondition, describeRule, type ConceptTitle } from '@/engines/playbook/describe';
import {
  defaultCondition,
  featureDefinition,
  featuresByGroup,
  LIST_OPERATOR_LABELS,
  OPERATOR_LABELS,
  valueForOperator,
} from '@/engines/playbook/registry';
import {
  insertChild,
  leafNode,
  moveChild,
  removeAt,
  replaceAt,
  setGroupOp,
  toggleNot,
  wrapInGroup,
  type GroupOp,
} from '@/engines/playbook/tree';
import type {
  FeatureCondition,
  FeatureDefinition,
  FeatureGroup,
  FeatureKey,
  FeatureOperator,
  FeatureOption,
  PlaybookRule,
  ValidationIssue,
} from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import { carryTreeKeys, stableKey } from '@/lib/stable-keys';

export interface ConceptChoice {
  id: string;
  title: string;
}

interface EditorContext {
  label: string;
  section: string;
  groups: readonly FeatureGroup[];
  concepts: readonly ConceptChoice[];
  conceptTitle: ConceptTitle;
  issues: readonly ValidationIssue[];
  tree: PlaybookRule;
  onChange: (tree: PlaybookRule) => void;
}

/** Large option lists open in a searchable list; short ones show as chips. */
const CHIP_LIMIT = 7;

const childrenOf = (node: PlaybookRule): readonly PlaybookRule[] =>
  node.op === 'all' || node.op === 'any' ? node.children : node.op === 'not' ? [node.child] : [];

export function RuleTreeEditor({
  label,
  section,
  tree,
  onChange,
  groups,
  concepts,
  issues,
  emptyText,
  addLabel = 'Add a condition',
}: {
  label: string;
  section: string;
  tree: PlaybookRule;
  onChange: (tree: PlaybookRule) => void;
  /** The registry groups this section usually needs, listed first in the picker. */
  groups: readonly FeatureGroup[];
  concepts: readonly ConceptChoice[];
  issues: readonly ValidationIssue[];
  emptyText: string;
  addLabel?: string;
}) {
  const titles = useMemo(() => new Map(concepts.map((concept) => [concept.id, concept.title])), [concepts]);
  const root = tree.op === 'all' || tree.op === 'any' ? tree : { op: 'all' as const, children: [tree] };
  // Rows rebuilt by an edit keep their keys, so the field being typed in stays mounted.
  const commit = (next: PlaybookRule) => {
    carryTreeKeys<PlaybookRule>(root, next, childrenOf);
    onChange(next);
  };
  const context: EditorContext = {
    label,
    section,
    groups,
    concepts,
    conceptTitle: (id) => titles.get(id) ?? id,
    issues,
    tree: root,
    onChange: commit,
  };
  const firstFeature =
    featuresByGroup().find((group) => groups.includes(group.group))?.features[0]?.key ?? 'trade.direction';
  const add = (key: FeatureKey) => commit(insertChild(root, '', leafNode(defaultCondition(key, concepts[0]?.id))));

  return (
    <div className="flex flex-col gap-3">
      {root.children.length > 1 && (
        <GroupOpPicker
          label={`${label}: how the conditions combine`}
          op={root.op}
          onChange={(op) => commit(setGroupOp(root, '', op))}
          invalidation={section === 'invalidation'}
        />
      )}
      {root.children.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ol className="flex flex-col gap-2" aria-label={`${label} conditions`}>
          {root.children.map((child, index) => (
            <li key={stableKey(child)}>
              <Node node={child} path={String(index)} context={context} number={`${index + 1}`} />
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <FeatureAdder label={`${label}: ${addLabel.toLowerCase()}`} groups={groups} onPick={add} text={addLabel} />
        {root.children.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              commit(
                insertChild(root, '', {
                  op: root.op === 'all' ? 'any' : 'all',
                  children: [leafNode(defaultCondition(firstFeature, concepts[0]?.id))],
                }),
              )
            }
          >
            <Brackets aria-hidden />
            Add a group
          </Button>
        )}
      </div>
    </div>
  );
}

function GroupOpPicker({
  label,
  op,
  onChange,
  invalidation,
}: {
  label: string;
  op: GroupOp;
  onChange: (op: GroupOp) => void;
  invalidation: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">{invalidation ? 'Cancel when' : 'Require'}</span>
      <Select value={op} onValueChange={(value) => onChange(value as GroupOp)}>
        <SelectTrigger className="h-8 w-36" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">all of these</SelectItem>
          <SelectItem value="any">any of these</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function Node({
  node,
  path,
  context,
  number,
  negated = false,
}: {
  node: PlaybookRule;
  path: string;
  context: EditorContext;
  number: string;
  negated?: boolean;
}) {
  if (node.op === 'not') return <Node node={node.child} path={`${path}.0`} context={context} number={number} negated />;
  if (node.op === 'leaf')
    return (
      <ConditionRow
        condition={node.leaf}
        path={path}
        context={context}
        number={number}
        negated={negated}
        notPath={negated ? path.slice(0, path.lastIndexOf('.')) : null}
      />
    );
  return <GroupBlock group={node} path={path} context={context} number={number} negated={negated} />;
}

function rowIssues(context: EditorContext, path: string) {
  const target = `${context.section}/${path}`;
  return context.issues.filter((issue) => issue.path === target);
}

function RowMenu({
  label,
  context,
  path,
  notPath,
}: {
  label: string;
  context: EditorContext;
  path: string;
  /** The `not` around this node, when it has one. */
  notPath: string | null;
}) {
  const { tree, onChange } = context;
  const own = notPath ?? path;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for ${label}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onChange(toggleNot(tree, own))}>
          <Slash aria-hidden />
          {notPath ? 'Remove the “not”' : 'Negate (must not hold)'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onChange(moveChild(tree, own, -1))}>
          <ArrowUp aria-hidden />
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onChange(moveChild(tree, own, 1))}>
          <ArrowDown aria-hidden />
          Move down
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onChange(wrapInGroup(tree, own, 'any'))}>
          <Brackets aria-hidden />
          Put in an “any of” group
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => onChange(removeAt(tree, own))}>
          <Trash2 aria-hidden />
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function GroupBlock({
  group,
  path,
  context,
  number,
  negated,
}: {
  group: Extract<PlaybookRule, { op: 'all' | 'any' }>;
  path: string;
  context: EditorContext;
  number: string;
  negated: boolean;
}) {
  const label = `${context.label} group ${number}`;
  const notPath = negated ? path.slice(0, path.lastIndexOf('.')) : null;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {negated && <Badge variant="destructive">Not</Badge>}
          <span className="text-muted-foreground">
            {negated ? 'None of the following may hold together:' : 'Group:'}
          </span>
          <Select
            value={group.op}
            onValueChange={(value) => context.onChange(setGroupOp(context.tree, path, value as GroupOp))}
          >
            <SelectTrigger className="h-8 w-36" aria-label={`${label}: how its conditions combine`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">all of these</SelectItem>
              <SelectItem value="any">any of these</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <RowMenu label={label} context={context} path={path} notPath={notPath} />
      </div>
      <ol className="flex flex-col gap-2 border-l-2 pl-3">
        {group.children.map((child, index) => (
          <li key={stableKey(child)}>
            <Node node={child} path={`${path}.${index}`} context={context} number={`${number}.${index + 1}`} />
          </li>
        ))}
      </ol>
      <div>
        <FeatureAdder
          label={`${label}: add a condition`}
          groups={context.groups}
          text="Add a condition here"
          onPick={(key) =>
            context.onChange(insertChild(context.tree, path, leafNode(defaultCondition(key, context.concepts[0]?.id))))
          }
        />
      </div>
      {rowIssues(context, path).map((issue) => (
        <IssueLine key={stableKey(issue)} issue={issue} />
      ))}
    </div>
  );
}

function IssueLine({ issue }: { issue: ValidationIssue }) {
  return (
    <p
      className={cn('text-xs', issue.severity === 'error' ? 'text-destructive' : 'text-warning')}
      role={issue.severity === 'error' ? 'alert' : undefined}
    >
      {issue.message}
    </p>
  );
}

function ConditionRow({
  condition,
  path,
  context,
  number,
  negated,
  notPath,
}: {
  condition: FeatureCondition;
  path: string;
  context: EditorContext;
  number: string;
  negated: boolean;
  notPath: string | null;
}) {
  const definition = featureDefinition(condition.feature);
  const label = `${context.label} condition ${number}`;
  const replace = (next: FeatureCondition) => context.onChange(replaceAt(context.tree, path, leafNode(next)));
  const issues = rowIssues(context, path);
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex flex-col gap-2 rounded-lg border bg-card p-2.5',
        issues.some((issue) => issue.severity === 'error') && 'border-destructive/60',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {negated && <Badge variant="destructive">Not</Badge>}
        <FeaturePicker
          label={`${label}: feature`}
          value={condition.feature}
          groups={context.groups}
          onChange={(key) => replace(defaultCondition(key, context.concepts[0]?.id))}
        />
        {definition && (
          <OperatorPicker
            label={`${label}: comparison`}
            definition={definition}
            value={condition.operator}
            onChange={(operator) => replace({ ...condition, operator, value: valueForOperator(condition, operator) })}
          />
        )}
        {definition && (
          <ValueEditor
            label={`${label}: value`}
            definition={definition}
            condition={condition}
            concepts={context.concepts}
            onChange={(value) => replace({ ...condition, value })}
          />
        )}
        <span className="ml-auto">
          <RowMenu label={label} context={context} path={path} notPath={notPath} />
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {negated ? 'Must not hold: ' : ''}
        {describeCondition(condition, context.conceptTitle)}
      </p>
      {issues.map((issue) => (
        <IssueLine key={stableKey(issue)} issue={issue} />
      ))}
    </div>
  );
}

function FeaturePicker({
  label,
  value,
  groups,
  onChange,
}: {
  label: string;
  value: FeatureKey;
  groups: readonly FeatureGroup[];
  onChange: (key: FeatureKey) => void;
}) {
  const ordered = useMemo(() => {
    const all = featuresByGroup();
    return [
      ...all.filter((group) => groups.includes(group.group)),
      ...all.filter((group) => !groups.includes(group.group)),
    ];
  }, [groups]);
  return (
    <Select value={value} onValueChange={(next) => onChange(next as FeatureKey)}>
      <SelectTrigger className="h-8 min-w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ordered.map((group) => (
          <SelectGroup key={group.group}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.features.map((feature) => (
              <SelectItem key={feature.key} value={feature.key}>
                {feature.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function FeatureAdder({
  label,
  groups,
  onPick,
  text,
}: {
  label: string;
  groups: readonly FeatureGroup[];
  onPick: (key: FeatureKey) => void;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const ordered = useMemo(() => {
    const all = featuresByGroup();
    return [
      ...all.filter((group) => groups.includes(group.group)),
      ...all.filter((group) => !groups.includes(group.group)),
    ];
  }, [groups]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={label}>
          <Plus aria-hidden />
          {text}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search the features…" aria-label="Search the features" />
          <CommandList>
            <CommandEmpty>No feature matches.</CommandEmpty>
            {ordered.map((group) => (
              <CommandGroup key={group.group} heading={group.label}>
                {group.features.map((feature) => (
                  <CommandItem
                    key={feature.key}
                    value={`${feature.label} ${feature.description}`}
                    onSelect={() => {
                      onPick(feature.key);
                      setOpen(false);
                    }}
                  >
                    <span className="flex flex-col">
                      <span>{feature.label}</span>
                      <span className="text-xs text-muted-foreground">{feature.description}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function OperatorPicker({
  label,
  definition,
  value,
  onChange,
}: {
  label: string;
  definition: FeatureDefinition;
  value: FeatureOperator;
  onChange: (operator: FeatureOperator) => void;
}) {
  if (definition.operators.length === 1)
    return <span className="text-sm text-muted-foreground">{OPERATOR_LABELS[definition.operators[0]!]}</span>;
  const words = (operator: FeatureOperator) =>
    definition.valueType === 'enum-list'
      ? (LIST_OPERATOR_LABELS[operator] ?? OPERATOR_LABELS[operator])
      : OPERATOR_LABELS[operator];
  return (
    <Select value={value} onValueChange={(next) => onChange(next as FeatureOperator)}>
      <SelectTrigger className="h-8 w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {definition.operators.map((operator) => (
          <SelectItem key={operator} value={operator}>
            {words(operator)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ValueEditor({
  label,
  definition,
  condition,
  concepts,
  onChange,
}: {
  label: string;
  definition: FeatureDefinition;
  condition: FeatureCondition;
  concepts: readonly ConceptChoice[];
  onChange: (value: FeatureCondition['value']) => void;
}) {
  const id = useId();
  const { value } = condition;
  if (definition.valueType === 'boolean')
    return (
      <Select value={value === false ? 'no' : 'yes'} onValueChange={(next) => onChange(next === 'yes')}>
        <SelectTrigger className="h-8 w-24" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="yes">yes</SelectItem>
          <SelectItem value="no">no</SelectItem>
        </SelectContent>
      </Select>
    );
  if (definition.valueType === 'number') {
    const number = (raw: string) => (raw.trim() === '' ? 0 : Number(raw));
    const unit = definition.unit && <span className="text-sm text-muted-foreground">{definition.unit}</span>;
    if (condition.operator === 'between') {
      const [low, high] = Array.isArray(value) && value.length === 2 ? (value as [number, number]) : [0, 0];
      return (
        <span className="flex items-center gap-1.5">
          <Input
            id={`${id}-low`}
            aria-label={`${label}: from`}
            type="number"
            inputMode="decimal"
            step={definition.step ?? 'any'}
            value={Number.isFinite(low) ? low : ''}
            onChange={(event) => onChange([number(event.target.value), high])}
            className="h-8 w-20"
          />
          <span className="text-sm text-muted-foreground">and</span>
          <Input
            id={`${id}-high`}
            aria-label={`${label}: to`}
            type="number"
            inputMode="decimal"
            step={definition.step ?? 'any'}
            value={Number.isFinite(high) ? high : ''}
            onChange={(event) => onChange([low, number(event.target.value)])}
            className="h-8 w-20"
          />
          {unit}
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5">
        <Input
          id={id}
          aria-label={label}
          type="number"
          inputMode="decimal"
          step={definition.step ?? 'any'}
          value={typeof value === 'number' && Number.isFinite(value) ? value : ''}
          onChange={(event) => onChange(number(event.target.value))}
          className="h-8 w-24"
        />
        {unit}
      </span>
    );
  }
  const options: readonly FeatureOption[] =
    definition.optionSource === 'concepts'
      ? concepts.map((concept) => ({ value: concept.id, label: concept.title }))
      : (definition.options ?? []);
  const chosen = Array.isArray(value) ? (value as string[]).filter((item) => typeof item === 'string') : [];
  if (options.length <= CHIP_LIMIT)
    return (
      <ToggleGroup
        type="multiple"
        value={chosen}
        onValueChange={(next: string[]) =>
          onChange(options.map((option) => option.value).filter((item) => next.includes(item)))
        }
        aria-label={label}
        className="flex-wrap"
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            variant="outline"
            size="sm"
            className="px-2.5 text-xs"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  return <OptionListPicker label={label} options={options} chosen={chosen} onChange={onChange} />;
}

function OptionListPicker({
  label,
  options,
  chosen,
  onChange,
}: {
  label: string;
  options: readonly FeatureOption[];
  chosen: readonly string[];
  onChange: (value: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const names = options.filter((option) => chosen.includes(option.value)).map((option) => option.label);
  const toggle = (value: string) => {
    const next = chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value];
    onChange(options.map((option) => option.value).filter((item) => next.includes(item)));
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={label} className="max-w-72 justify-between">
          <span className="truncate">{names.length === 0 ? 'Choose…' : names.join(', ')}</span>
          <ChevronsUpDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search…" aria-label={`Search ${label}`} />
          <CommandList>
            <CommandEmpty>No match.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={`${option.label} ${option.value}`}
                  onSelect={() => toggle(option.value)}
                  aria-selected={chosen.includes(option.value)}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-4 items-center justify-center rounded-sm border',
                      chosen.includes(option.value) && 'border-primary bg-primary text-primary-foreground',
                    )}
                  >
                    {chosen.includes(option.value) ? '✓' : ''}
                  </span>
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** A rule tree in one sentence, for summaries. */
export function RuleSummary({ tree, conceptTitle }: { tree: PlaybookRule; conceptTitle: ConceptTitle }) {
  return <p className="text-sm text-muted-foreground">{describeRule(tree, conceptTitle)}</p>;
}
