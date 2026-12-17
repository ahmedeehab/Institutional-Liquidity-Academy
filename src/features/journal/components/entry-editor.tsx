'use client';

/**
 * The entry editor (Blueprint §5 EntryEditor → TradeFields · ContextFields · ConfluenceChecklist · PsychologyFields ·
 * ScreenshotGallery · NotesEditor · PlaybookLink · ReviewPanel). React Hook Form with Zod for the fields and their
 * cross-field checks; the figures the fills imply are worked out as you type and again on save. An edit made in
 * another tab is not overwritten: the save stops and says so.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, FormProvider, useForm, useFormContext, type FieldPath, type Resolver } from 'react-hook-form';
import { toast } from 'sonner';
import { Copy, Save, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorPanel } from '@/components/common/error-panel';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import { DbError, dbErrorMessage, toDbError } from '@/db/errors';
import type { JournalEntryRecord } from '@/db/records';
import { JOURNAL_CONFLICT } from '@/db/repositories';
import { TRADE_KINDS, type TradeKind } from '@/engines/statistics/types';
import { newEntryData } from '@/engines/journal/entry';
import type { JournalEntryData } from '@/engines/journal/types';
import { newId } from '@/lib/ids';
import { formatInZone } from '@/lib/time';
import { useJournalEntries, useJournalProfile, usePlaybookVersions, useTaxonomy } from '../hooks/use-journal';
import { entryToForm, formToEntry, MAX_NOTES, validateEntryForm, type EntryFormValues } from '../lib/form';
import { addCustomTag } from '../lib/tags';
import { deleteEntry, duplicateEntry, saveEntry, type MediaItem } from '../lib/storage';
import { startOfDay } from '../lib/url';
import type { JournalPageData } from '../types';
import { ContextFields, tagCreator } from './context-fields';
import { EditorSection } from './editor-fields';
import { NotesEditor } from './notes-editor';

import { OutcomeSummary, TradeFields } from './trade-fields';

// The sections below the fold load as the editor opens, after its first paint: the plan's checklist (with the
// rubric's grader), psychology and review, and the screenshots (with the annotator).
const sectionLoading = () => <Skeleton className="h-40 w-full rounded-xl" />;
const PlanFields = dynamic(() => import('./plan-fields').then((module) => module.PlanFields), {
  ssr: false,
  loading: sectionLoading,
});
const PsychologyFields = dynamic(() => import('./psychology-fields').then((module) => module.PsychologyFields), {
  ssr: false,
  loading: sectionLoading,
});
const ReviewFields = dynamic(() => import('./psychology-fields').then((module) => module.ReviewFields), {
  ssr: false,
  loading: sectionLoading,
});
const ScreenshotGallery = dynamic(() => import('./screenshot-gallery').then((module) => module.ScreenshotGallery), {
  ssr: false,
  loading: () => <Skeleton className="h-28 w-full rounded-lg" />,
});

/** React Hook Form's Zod resolver, with Zod and the schema loaded on the first check rather than with the page. */
const resolver: Resolver<EntryFormValues> = async (values, context, options) => {
  const [{ zodResolver }, { entryFormSchema }] = await Promise.all([
    import('@hookform/resolvers/zod'),
    import('../lib/form-schema'),
  ]);
  return zodResolver(entryFormSchema)(values, context, options);
};

const SECTIONS = [
  ['trade', 'Trade'],
  ['outcome', 'Outcome'],
  ['context', 'Context'],
  ['plan', 'Plan'],
  ['psychology', 'Psychology'],
  ['media', 'Screenshots'],
  ['notes', 'Notes'],
  ['review', 'Review'],
] as const;

