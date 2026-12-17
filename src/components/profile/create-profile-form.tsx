'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from '@/schemas/zod';
import { EXPERIENCE_LEVEL_LABELS, THEME_LABELS } from '@/config/labels';
import { PROFILE_NAME_MAX_LENGTH } from '@/db/defaults';
import { dbErrorMessage, toDbError } from '@/db/errors';
import { EXPERIENCE_LEVELS, THEME_PREFERENCES, type ProfileRecord } from '@/db/records';
import { now } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';
import { Button } from '../ui/button';
import { Checkbox, RadioGroup, RadioGroupItem } from '../ui/controls';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '../ui/form';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name for this profile.')
    .max(PROFILE_NAME_MAX_LENGTH, `Use at most ${PROFILE_NAME_MAX_LENGTH} characters.`),
  experienceLevel: z.enum(EXPERIENCE_LEVELS),
  theme: z.enum(THEME_PREFERENCES),
  disclaimer: z.boolean().refine((accepted) => accepted, { message: 'Please confirm you have read the disclaimer.' }),
});

type Values = z.input<typeof schema>;

/**
 * Creates a local profile. Used by onboarding and by "New profile"; the disclaimer must be
 * acknowledged before any learning starts (Blueprint §0, compliance).
 */
export function CreateProfileForm({
  onCreated,
  submitLabel = 'Create profile',
}: {
  onCreated?: (id: ProfileRecord['id']) => void;
  submitLabel?: string;
}) {
  const createProfile = useProfileStore((state) => state.createProfile);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', experienceLevel: 'developing', theme: 'dark', disclaimer: false },
    mode: 'onTouched',
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const id = await createProfile({
        name: values.name,
        experienceLevel: values.experienceLevel,
        goals: [],
        instruments: [],
        preferences: { theme: values.theme, disclaimerAcceptedAt: now() },
      });
      onCreated?.(id);
    } catch (error) {
      form.setError('root', { message: dbErrorMessage(toDbError(error).code) });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={(event) => void onSubmit(event)} className="grid gap-6" noValidate>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Profile name</FormLabel>
              <FormControl>
                <Input
                  autoComplete="nickname"
                  maxLength={PROFILE_NAME_MAX_LENGTH}
                  placeholder="e.g. Sarah"
                  {...field}
                />
              </FormControl>
              <FormDescription>Stored only on this device. You can add more profiles later.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="experienceLevel"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Trading experience</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {EXPERIENCE_LEVELS.map((level) => (
                    <SelectItem key={level} value={level}>
                      {EXPERIENCE_LEVEL_LABELS[level]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription>Used to suggest where to start; every track stays open to you.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="theme"
          render={({ field }) => (
            <FormItem>
              <FormLabel asChild>
                <span>Appearance</span>
              </FormLabel>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="flex flex-wrap gap-4"
                  aria-label="Appearance"
                >
                  {THEME_PREFERENCES.map((theme) => (
                    <Label key={theme} className="cursor-pointer font-normal">
                      <RadioGroupItem value={theme} />
                      {THEME_LABELS[theme]}
                    </Label>
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="disclaimer"
          render={({ field }) => (
            <FormItem className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    className="mt-0.5"
                  />
                </FormControl>
                <div className="grid gap-1.5">
                  <FormLabel className="leading-snug">I understand this academy is for education only.</FormLabel>
                  <FormDescription>
                    Nothing here is financial advice. Generated markets and simulated results are not real trading
                    results.
                  </FormDescription>
                </div>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        {form.formState.errors.root?.message && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Creating…' : submitLabel}
        </Button>
      </form>
    </Form>
  );
}
