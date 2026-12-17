'use client';

/**
 * The playbook builder (Blueprint §5 PlaybookBuilder → MetaForm · RuleSection ×8 · ChecklistEditor · ExampleGallery ·
 * ValidationPanel · VersionHistory; §18; the ScanPanel is on the playbook's page, which scans saved versions). Every edit is checked at once and the draft autosaves a second
 * after the last change (R62). A version is saved only when nothing is in error; versions never change, so a
 * journal entry or a scan keeps pointing at the rules it was judged by. An edit saved in another tab is not
 * overwritten: autosave stops and says so.
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Eye, History, Save, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorPanel } from '@/components/common/error-panel';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import { Textarea } from '@/components/ui/textarea';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import { DbError, dbErrorMessage, toDbError } from '@/db/errors';
import type { PlaybookRecord, PlaybookVersionRecord } from '@/db/records';
import { PLAYBOOK_CONFLICT } from '@/db/repositories';
import { blankDefinition, diffDefinitions, withChecklist } from '@/engines/playbook/definition';
import { tidyDefinition } from '@/engines/playbook/exchange';
import type {
  FeatureGroup,
  PlaybookDefinition,
  PlaybookSection,
  RuleSection,
  ValidationIssue,
} from '@/engines/playbook/types';
import { hasErrors, validatePlaybook } from '@/engines/playbook/validate';
import { debounce, type Debounced } from '@/lib/debounce';
import { cn } from '@/lib/cn';
import { useJournalEntries, usePlaybookProfile, usePlaybookRecord, usePlaybookVersions } from '../hooks/use-playbooks';
import { createPlaybook, discardDraft, saveVersion, VersionBlocked } from '../lib/storage';
import type { PlaybooksPageData } from '../types';
import { ChecklistEditor, ExamplesEditor, ValidationPanel, VersionHistory } from './builder-panels';
import {
  BuilderSection,
  EntryFields,
  ManagementFields,
  MetaFields,
  RiskFields,
  SectionIssues,
  TargetsFields,
} from './builder-sections';
import { RuleTreeEditor } from './rule-tree-editor';

/** The draft autosaves this long after the last edit (Blueprint §7 playbookDraft). */
export const AUTOSAVE_MS = 1000;

interface RuleSectionConfig {
  section: Exclude<RuleSection, 'entry'>;
  title: string;
  description: string;
  groups: readonly FeatureGroup[];
  empty: string;
}

const RULE_SECTIONS_BEFORE_ENTRY: RuleSectionConfig[] = [
  {
    section: 'context',
    title: 'Context',
    description:
      'The picture the setup needs before anything happens: the daily bias, the market’s condition, a real draw.',
    groups: ['context', 'setup'],
    empty: 'No context rule: any picture qualifies.',
  },
  {
    section: 'time',
    title: 'Time',
    description:
      'When the setup may trade: the days, the session windows of the take and the entry, the distance from news.',
    groups: ['time'],
    empty: 'No time rule: any hour qualifies.',
  },
  {
    section: 'liquidity',
    title: 'Liquidity',
    description: 'The pool that must be taken first, and how: its class, tier, type and side, its score, how recent.',
    groups: ['liquidity'],
    empty: 'No liquidity rule: any take qualifies.',
  },
  {
    section: 'trigger',
    title: 'Trigger',
    description: 'What confirms the turn after the take: the break of structure, its strength, a divergence.',
    groups: ['structure'],
    empty: 'No trigger rule: no confirmation is needed.',
  },
];

const INVALIDATION: RuleSectionConfig = {
  section: 'invalidation',
  title: 'Invalidation',
  description: 'Any of these cancels the setup, even when every other rule holds.',
  groups: ['liquidity', 'structure', 'time', 'context'],
  empty: 'Nothing cancels the setup once its rules hold.',
};

const NAV: [PlaybookSection | 'checks' | 'versions', string][] = [
  ['meta', 'About'],
  ['context', 'Context'],
  ['time', 'Time'],
  ['liquidity', 'Liquidity'],
  ['trigger', 'Trigger'],
  ['entry', 'Entry'],
  ['risk', 'Risk'],
  ['targets', 'Targets'],
  ['management', 'Management'],
  ['invalidation', 'Invalidation'],
  ['checklist', 'Checklist'],
  ['examples', 'Examples'],
  ['checks', 'Checks'],
  ['versions', 'Versions'],
];

