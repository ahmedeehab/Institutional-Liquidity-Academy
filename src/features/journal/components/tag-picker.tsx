'use client';

/**
 * Picks several items from a long list (tags, concepts): the chosen ones as removable chips, the rest in a searchable
 * list, and, for tags, a way to make a new one from what was typed.
 */

import dynamic from 'next/dynamic';
import { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/cn';

// The searchable list (cmdk) loads when a picker first opens.
const TagPickerList = dynamic(() => import('./tag-picker-list').then((module) => module.TagPickerList), {
  ssr: false,
  loading: () => <p className="p-3 text-sm text-muted-foreground">Loading…</p>,
});

export interface PickerOption {
  id: string;
  label: string;
  /** Shown as the group heading in the list. */
  group?: string;
  /** Marks options to watch (emotions that call for a pause). */
  caution?: boolean;
}

export interface TagPickerProps {
  label: string;
  options: readonly PickerOption[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** Makes a new option from text; returns its id, or an error to show. */
  onCreate?: (label: string) => Promise<{ id: string } | { error: string }>;
  placeholder?: string;
  /** Labels for chosen ids no option has (a deleted custom tag). */
  fallbackLabel?: (id: string) => string;
  max?: number;
  className?: string;
  describedBy?: string;
}

export function TagPicker({
  label,
  options,
  value,
  onChange,
  onCreate,
  placeholder = 'Search…',
  fallbackLabel = (id) => id,
  max = 40,
  className,
  describedBy,
}: TagPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const byId = new Map(options.map((option) => [option.id, option] as const));
  const chosen = new Set(value);
  const toggle = (id: string) => {
    setError(null);
    if (chosen.has(id)) onChange(value.filter((item) => item !== id));
    else if (value.length < max) onChange([...value, id]);
    else setError(`Choose at most ${max}.`);
  };
  const trimmed = query.trim();
  const exact = options.some((option) => option.label.toLowerCase() === trimmed.toLowerCase());
  const create = async () => {
    if (!onCreate || !trimmed) return;
    const result = await onCreate(trimmed);
    if ('error' in result) setError(result.error);
    else {
      setError(null);
      setQuery('');
      if (!chosen.has(result.id) && value.length < max) onChange([...value, result.id]);
    }
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${label}: chosen`}>
          {value.map((id) => {
            const option = byId.get(id);
            return (
              <li key={id}>
                <Badge
                  variant={option?.caution ? 'destructive' : 'secondary'}
                  className="gap-1 pr-1 text-xs font-normal"
                >
                  {option?.label ?? fallbackLabel(id)}
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-foreground/10"
                    aria-label={`Remove ${option?.label ?? fallbackLabel(id)}`}
                    onClick={() => toggle(id)}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-describedby={describedBy}
          >
            <Plus aria-hidden />
            {value.length === 0 ? `Add ${label.toLowerCase()}` : `Edit ${label.toLowerCase()}`}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
          <TagPickerList
            label={label}
            options={options}
            chosen={chosen}
            query={query}
            onQueryChange={setQuery}
            onToggle={toggle}
            listId={listId}
            canCreate={Boolean(onCreate && trimmed && !exact)}
            onCreate={() => void create()}
            placeholder={placeholder}
            creating={Boolean(onCreate)}
          />
        </PopoverContent>
      </Popover>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
