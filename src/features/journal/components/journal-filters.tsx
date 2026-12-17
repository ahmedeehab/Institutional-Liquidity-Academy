'use client';

/**
 * The journal's filters (Blueprint §5 JournalToolbar): every field of the journal filter, applied as you choose, in a
 * side sheet on larger screens and a bottom sheet on phones. The same filter drives the list, the calendar, the
 * analytics and the exports.
 */

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CLASS_LABELS, CONDITION_LABELS, TRADE_KIND_LABELS } from '@/config/labels';
import { LIQUIDITY_CLASSES, MARKET_CONDITIONS } from '@/engines/core';
import { JOURNAL_SESSIONS } from '@/engines/journal/derive';
import { EMPTY_JOURNAL_FILTER, OUTCOMES, type JournalFilter } from '@/engines/journal/filter';
import type { Taxonomy } from '@/engines/journal/taxonomy';
import { ENTRY_TIMINGS, JOURNAL_ENTRY_STATUSES, REVIEW_STATUSES, STOP_PLACEMENTS } from '@/engines/journal/types';
import { TRADE_KINDS, WINDOW_SIDES } from '@/engines/statistics/types';
import { useBreakpoint } from '@/lib/hooks/use-breakpoint';
import { addDaysInZone, dayKey } from '@/lib/time';
import type { PlaybookVersionOption } from '../hooks/use-journal';
import {
  ENTRY_TIMING_LABELS,
  OUTCOME_LABELS,
  REVIEW_STATUS_LABELS,
  STATUS_LABELS,
  STOP_PLACEMENT_LABELS,
  WINDOW_LABELS,
} from '../lib/labels';
import { startOfDay } from '../lib/url';
import { TagPicker } from './tag-picker';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{title}</legend>
      {children}
    </fieldset>
  );
}

function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
}) {
  return (
    <ToggleGroup
      type="multiple"
      value={[...value]}
      onValueChange={(next) => onChange(options.map((option) => option.value).filter((item) => next.includes(item)))}
      aria-label={label}
      className="flex-wrap justify-start gap-1"
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} variant="outline" className="h-8 px-2.5 text-xs">
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export interface JournalFiltersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filter: JournalFilter;
  onChange: (filter: JournalFilter) => void;
  matching: number;
  instruments: readonly string[];
  taxonomy: Taxonomy;
  versions: readonly PlaybookVersionOption[];
  timeZone: string;
}