export function PlaybookBuilderRoute({ data }: { data: PlaybooksPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  if (!id)
    return (
      <EmptyState
        icon="playbooks"
        page
        title="No playbook chosen"
        description="Open a playbook from your list, or start a new one."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  if (id === 'new')
    return <PlaybookCreator key={params.get('template') ?? ''} template={params.get('template')} data={data} />;
  return <BuilderLoader key={id} id={id} data={data} />;
}

/** "?id=new" (with a template or not): creates the playbook, then opens it in place of this address. */
function PlaybookCreator({ template, data }: { template: string | null; data: PlaybooksPageData }) {
  const router = useRouter();
  const profile = usePlaybookProfile();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const chosen = template ? data.templates.find((item) => item.id === template) : undefined;

  useEffect(() => {
    if (profile.status !== 'ready' || !profile.profileId || startedRef.current) return;
    if (template && !chosen) return;
    // Once per visit: Strict Mode runs effects twice in development, and a second playbook must not be created.
    startedRef.current = true;
    const titles = new Map(data.concepts.map((concept) => [concept.id, concept.title]));
    createPlaybook(
      profile.profileId,
      chosen ? { template: chosen, conceptTitle: (id) => titles.get(id) ?? id } : { name: 'New playbook' },
    )
      .then((record) => router.replace(href('playbookEdit', undefined, { id: record.id })))
      .catch((cause: unknown) => setError(dbErrorMessage(toDbError(cause).code)));
  }, [profile.status, profile.profileId, template, chosen, data.concepts, router]);

  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="playbooks"
        title="Create a profile to build playbooks"
        description="Playbooks are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (template && !chosen)
    return (
      <EmptyState
        icon="playbooks"
        title="That template is not in the library"
        description="It may have been renamed. Choose one from the templates."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  if (error) return <ErrorPanel title="The playbook could not be created" message={error} onRetry={null} />;
  return <BuilderSkeleton />;
}

function BuilderSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

type Loaded =
  | { status: 'loading' }
  | { status: 'ready'; record: PlaybookRecord; definition: PlaybookDefinition }
  | { status: 'error'; message: string };

function BuilderLoader({ id, data }: { id: string; data: PlaybooksPageData }) {
  const profile = usePlaybookProfile();
  const live = usePlaybookRecord(id, profile.profileId);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);

  // The definition is read once, when the record first arrives: afterwards the builder holds it.
  const ready = loaded.status === 'ready';
  useEffect(() => {
    if (ready || !live) return;
    let cancelled = false;
    void (async () => {
      try {
        const current =
          live.draft ??
          (live.currentVersionId
            ? (await getRepositories().playbooks.version(live.currentVersionId))?.definition
            : null) ??
          blankDefinition(live.name);
        const definition = tidyDefinition(current, (conceptId) => titles.get(conceptId) ?? conceptId);
        if (!cancelled) setLoaded({ status: 'ready', record: live, definition });
      } catch (cause) {
        if (!cancelled) setLoaded({ status: 'error', message: dbErrorMessage(toDbError(cause).code) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [live, ready, titles, attempt]);

  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="playbooks"
        title="Create a profile to build playbooks"
        description="Playbooks are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (live === null && loaded.status !== 'ready')
    return (
      <EmptyState
        icon="playbooks"
        page
        title="This playbook is not in your list"
        description="It may have been deleted, or it belongs to another profile."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  if (loaded.status === 'error')
    return (
      <ErrorPanel
        title="The playbook could not be opened"
        message={loaded.message}
        onRetry={() => {
          setLoaded({ status: 'loading' });
          setAttempt((value) => value + 1);
        }}
      />
    );
  if (loaded.status !== 'ready' || !profile.profileId) return <BuilderSkeleton />;
  return (
    <PlaybookBuilder
      record={loaded.record}
      initial={loaded.definition}
      live={live}
      data={data}
      profileId={profile.profileId}
      timeZone={profile.timeZone}
    />
  );
}

type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict';

interface BuilderProps {
  record: PlaybookRecord;
  initial: PlaybookDefinition;
  /** The stored record as it changes (undefined while reloading, null once deleted). */
  live: PlaybookRecord | null | undefined;
  data: PlaybooksPageData;
  profileId: string;
  timeZone: string;
}

function PlaybookBuilder({ record, initial, live, data, profileId, timeZone }: BuilderProps) {
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);
  const conceptTitle = useCallback((id: string) => titles.get(id) ?? id, [titles]);
  const versions = usePlaybookVersions(record.id);
  const entries = useJournalEntries(profileId);

  const [definition, setDefinition] = useState(initial);
  const definitionRef = useRef(initial);
  const [stored, setStored] = useState(record);
  const storedRef = useRef(record);
  const [save, setSave] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const pendingRef = useRef<PlaybookDefinition | null>(null);
  const inflightRef = useRef<Promise<PlaybookRecord | null> | null>(null);
  const blockedRef = useRef(false);
  const autosaveRef = useRef<Debounced<[]> | null>(null);

  const keep = useCallback((next: PlaybookRecord) => {
    storedRef.current = next;
    setStored(next);
  }, []);

  /** Writes the latest pending draft; one write at a time, each against the revision the last one returned. */
  const persist = useCallback(async (): Promise<PlaybookRecord | null> => {
    while (inflightRef.current) await inflightRef.current;
    const draft = pendingRef.current;
    if (!draft || blockedRef.current) return null;
    pendingRef.current = null;
    setSave('saving');
    const run = (async () => {
      try {
        const saved = await getRepositories().playbooks.saveDraft(record.id, draft, storedRef.current.rev);
        keep(saved);
        setSaveError(null);
        setSave(pendingRef.current ? 'pending' : 'saved');
        return saved;
      } catch (cause) {
        const failure = toDbError(cause);
        if (failure instanceof DbError && failure.code === 'constraint' && failure.message === PLAYBOOK_CONFLICT) {
          blockedRef.current = true;
          setSave('conflict');
        } else {
          pendingRef.current ??= draft;
          setSaveError(dbErrorMessage(failure.code));
          setSave('error');
        }
        return null;
      }
    })();
    inflightRef.current = run;
    try {
      return await run;
    } finally {
      inflightRef.current = null;
    }
  }, [record.id, keep]);

  // The debounced save lives in an effect: leaving the page (or hiding the tab) saves at once rather than dropping
  // the last second of edits.
  useEffect(() => {
    const autosave = debounce(() => void persist(), AUTOSAVE_MS);
    autosaveRef.current = autosave;
    const flush = () => {
      if (document.visibilityState === 'hidden') autosave.flush();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!pendingRef.current && !inflightRef.current) return;
      autosave.flush();
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('beforeunload', warn);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('beforeunload', warn);
      autosave.flush();
      if (autosaveRef.current === autosave) autosaveRef.current = null;
    };
  }, [persist]);

  const change = useCallback(
    (edit: (current: PlaybookDefinition) => PlaybookDefinition) => {
      const next = withChecklist(edit(definitionRef.current), conceptTitle);
      definitionRef.current = next;
      setDefinition(next);
      if (blockedRef.current) return;
      pendingRef.current = next;
      setSave('pending');
      if (autosaveRef.current) autosaveRef.current();
      else void persist();
    },
    [persist, conceptTitle],
  );

  /** Saves whatever is pending now and returns the stored record. */
  const flushNow = useCallback(async () => {
    autosaveRef.current?.cancel();
    await persist();
    return storedRef.current;
  }, [persist]);

  // Checks run on the deferred definition, so typing stays smooth on a long playbook.
  const deferred = useDeferredValue(definition);
  const issues = useMemo(() => validatePlaybook(deferred), [deferred]);
  const issuesOf = (section: PlaybookSection) => issues.filter((issue) => issue.section === section);
  const errorCount = issues.filter((issue) => issue.severity === 'error').length;

  const currentVersion = versions?.find((version) => version.id === stored.currentVersionId) ?? null;
  const changes = useMemo(
    () => (currentVersion ? diffDefinitions(currentVersion.definition, definition, conceptTitle) : []),
    [currentVersion, definition, conceptTitle],
  );
  const hasDraft = stored.draft !== null || save === 'pending' || save === 'saving';
  const unchanged = currentVersion !== null && changes.length === 0;
  const changedElsewhere = save !== 'saving' && save !== 'conflict' && live !== undefined && live?.rev !== stored.rev;

  const [versionOpen, setVersionOpen] = useState(false);
  const [restoring, setRestoring] = useState<PlaybookVersionRecord | null>(null);

  const restore = (version: PlaybookVersionRecord) => {
    change(() => tidyDefinition(version.definition, conceptTitle));
    toast.success(`Version ${version.version} is back in the draft`, {
      description: 'Save a version to make it the current one.',
    });
  };

  const discard = async () => {
    autosaveRef.current?.cancel();
    pendingRef.current = null;
    while (inflightRef.current) await inflightRef.current;
    try {
      const next = await discardDraft(storedRef.current);
      keep(next);
      const version = next.currentVersionId
        ? await getRepositories().playbooks.version(next.currentVersionId)
        : undefined;
      if (version) {
        const restored = tidyDefinition(version.definition, conceptTitle);
        definitionRef.current = restored;
        setDefinition(restored);
      }
      setSave('idle');
      toast.success('The unsaved changes were discarded');
    } catch (cause) {
      const failure = toDbError(cause);
      if (failure.code === 'constraint' && failure.message === PLAYBOOK_CONFLICT) {
        blockedRef.current = true;
        setSave('conflict');
      } else toast.error(dbErrorMessage(failure.code));
    }
  };

  const status =
    save === 'saving'
      ? 'Saving the draft…'
      : save === 'pending'
        ? 'Unsaved edits'
        : save === 'error'
          ? `Not saved: ${saveError ?? 'the draft could not be stored'}`
          : save === 'conflict'
            ? 'Not saved: changed in another tab'
            : hasDraft
              ? stored.currentVersion > 0
                ? `Draft saved · changes since version ${stored.currentVersion}`
                : 'Draft saved · no version yet'
              : stored.currentVersion > 0
                ? `Version ${stored.currentVersion}, no changes`
                : 'Draft';

  const ruleSection = (config: RuleSectionConfig) => (
    <BuilderSection
      key={config.section}
      id={config.section}
      title={config.title}
      description={config.description}
      issues={issuesOf(config.section)}
    >
      <RuleTreeEditor
        label={config.title}
        section={config.section}
        tree={definition[config.section]}
        onChange={(tree) => change((current) => ({ ...current, [config.section]: tree }))}
        groups={config.groups}
        concepts={data.concepts}
        issues={issues}
        emptyText={config.empty}
      />
      <SectionIssues issues={issuesOf(config.section).filter((issue) => !issue.path.includes('/'))} />
    </BuilderSection>
  );

  return (
    <div className="flex flex-col gap-6 pb-24">
      <PageHeader
        icon="playbooks"
        eyebrow={
          stored.status === 'archived'
            ? 'Archived playbook'
            : stored.currentVersion > 0
              ? `Playbook · version ${stored.currentVersion}`
              : 'New playbook'
        }
        title={definition.meta.name.trim() || 'Untitled playbook'}
        description="Rules from the feature registry, a checklist written from them, and the risk, targets and management of the trade."
        actions={
          <>
            {stored.currentVersion > 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href={href('playbookView', undefined, { id: stored.id })}>
                  <Eye aria-hidden />
                  Playbook page
                </Link>
              </Button>
            )}
            {hasDraft && stored.currentVersion > 0 && (
              <ConfirmDialog
                title="Discard the unsaved changes?"
                description={`The draft goes back to version ${stored.currentVersion}. This cannot be undone.`}
                confirmLabel="Discard changes"
                destructive
                requireTyping={null}
                onConfirm={discard}
                trigger={
                  <Button type="button" variant="outline" size="sm">
                    <Undo2 aria-hidden />
                    Discard changes
                  </Button>
                }
              />
            )}
          </>
        }
      />

      <nav aria-label="Sections of the playbook" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {NAV.map(([anchor, label]) => {
          const count =
            anchor === 'checks' || anchor === 'versions'
              ? 0
              : issues.filter((issue) => issue.section === anchor && issue.severity === 'error').length;
          return (
            <a
              key={anchor}
              href={`#section-${anchor}`}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-xs hover:bg-accent',
                count > 0 && 'border-destructive/60 text-destructive',
              )}
            >
              {label}
              {count > 0 && (
                <span className="sr-only">
                  {' '}
                  ({count} {count === 1 ? 'error' : 'errors'})
                </span>
              )}
            </a>
          );
        })}
      </nav>

      {(save === 'conflict' || changedElsewhere) && (
        <Alert variant="destructive">
          <AlertTitle>{live === null ? 'Deleted in another tab' : 'Changed in another tab'}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            {live === null
              ? 'This playbook was deleted somewhere else, so nothing here is saved any more.'
              : 'This playbook was saved somewhere else after you opened it. Edits here are no longer saved, so they do not overwrite that.'}
            {live !== null && (
              <span>
                <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>
                  Open the latest
                </Button>
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}
      {stored.status === 'archived' && (
        <Alert>
          <AlertTitle>Archived</AlertTitle>
          <AlertDescription>
            Archived playbooks are left out of the simulator and the journal’s choices. Restore it from its page.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <BuilderSection
            id="meta"
            title="About"
            description="What the playbook is called, what it trades and the library setups it is built on."
            issues={issuesOf('meta')}
          >
            <MetaFields
              definition={definition}
              concepts={data.concepts}
              onChange={(meta) => change((current) => ({ ...current, meta }))}
            />
            <SectionIssues issues={issuesOf('meta')} />
          </BuilderSection>

          {RULE_SECTIONS_BEFORE_ENTRY.map(ruleSection)}

          <BuilderSection
            id="entry"
            title="Entry"
            description="How you get in: the model that places the order, and anything the entry itself must meet."
            issues={issuesOf('entry')}
          >
            <div className="flex flex-col gap-5">
              <EntryFields
                definition={definition}
                onChange={(entry) => change((current) => ({ ...current, entry: { ...current.entry, ...entry } }))}
              />
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">The entry must meet</h3>
                <RuleTreeEditor
                  label="Entry"
                  section="entry"
                  tree={definition.entry.rule}
                  onChange={(rule) => change((current) => ({ ...current, entry: { ...current.entry, rule } }))}
                  groups={['entry', 'risk']}
                  concepts={data.concepts}
                  issues={issues}
                  emptyText="No entry rule: the model’s level is enough."
                />
              </div>
            </div>
            <SectionIssues issues={issuesOf('entry').filter((issue) => !issue.path.includes('/'))} />
          </BuilderSection>

          <BuilderSection
            id="risk"
            title="Risk"
            description="The stop, the size, the reward a trade must offer and how many trades a day. The minimum reward and the daily limit act as rules."
            issues={issuesOf('risk')}
          >
            <RiskFields risk={definition.risk} onChange={(risk) => change((current) => ({ ...current, risk }))} />
            <SectionIssues issues={issuesOf('risk')} />
          </BuilderSection>

          <BuilderSection
            id="targets"
            title="Targets"
            description="Where the trade takes profit, nearest first. The last target closes what is left."
            issues={issuesOf('targets')}
          >
            <TargetsFields
              targets={definition.targets}
              onChange={(targets) => change((current) => ({ ...current, targets }))}
            />
            <SectionIssues issues={issuesOf('targets')} />
          </BuilderSection>

          <BuilderSection
            id="management"
            title="Management"
            description="What happens once the trade runs: the stop to break-even, partial exits, a trailing stop, a time limit."
            issues={issuesOf('management')}
          >
            <ManagementFields
              rules={definition.management}
              onChange={(management) => change((current) => ({ ...current, management }))}
            />
            <SectionIssues issues={issuesOf('management')} />
          </BuilderSection>

          {ruleSection(INVALIDATION)}

          <BuilderSection
            id="checklist"
            title="Checklist"
            description="What you tick before each trade: an item for each rule, written as the rules change, and your own items after them. The simulator’s ticket and the journal use it."
            issues={issuesOf('checklist')}
          >
            <ChecklistEditor
              items={definition.checklist}
              onChange={(checklist) => change((current) => ({ ...current, checklist }))}
            />
          </BuilderSection>

          <BuilderSection
            id="examples"
            title="Examples"
            description="Markets and trades that show the setup: from the library’s example charts, a scan, or your journal."
            issues={issuesOf('examples')}
          >
            <ExamplesEditor
              examples={definition.examples}
              onChange={(examples) => change((current) => ({ ...current, examples }))}
              conceptTitle={conceptTitle}
              entries={entries ?? []}
              timeZone={timeZone}
            />
          </BuilderSection>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start" aria-label="Checks and versions">
          <div id="section-checks" className="scroll-mt-24">
            <ValidationPanel issues={issues} />
          </div>
          <section
            id="section-versions"
            aria-labelledby="versions-title"
            className="flex scroll-mt-24 flex-col gap-3 rounded-xl border bg-card p-4"
          >
            <h2 id="versions-title" className="flex items-center gap-2 text-sm font-semibold">
              <History aria-hidden className="size-4" />
              Versions
            </h2>
            {versions === undefined ? (
              <Skeleton className="h-16 w-full" />
            ) : (
              <VersionHistory
                versions={versions}
                playbookId={stored.id}
                current={stored.currentVersion}
                timeZone={timeZone}
                onRestore={setRestoring}
              />
            )}
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={restoring !== null}
        onOpenChange={(open) => !open && setRestoring(null)}
        title={`Restore version ${restoring?.version ?? ''} into the draft?`}
        description="The draft’s edits are replaced by that version’s rules. Nothing changes until you save a version."
        confirmLabel="Restore"
        destructive={false}
        requireTyping={null}
        onConfirm={() => {
          if (restoring) restore(restoring);
          setRestoring(null);
        }}
      />

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0">
        <span
          className={cn(
            'mr-auto text-xs',
            save === 'error' || save === 'conflict' ? 'text-destructive' : 'text-muted-foreground',
          )}
          aria-live="polite"
        >
          {status}
          {errorCount > 0 && (
            <>
              {' · '}
              <a href="#section-checks" className="text-destructive underline-offset-4 hover:underline">
                {errorCount} {errorCount === 1 ? 'error' : 'errors'}
              </a>
            </>
          )}
        </span>
        {save === 'error' && (
          <Button type="button" variant="outline" size="sm" onClick={() => void persist()}>
            Try again
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link
            href={stored.currentVersion > 0 ? href('playbookView', undefined, { id: stored.id }) : href('playbooks')}
          >
            Done
          </Link>
        </Button>
        <Button
          type="button"
          disabled={save === 'conflict' || changedElsewhere || !hasDraft || unchanged}
          onClick={() => setVersionOpen(true)}
        >
          <Save aria-hidden />
          Save version {stored.currentVersion + 1}
        </Button>
      </div>

      <SaveVersionDialog
        open={versionOpen}
        onOpenChange={setVersionOpen}
        next={stored.currentVersion + 1}
        changes={currentVersion ? changes : ['First version.']}
        issues={issues}
        onSave={async (changelog) => {
          const latest = await flushNow();
          if (blockedRef.current) return false;
          try {
            const saved = await saveVersion(latest, changelog);
            keep(saved.playbook);
            setSave('idle');
            toast.success(`Version ${saved.version.version} saved`, {
              description: 'The journal, the simulator and scans can use it now.',
            });
            return true;
          } catch (cause) {
            if (cause instanceof VersionBlocked) toast.error(cause.message);
            else {
              const failure = toDbError(cause);
              if (failure.code === 'constraint' && failure.message === PLAYBOOK_CONFLICT) {
                blockedRef.current = true;
                setSave('conflict');
              } else toast.error(dbErrorMessage(failure.code));
            }
            return false;
          }
        }}
      />
    </div>
  );
}

function SaveVersionDialog({
  open,
  onOpenChange,
  next,
  changes,
  issues,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  next: number;
  changes: readonly string[];
  issues: readonly ValidationIssue[];
  onSave: (changelog: string) => Promise<boolean>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save version {next}</DialogTitle>
          <DialogDescription>
            A version never changes once saved: journal entries, simulator trades and scans keep pointing at it.
          </DialogDescription>
        </DialogHeader>
        {/* The content mounts on each opening, so the changelog starts from the changes made since. */}
        <SaveVersionForm
          next={next}
          changes={changes}
          issues={issues}
          onSave={onSave}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function SaveVersionForm({
  next,
  changes,
  issues,
  onSave,
  onClose,
}: {
  next: number;
  changes: readonly string[];
  issues: readonly ValidationIssue[];
  onSave: (changelog: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [changelog, setChangelog] = useState(() => changes.join('\n'));
  const [saving, setSaving] = useState(false);
  const blocked = hasErrors(issues);
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  return (
    <>
      {blocked ? (
        <Alert variant="destructive">
          <AlertTitle>Fix the errors first</AlertTitle>
          <AlertDescription>
            {issues.filter((issue) => issue.severity === 'error').length} errors stop the playbook being saved as a
            version. The list under Checks says where they are.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="version-changelog">What changed</Label>
            <Textarea
              id="version-changelog"
              rows={6}
              maxLength={2000}
              value={changelog}
              onChange={(event) => setChangelog(event.target.value)}
            />
          </div>
          {warnings.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'} remain; they do not stop the save.
            </p>
          )}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          disabled={blocked || saving}
          onClick={async () => {
            setSaving(true);
            const ok = await onSave(changelog);
            setSaving(false);
            if (ok) onClose();
          }}
        >
          <Save aria-hidden />
          {saving ? 'Saving…' : `Save version ${next}`}
        </Button>
      </DialogFooter>
    </>
  );
}
