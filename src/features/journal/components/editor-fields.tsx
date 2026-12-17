'use client';

/** Small field helpers for the entry editor: labelled inputs and selects wired to the form, with their errors. */

import { useId, type ReactNode } from 'react';
import { Controller, useFormContext, type FieldPath } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/cn';
import type { EntryFormValues } from '../lib/form';

type Name = FieldPath<EntryFormValues>;

/** "None" in a select: Radix selects take no empty value, so the empty choice travels under this name. */
const NONE = '__none';

export function useFieldError(name: string): string | undefined {
  const { getFieldState, formState } = useFormContext<EntryFormValues>();
  const message: unknown = getFieldState(name as Name, formState).error?.message;
  return typeof message === 'string' ? message : undefined;
}

export function FieldError({ name, id }: { name: string; id?: string }) {
  const message = useFieldError(name);
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export function FieldShell({
  label,
  htmlFor,
  description,
  descriptionId,
  name,
  errorId,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  description?: ReactNode;
  descriptionId?: string;
  name?: string;
  errorId?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {htmlFor ? <Label htmlFor={htmlFor}>{label}</Label> : <span className="text-sm font-medium">{label}</span>}
      {children}
      {description ? (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {name && <FieldError name={name} id={errorId} />}
    </div>
  );
}

export function TextField({
  name,
  label,
  description,
  placeholder,
  inputMode,
  type = 'text',
  className,
  disabled,
  maxLength,
  list,
  autoComplete = 'off',
}: {
  name: Name;
  label: ReactNode;
  description?: ReactNode;
  placeholder?: string;
  inputMode?: 'decimal' | 'text' | 'numeric';
  type?: 'text' | 'datetime-local';
  className?: string;
  disabled?: boolean;
  maxLength?: number;
  list?: string;
  autoComplete?: string;
}) {
  const id = useId();
  const { register } = useFormContext<EntryFormValues>();
  const error = useFieldError(name);
  return (
    <FieldShell
      label={label}
      htmlFor={id}
      description={description}
      descriptionId={`${id}-description`}
      name={name}
      errorId={`${id}-error`}
      className={className}
    >
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        list={list}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={cn(description && `${id}-description`, error && `${id}-error`) || undefined}
        {...register(name)}
      />
    </FieldShell>
  );
}

export interface ChoiceOption {
  value: string;
  label: string;
}

/** A select over options; with `noneLabel`, the empty value is a choice too. */
export function SelectField({
  name,
  label,
  options,
  noneLabel,
  description,
  className,
}: {
  name: Name;
  label: ReactNode;
  options: readonly ChoiceOption[];
  noneLabel?: string;
  description?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const { control } = useFormContext<EntryFormValues>();
  return (
    <FieldShell
      label={label}
      htmlFor={id}
      description={description}
      descriptionId={`${id}-description`}
      name={name}
      className={className}
    >
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            value={(field.value as string) === '' ? NONE : (field.value as string)}
            onValueChange={(value) => field.onChange(value === NONE ? '' : value)}
          >
            <SelectTrigger
              id={id}
              onBlur={field.onBlur}
              aria-describedby={description ? `${id}-description` : undefined}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {noneLabel !== undefined && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </FieldShell>
  );
}

/** A section of the editor, with an anchor for the in-page navigation. */
export function EditorSection({
  id,
  title,
  description,
  children,
  aside,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