export function JournalFilters({
  open,
  onOpenChange,
  filter,
  onChange,
  matching,
  instruments,
  taxonomy,
  versions,
  timeZone,
}: JournalFiltersProps) {
  const breakpoint = useBreakpoint();
  const set = (patch: Partial<JournalFilter>) => onChange({ ...filter, ...patch });
  const tagOptions = [...taxonomy.byCategory.setup, ...taxonomy.byCategory.confluence].map((tag) => ({
    id: tag.id,
    label: tag.label,
    group: tag.category === 'setup' ? 'Setups' : 'Confluences',
  }));
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={breakpoint === 'mobile' ? 'bottom' : 'right'}
        className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle>Filter entries</SheetTitle>
          <SheetDescription>
            {matching} {matching === 1 ? 'entry matches' : 'entries match'}. The calendar, analytics and exports use the
            same filter.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
          <Group title="Dates">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="filter-from" className="text-xs text-muted-foreground">
                  From
                </Label>
                <Input
                  id="filter-from"
                  type="date"
                  value={filter.from === null ? '' : dayKey(filter.from, timeZone)}
                  onChange={(event) =>
                    set({ from: event.target.value ? startOfDay(event.target.value, timeZone) : null })
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="filter-to" className="text-xs text-muted-foreground">
                  To
                </Label>
                <Input
                  id="filter-to"
                  type="date"
                  value={filter.to === null ? '' : dayKey(filter.to, timeZone)}
                  onChange={(event) =>
                    set({
                      to: event.target.value
                        ? addDaysInZone(startOfDay(event.target.value, timeZone), 1, timeZone) - 1
                        : null,
                    })
                  }
                />
              </div>
            </div>
          </Group>
          <Group title="Kind">
            <Chips
              label="Kind"
              options={TRADE_KINDS.map((value) => ({ value, label: TRADE_KIND_LABELS[value] }))}
              value={filter.kinds}
              onChange={(kinds) => set({ kinds })}
            />
          </Group>
          <Group title="Status">
            <Chips
              label="Status"
              options={JOURNAL_ENTRY_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
              value={filter.statuses}
              onChange={(statuses) => set({ statuses })}
            />
            <Chips
              label="Review"
              options={REVIEW_STATUSES.map((value) => ({ value, label: REVIEW_STATUS_LABELS[value] }))}
              value={filter.reviewStatuses}
              onChange={(reviewStatuses) => set({ reviewStatuses })}
            />
            <Chips
              label="Outcome"
              options={OUTCOMES.map((value) => ({ value, label: OUTCOME_LABELS[value] }))}
              value={filter.outcomes}
              onChange={(outcomes) => set({ outcomes })}
            />
          </Group>
          <Group title="Direction">
            <Chips
              label="Direction"
              options={[
                { value: 'long' as const, label: 'Long' },
                { value: 'short' as const, label: 'Short' },
              ]}
              value={filter.directions}
              onChange={(directions) => set({ directions })}
            />
          </Group>
          {instruments.length > 0 && (
            <Group title="Instrument">
              <Chips
                label="Instrument"
                options={instruments.map((value) => ({ value, label: value }))}
                value={filter.instruments}
                onChange={(next) => set({ instruments: next })}
              />
            </Group>
          )}
          <Group title="Session">
            <Chips
              label="Session"
              options={JOURNAL_SESSIONS.map((value) => ({ value, label: value }))}
              value={filter.sessions as (typeof JOURNAL_SESSIONS)[number][]}
              onChange={(sessions) => set({ sessions })}
            />
            <Chips
              label="Session windows"
              options={WINDOW_SIDES.map((value) => ({ value, label: WINDOW_LABELS[value] }))}
              value={filter.windows}
              onChange={(windows) => set({ windows })}
            />
          </Group>
          <Group title="Classification">
            <Chips
              label="Classification"
              options={LIQUIDITY_CLASSES.map((value) => ({ value, label: CLASS_LABELS[value] }))}
              value={filter.classifications}
              onChange={(classifications) => set({ classifications })}
            />
          </Group>
          <Group title="Market condition">
            <TagPicker
              label="Conditions"
              options={MARKET_CONDITIONS.map((id) => ({ id, label: CONDITION_LABELS[id] }))}
              value={filter.conditions}
              onChange={(conditions) => set({ conditions: conditions as JournalFilter['conditions'] })}
            />
          </Group>
          <Group title="Setups and confluences">
            <TagPicker label="Tags" options={tagOptions} value={filter.tags} onChange={(tags) => set({ tags })} />
          </Group>
          <Group title="Mistakes">
            <TagPicker
              label="Mistakes"
              options={taxonomy.byCategory.mistake.map((tag) => ({ id: tag.id, label: tag.label }))}
              value={filter.mistakes}
              onChange={(mistakes) => set({ mistakes })}
            />
          </Group>
          <Group title="Execution">
            <Chips
              label="Entry timing"
              options={ENTRY_TIMINGS.map((value) => ({ value, label: ENTRY_TIMING_LABELS[value] }))}
              value={filter.entryTimings}
              onChange={(entryTimings) => set({ entryTimings })}
            />
            <Chips
              label="Stop placement"
              options={STOP_PLACEMENTS.map((value) => ({ value, label: STOP_PLACEMENT_LABELS[value] }))}
              value={filter.stopPlacements}
              onChange={(stopPlacements) => set({ stopPlacements })}
            />
          </Group>
          {versions.length > 0 && (
            <Group title="Playbook version">
              <Chips
                label="Playbook version"
                options={versions.map((version) => ({ value: version.id, label: version.label }))}
                value={filter.playbookVersionIds}
                onChange={(playbookVersionIds) => set({ playbookVersionIds })}
              />
            </Group>
          )}
        </div>
        <SheetFooter className="flex-row justify-between gap-2 border-t p-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onChange({ ...EMPTY_JOURNAL_FILTER, text: filter.text })}
          >
            Clear filters
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Show {matching} {matching === 1 ? 'entry' : 'entries'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
