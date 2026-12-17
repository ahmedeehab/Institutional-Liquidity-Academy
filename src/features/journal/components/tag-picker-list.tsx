'use client';

/** The tag picker's searchable list (cmdk), loaded when a picker first opens. */

import { Check, Plus } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/cn';
import type { PickerOption } from './tag-picker';

export function TagPickerList({
  label,
  options,
  chosen,
  query,
  onQueryChange,
  onToggle,
  listId,
  canCreate,
  onCreate,
  placeholder,
  creating,
}: {
  label: string;
  options: readonly PickerOption[];
  chosen: ReadonlySet<string>;
  query: string;
  onQueryChange: (value: string) => void;
  onToggle: (id: string) => void;
  listId: string;
  canCreate: boolean;
  onCreate: () => void;
  placeholder: string;
  creating: boolean;
}) {
  const groups = [...new Set(options.map((option) => option.group ?? ''))];
  const trimmed = query.trim();
  return (
    <Command>
      <CommandInput
        placeholder={placeholder}
        value={query}
        onValueChange={onQueryChange}
        aria-label={`Search ${label.toLowerCase()}`}
      />
      <CommandList id={listId}>
        <CommandEmpty>{creating ? 'No match. Add it as a new tag below.' : 'No match.'}</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group || 'all'} heading={group || undefined}>
            {options
              .filter((option) => (option.group ?? '') === group)
              .map((option) => (
                <CommandItem
                  key={option.id}
                  value={`${option.label} ${option.id}`}
                  onSelect={() => onToggle(option.id)}
                  aria-selected={chosen.has(option.id)}
                >
                  <Check className={cn('size-4', chosen.has(option.id) ? 'opacity-100' : 'opacity-0')} aria-hidden />
                  <span className={cn(option.caution && 'text-bear')}>{option.label}</span>
                </CommandItem>
              ))}
          </CommandGroup>
        ))}
        {canCreate && (
          <CommandGroup heading="New">
            <CommandItem value={`create ${trimmed}`} onSelect={onCreate}>
              <Plus className="size-4" aria-hidden />
              Add “{trimmed}”
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