export function EntryEditorRoute({ data }: { data: JournalPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  if (!id)
    return (
      <EmptyState
        icon="entry"
        page
        title="No entry chosen"
        description="Open an entry from the journal, or start a new one."
        action={{ label: 'New entry', href: href('journalEntry', undefined, { id: 'new' }) }}
      />
    );
  return <EntryLoader key={id} id={id} kind={params.get('kind')} date={params.get('date')} data={data} />;
}

type Loaded =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ready'; entry: JournalEntryRecord | null; base: JournalEntryData; media: MediaItem[] };

function EntryLoader({
  id,
  kind,
  date,
  data,
}: {
  id: string;
  kind: string | null;
  date: string | null;
  data: JournalPageData;
}) {
  const profile = useJournalProfile();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [newIdValue] = useState(() => newId());

  useEffect(() => {
    if (profile.status !== 'ready' || !profile.profileId) return;
    let cancelled = false;
    void (async () => {
      try {
        if (id === 'new') {
          const at =
            date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? startOfDay(date, profile.timeZone) + 12 * 3_600_000 : Date.now();
          const base = newEntryData({
            kind: TRADE_KINDS.includes(kind as TradeKind) ? (kind as TradeKind) : 'live',
            instrument: 'EURUSD',
            currency: profile.currency,
            at,
          });
          if (!cancelled) setLoaded({ status: 'ready', entry: null, base, media: [] });
          return;
        }
        const repositories = getRepositories();
        const entry = await repositories.journal.get(id);
        if (entry?.profileId !== profile.profileId) {
          if (!cancelled) setLoaded({ status: 'missing' });
          return;
        }
        const attachments = await repositories.attachments.many(entry.attachmentIds);
        const media: MediaItem[] = attachments.map((item) => ({
          id: item.id,
          caption: item.caption ?? '',
          width: item.width,
          height: item.height,
          mime: item.mime,
          pending: null,
        }));
        if (!cancelled) setLoaded({ status: 'ready', entry, base: entry, media });
      } catch (error) {
        if (!cancelled) setLoaded({ status: 'error', message: dbErrorMessage(toDbError(error).code) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, kind, date, profile.status, profile.profileId, profile.timeZone, profile.currency, attempt]);

  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="journal"
        title="Create a profile to keep a journal"
        description="Entries are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (loaded.status === 'loading' || profile.status !== 'ready')
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  if (loaded.status === 'missing')
    return (
      <EmptyState
        icon="entry"
        page
        title="This entry is not in your journal"
        description="It may have been deleted, or it belongs to another profile."
        action={{ label: 'Back to the journal', href: href('journal') }}
      />
    );
  if (loaded.status === 'error')
    return (
      <ErrorPanel
        title="The entry could not be opened"
        message={loaded.message}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  return (
    <EntryEditor
      key={loaded.entry?.rev ?? 'new'}
      id={loaded.entry?.id ?? newIdValue}
      entry={loaded.entry}
      base={loaded.base}
      initialMedia={loaded.media}
      data={data}
      profileId={profile.profileId!}
      timeZone={profile.timeZone}
    />
  );
}

interface EntryEditorProps {
  id: string;
  entry: JournalEntryRecord | null;
  base: JournalEntryData;
  initialMedia: MediaItem[];
  data: JournalPageData;
  profileId: string;
  timeZone: string;
}

function EntryEditor({ id, entry, base, initialMedia, data, profileId, timeZone }: EntryEditorProps) {
  const router = useRouter();
  const taxonomy = useTaxonomy(data, profileId);
  const versions = usePlaybookVersions(profileId);
  const entries = useJournalEntries(profileId);
  const [media, setMedia] = useState<MediaItem[]>(initialMedia);
  const [mediaDirty, setMediaDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const storedCaptions = useMemo(
    () => Object.fromEntries(initialMedia.map((item) => [item.id, item.caption] as const)),
    [initialMedia],
  );
  const defaults = useMemo(() => entryToForm(base, timeZone), [base, timeZone]);
  const form = useForm<EntryFormValues>({
    resolver,
    defaultValues: defaults,
    mode: 'onTouched',
  });
  const dirty = form.formState.isDirty || mediaDirty;
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty && !saving;
  });

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const creator = useMemo(() => tagCreator(taxonomy, (tag) => addCustomTag(profileId, tag)), [taxonomy, profileId]);
  const latest = entries?.find((item) => item.id === id) ?? null;
  const changedElsewhere = entry !== null && latest !== null && latest.rev !== entry.rev && !saving;

  const submit = useCallback(
    async (values: EntryFormValues) => {
      const issues = validateEntryForm(values, timeZone);
      if (issues.length > 0) {
        for (const issue of issues)
          form.setError(issue.path as FieldPath<EntryFormValues>, { type: 'validate', message: issue.message });
        const first = document.querySelector('[aria-invalid="true"]');
        if (first instanceof HTMLElement) first.focus();
        return;
      }
      const version = versions.find((item) => item.id === values.playbookVersionId) ?? null;
      const { checklistIds, prunedChecklist, rubricGrade } = await import('../lib/checklist');
      const checklist = prunedChecklist(values.checklist, checklistIds(data.rubric, version));
      const grade = version ? null : (rubricGrade(data.rubric, checklist)?.grade ?? null);
      const next = formToEntry({ ...values, checklist }, base, {
        timeZone,
        playbookId: version?.playbookId ?? null,
        grade,
      });
      setSaving(true);
      setError(null);
      try {
        const saved = await saveEntry({ profileId, id, data: next, previous: entry, media, storedCaptions });
        dirtyRef.current = false;
        toast.success(entry ? 'Entry saved' : 'Entry added to your journal');
        router.push(href('journal', undefined, { entry: saved.id }));
      } catch (cause) {
        const failure = toDbError(cause);
        if (failure instanceof DbError && failure.code === 'constraint' && failure.message === JOURNAL_CONFLICT)
          setConflict(true);
        else setError(dbErrorMessage(failure.code));
        setSaving(false);
      }
    },
    [timeZone, form, versions, data.rubric, base, profileId, id, entry, media, storedCaptions, router],
  );

  const title = entry
    ? `${entry.direction === 'long' ? 'Long' : 'Short'} ${entry.instrument} · ${formatInZone(entry.openedAt, timeZone, 'd MMM yyyy HH:mm')}`
    : 'New journal entry';

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        noValidate
        className="flex flex-col gap-6 pb-24"
        aria-label={title}
      >
        <PageHeader
          icon="entry"
          eyebrow={entry ? 'Journal entry' : undefined}
          title={title}
          description="Plan, execution, outcome and psychology, with the liquidity context that explains the trade."
          actions={
            entry && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      const copy = await duplicateEntry(profileId, entry);
                      toast.success('A planned copy was added');
                      router.push(href('journalEntry', undefined, { id: copy.id }));
                    } catch (cause) {
                      toast.error(dbErrorMessage(toDbError(cause).code));
                    }
                  }}
                >
                  <Copy aria-hidden />
                  Duplicate
                </Button>
                <ConfirmDialog
                  title="Delete this entry?"
                  description="The entry and its screenshots are removed from your journal. Backups made before keep them."
                  confirmLabel="Delete entry"
                  destructive
                  requireTyping={null}
                  onConfirm={async () => {
                    await deleteEntry(entry.id);
                    dirtyRef.current = false;
                    toast.success('Entry deleted');
                    router.push(href('journal'));
                  }}
                  trigger={
                    <Button type="button" variant="outline" size="sm">
                      <Trash2 aria-hidden />
                      Delete
                    </Button>
                  }
                />
              </>
            )
          }
        />

        <nav aria-label="Sections of the entry" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {SECTIONS.map(([anchor, label]) => (
            <a
              key={anchor}
              href={`#${anchor}`}
              className="shrink-0 rounded-full border px-3 py-1 text-xs hover:bg-accent"
            >
              {label}
            </a>
          ))}
        </nav>

        {(conflict || changedElsewhere) && (
          <Alert variant="destructive">
            <AlertTitle>Changed in another tab</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              This entry was saved or deleted somewhere else after you opened it, so saving here would overwrite that.
              <span className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>
                  Open the latest version
                </Button>
              </span>
            </AlertDescription>
          </Alert>
        )}

        <TradeFields timeZone={timeZone} />
        <OutcomeSummary base={base} timeZone={timeZone} />
        <ContextFields taxonomy={taxonomy} concepts={data.concepts} creator={creator} timeZone={timeZone} />
        <PlanFields rubric={data.rubric} versions={versions} concepts={data.concepts} timeZone={timeZone} />
        <PsychologyFields taxonomy={taxonomy} creator={creator} />
        <EditorSection
          id="media"
          title="Screenshots"
          description="Annotated charts: before, during and after the trade."
        >
          <ScreenshotGallery
            items={media}
            onChange={(items) => {
              setMedia(items);
              setMediaDirty(true);
            }}
          />
        </EditorSection>
        <EditorSection
          id="notes"
          title="Notes"
          description="Your thinking in Markdown: the plan, what you saw, what you did."
        >
          <NotesField />
        </EditorSection>
        <ReviewFields taxonomy={taxonomy} creator={creator} />

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0">
          <span className="mr-auto text-xs text-muted-foreground" aria-live="polite">
            {saving ? 'Saving…' : dirty ? 'Unsaved changes' : entry ? 'No changes' : ''}
          </span>
          <Button asChild variant="ghost">
            <Link href={href('journal', undefined, entry ? { entry: entry.id } : undefined)}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={saving || conflict}>
            <Save aria-hidden />
            {entry ? 'Save' : 'Add to journal'}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function NotesField() {
  const { control } = useFormContext<EntryFormValues>();
  return (
    <Controller
      control={control}
      name="notes"
      render={({ field, fieldState }) => (
        <>
          <NotesEditor
            id="entry-notes"
            label="Notes"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            rows={8}
            maxLength={MAX_NOTES}
            invalid={fieldState.invalid}
            placeholder={'## Plan\n\n## What happened\n\n## What I would do again'}
          />
          {fieldState.error?.message && (
            <p role="alert" className="text-xs text-destructive">
              {fieldState.error.message}
            </p>
          )}
        </>
      )}
    />
  );
}
