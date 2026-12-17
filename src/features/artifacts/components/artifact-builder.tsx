'use client';

/**
 * The artifact builder: a template's settings (details, concepts, parts, period, playbook, quiz, cards, package and
 * look), Generate, and the generated artifact's preview and exports. Every generation is saved to the library (a new
 * artifact, or the next revision of the one being changed).
 */

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { CircleAlert, FileStack, RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { ArtifactRecord } from '@/db/records';
import { isTemplateId, TEMPLATES, type ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { TEMPLATE_TEXT } from '@/engines/artifacts/catalog-text';
import { defaultConcepts } from '@/engines/artifacts/concept-sets';
import {
  defaultSettings,
  normalizeSettings,
  type ArtifactSettings,
  type PeriodKind,
} from '@/engines/artifacts/settings';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { useArtifactProfile, type ArtifactProfile } from '../hooks/use-artifact-profile';
import { pickerConcepts } from '../lib/concepts';
import type { ArtifactsPageData } from '../types';
import { ArtifactPreview } from './artifact-preview';
import {
  CardOptions,
  ConceptPicker,
  Fieldset,
  LookOptions,
  PackageOptions,
  PartsPicker,
  PeriodPicker,
  PlaybookPicker,
  QuizOptions,
  SourceBadge,
} from './builder-sections';
import { ExportPanel } from './export-panel';

const REVIEW_KINDS: Record<string, readonly PeriodKind[]> = {
  'weekly-review': ['week'],
  'monthly-review': ['month'],
};
const PERIOD_KINDS: readonly PeriodKind[] = ['all', 'days', 'week', 'month', 'range'];

interface Existing {
  record: ArtifactRecord;
  document: ArtifactDocument;
}

function initialSettings(
  templateId: ArtifactTemplateId,
  profile: ArtifactProfile,
  now: number,
  concepts: string | null,
): ArtifactSettings {
  const available = new Set(pickerConcepts().map((concept) => concept.id));
  const preselected = concepts
    ? concepts
        .split(',')
        .map((id) => id.trim())
        .filter((id) => available.has(id))
    : [];
  return defaultSettings(templateId, {
    now,
    zone: profile.zone,
    author: profile.author,
    conceptIds: preselected.length > 0 ? preselected : defaultConcepts(templateId, available),
  });
}

/** Reads the address (a template, or an artifact to change) and mounts the form for it. */
export function ArtifactBuilder({ data }: { data: ArtifactsPageData }) {
  const params = useSearchParams();
  const profile = useArtifactProfile();
  const id = params.get('id');
  const template = params.get('template');
  const concepts = params.get('concepts');
  const existing = useLiveQuery(async (): Promise<Existing | null> => {
    if (!id) return null;
    const repos = getRepositories();
    const record = await repos.artifacts.get(id);
    if (!record) return null;
    const revision = await repos.artifacts.document(id, record.revision);
    return revision ? { record, document: revision.document } : null;
  }, [id]);
  const [now] = useState(() => Date.now());

  if (profile.status === 'loading' || (id && existing === undefined))
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (id && !existing)
    return (
      <EmptyState
        icon="artifacts"
        title="Artifact not found"
        description="It may have been deleted, or it belongs to another profile."
        action={{ label: 'Open the library', href: href('artifactLibrary') }}
      />
    );
  const templateId: ArtifactTemplateId | null = existing
    ? existing.record.templateId
    : template && isTemplateId(template)
      ? template
      : null;
  if (!templateId)
    return (
      <EmptyState
        icon="templates"
        title="Choose a template"
        description="Every artifact starts from one of the 31 templates."
        action={{ label: 'Browse templates', href: href('artifactTemplates') }}
      />
    );
  // Remount when the address changes to another template or artifact.
  return (
    <BuilderForm
      key={`${templateId}|${existing?.record.id ?? ''}|${concepts ?? ''}`}
      templateId={templateId}
      data={data}
      profile={profile}
      existing={existing ?? null}
      now={now}
      concepts={concepts}
    />
  );
}

function BuilderForm({
  templateId,
  data,
  profile,
  existing,
  now,
  concepts,
}: {
  templateId: ArtifactTemplateId;
  data: ArtifactsPageData;
  profile: ArtifactProfile;
  existing: Existing | null;
  now: number;
  concepts: string | null;
}) {
  const template = { ...TEMPLATES[templateId], ...TEMPLATE_TEXT[templateId] };
  const [defaults] = useState(() => initialSettings(templateId, profile, now, null));
  const [settings, setSettings] = useState<ArtifactSettings>(() =>
    existing
      ? normalizeSettings(templateId, existing.record.settings, defaults)
      : initialSettings(templateId, profile, now, concepts),
  );
  const [current, setCurrent] = useState<Existing | null>(existing);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const playbooks = useLiveQuery(
    () =>
      profile.profileId && template.controls.includes('playbook')
        ? getRepositories().playbooks.listAll(profile.profileId)
        : Promise.resolve([]),
    [profile.profileId, templateId],
  );
  const update = (patch: Partial<ArtifactSettings>) => setSettings((previous) => ({ ...previous, ...patch }));
  const controls = new Set(template.controls);
  const needsProfile = template.source !== 'academy';
  const conceptsMissing = controls.has('concepts') && settings.conceptIds.length === 0;

  async function generate() {
    if (!profile.profileId) {
      setError('Create a profile first: artifacts are saved to your profile’s library.');
      return;
    }
    setError(null);
    setStep('Loading the generator');
    try {
      const [{ generateDocument }, { saveGenerated }] = await Promise.all([
        import('../lib/generate'),
        import('../lib/storage'),
      ]);
      const at = Date.now();
      const document = await generateDocument({
        templateId,
        settings,
        data,
        profileId: profile.profileId,
        profile: { now: at, zone: profile.zone, author: profile.author, goalMinutes: profile.goalMinutes },
        onStep: setStep,
      });
      setStep('Saving to your library');
      const record = await saveGenerated({
        profileId: profile.profileId,
        existing: current?.record ?? null,
        templateId,
        settings,
        document,
        note: current ? 'Regenerated' : 'Generated',
        now: at,
      });
      setCurrent({ record, document });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setStep(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{template.label}</CardTitle>
            <SourceBadge source={template.source} />
          </div>
          <CardDescription>{template.description}</CardDescription>
        </CardHeader>
      </Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void generate();
        }}
        aria-label={`${template.label} settings`}
      >
        <Fieldset legend="Details" description="Leave the title empty to use the template’s.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={settings.title}
                placeholder={template.title}
                maxLength={160}
                onChange={(event) => update({ title: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="subtitle">Subtitle</Label>
              <Input
                id="subtitle"
                value={settings.subtitle}
                placeholder={template.subtitle}
                maxLength={240}
                onChange={(event) => update({ subtitle: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="author">Prepared for</Label>
              <Input
                id="author"
                value={settings.author}
                maxLength={80}
                onChange={(event) => update({ author: event.target.value })}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="intro">Introduction (optional, Markdown)</Label>
            <Textarea
              id="intro"
              value={settings.intro}
              rows={3}
              maxLength={20_000}
              placeholder="A note printed first: why you made this, what to focus on."
              onChange={(event) => update({ intro: event.target.value })}
            />
          </div>
        </Fieldset>
        {controls.has('concepts') ? (
          <Fieldset
            legend="Concepts"
            description="Each concept is a chapter, in this order. Add any concept from any library."
          >
            <ConceptPicker
              concepts={pickerConcepts()}
              selected={settings.conceptIds}
              defaults={defaults.conceptIds}
              onChange={(conceptIds) => update({ conceptIds })}
            />
          </Fieldset>
        ) : null}
        {controls.has('parts') ? (
          <Fieldset legend="Parts of each concept">
            <PartsPicker settings={settings} update={update} />
          </Fieldset>
        ) : null}
        {controls.has('period') ? (
          <Fieldset legend="Period">
            <PeriodPicker
              settings={settings}
              update={update}
              now={now}
              zone={profile.zone}
              kinds={REVIEW_KINDS[templateId] ?? PERIOD_KINDS}
            />
          </Fieldset>
        ) : null}
        {controls.has('playbook') ? (
          <Fieldset legend="Playbook">
            <PlaybookPicker
              settings={settings}
              update={update}
              playbooks={playbooks}
              allowAll={templateId === 'journal-report'}
            />
          </Fieldset>
        ) : null}
        {controls.has('quiz') || (controls.has('parts') && settings.parts.includes('questions')) ? (
          <Fieldset legend="Questions">
            <QuizOptions settings={settings} update={update} />
          </Fieldset>
        ) : null}
        {controls.has('cards') ? (
          <Fieldset legend="Flashcards">
            <CardOptions settings={settings} update={update} />
          </Fieldset>
        ) : null}
        {controls.has('package') ? (
          <Fieldset legend="What goes in the package">
            <PackageOptions settings={settings} update={update} />
          </Fieldset>
        ) : null}
        {controls.has('checklist') ? (
          <Fieldset legend="My playbooks">
            <div className="flex items-center gap-2">
              <Checkbox
                id="include-playbooks"
                checked={settings.includePlaybooks}
                onCheckedChange={(checked) => update({ includePlaybooks: checked === true })}
              />
              <Label htmlFor="include-playbooks" className="font-normal">
                Add the checklists of my own playbooks
              </Label>
            </div>
          </Fieldset>
        ) : null}
        <Fieldset legend="Look">
          <LookOptions settings={settings} update={update} />
        </Fieldset>
        {error ? (
          <Alert variant="destructive">
            <CircleAlert className="size-4" aria-hidden />
            <AlertTitle>Could not generate</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {needsProfile && !profile.profileId ? (
          <p className="text-sm text-muted-foreground">This template reads your records: create a profile first.</p>
        ) : null}
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 shadow-sm backdrop-blur md:bottom-4">
          <Button
            type="submit"
            disabled={step !== null || conceptsMissing || !profile.profileId}
            data-testid="generate-artifact"
          >
            {current ? <RefreshCw className="size-4" aria-hidden /> : <FileStack className="size-4" aria-hidden />}
            {step ?? (current ? 'Regenerate' : 'Generate')}
          </Button>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {conceptsMissing
              ? 'Choose at least one concept.'
              : current
                ? `Saved as revision ${current.record.revision}. Regenerating saves a new revision.`
                : 'Generating saves the artifact to your library.'}
          </p>
        </div>
      </form>
      {current ? (
        <section aria-label="Generated artifact" className="flex flex-col gap-4" data-testid="generated-artifact">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{current.record.title}</CardTitle>
              <CardDescription>
                Revision {current.record.revision} · {current.record.stats.sections} sections ·{' '}
                {current.record.stats.words.toLocaleString('en-US')} words ·{' '}
                <Link
                  className="text-primary hover:underline"
                  href={href('artifactView', undefined, { id: current.record.id })}
                >
                  Open in the library
                </Link>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ExportPanel
                record={current.record}
                document={current.document}
                revision={current.record.revision}
                render={current.record.settings.render}
              />
            </CardContent>
          </Card>
          <ArtifactPreview document={current.document} render={current.record.settings.render} />
        </section>
      ) : null}
    </div>
  );
}
