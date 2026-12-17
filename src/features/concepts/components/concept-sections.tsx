/**
 * Server-rendered sections of the concept pages. Each takes the compiled concept bundle and renders
 * one part of the Blueprint §5 concept page tree; the interactive parts are client islands.
 */

import Link from 'next/link';
import { ArrowRight, Clock, FileDown, OctagonAlert } from 'lucide-react';
import { ContentBlocks, InlineContent } from '@/components/content/content-blocks';
import { ClassificationBadge, GradeBadge } from '@/components/domain/chips';
import { PageHeader } from '@/components/common/page-header';
import { ConceptTabs } from '@/components/layout/concept-tabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/feedback';
import {
  ARCHETYPE_LABELS,
  CLASS_LABELS,
  CONDITION_LABELS,
  DOMAIN_LABELS,
  FAMILY_LABELS,
  INTENT_DESCRIPTIONS,
  INTENT_LABELS,
  MTF_RELATIONSHIP_LABELS,
  MTF_ROLE_LABELS,
  TIER_LABELS,
} from '@/config/labels';
import { href } from '@/config/route-utils';
import { LIBRARY_INDEX_ROUTES, type ConceptTab } from '@/config/routes';
import type { CompiledConceptBundle, ConceptCard } from '@/content-runtime/library-types';
import {
  EXAMPLE_ARCHETYPES,
  MARKET_CONDITIONS,
  MTF_RELATIONSHIPS,
  TIMEFRAME_IDS,
  TIMEFRAMES,
  libraryOfFamily,
  type ReliabilityTier,
} from '@/engines/core';
import { LIBRARY_GUIDE_TEMPLATES } from '@/engines/artifacts/catalog';
import type { EvidenceBinding } from '@/engines/evidence';
import type { GradingRubric } from '@/engines/grading';
import { windowLabels } from '@/engines/scenario/session-clock';
import { cn } from '@/lib/cn';

export const TIER_STYLES: Record<ReliabilityTier, string> = {
  low: 'border-bear/40 bg-bear/10 text-bear',
  moderate: 'border-warning/40 bg-warning/10 text-warning',
  high: 'border-bull/40 bg-bull/10 text-bull',
};

export function TierBadge({ tier, className }: { tier: ReliabilityTier; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium',
        TIER_STYLES[tier],
        className,
      )}
    >
      {TIER_LABELS[tier]}
    </span>
  );
}

export function DifficultyDots({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={`Difficulty ${value} of 5`}>
      <span className="sr-only">Difficulty {value} of 5</span>
      {[1, 2, 3, 4, 5].map((dot) => (
        <span
          key={dot}
          aria-hidden
          className={cn('size-1.5 rounded-full', dot <= value ? 'bg-primary' : 'bg-muted-foreground/25')}
        />
      ))}
    </span>
  );
}

export function ConceptHeader({ bundle, active }: { bundle: CompiledConceptBundle; active: ConceptTab | null }) {
  const { concept } = bundle;
  const classification = concept.classification;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={concept.title}
        eyebrow={
          <Link
            href={href(LIBRARY_INDEX_ROUTES[libraryOfFamily(concept.family) ?? 'liquidity'])}
            className="hover:text-foreground"
          >
            {FAMILY_LABELS[concept.family]}
          </Link>
        }
        description={concept.summary}
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <ClassificationBadge value={classification.primary} size="md" />
        {classification.hybridSequence && (
          <span className="text-xs">{classification.hybridSequence.map((item) => CLASS_LABELS[item]).join(' → ')}</span>
        )}
        <Badge variant="outline">{INTENT_LABELS[classification.intent]}</Badge>
        <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1">
          <DifficultyDots value={concept.difficulty} />
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden /> {concept.estimatedMinutes} min
        </span>
        {concept.aliases.length > 0 && <span>Also called {concept.aliases.join(', ')}</span>}
        <Link
          href={href('artifactBuilder', undefined, {
            template: LIBRARY_GUIDE_TEMPLATES[libraryOfFamily(concept.family) ?? 'liquidity'],
            concepts: concept.id,
          })}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium text-foreground hover:border-primary/50 hover:text-primary"
        >
          <FileDown className="size-3.5" aria-hidden /> PDF guide
        </Link>
      </div>
      <ConceptTabs conceptId={concept.id} active={active} />
    </div>
  );
}

function outcomeText(binding: EvidenceBinding): string {
  const success = binding.outcome.success;
  const what =
    success.type === 'reach-r-multiple'
      ? `reaching ${success.r}R`
      : success.type === 'continuation-atr'
        ? `continuing ${success.atr} ATR`
        : `reaching the ${success.target.replaceAll('-', ' ')} before price trades ${success.invalidation === 'beyond-extreme' ? 'beyond the extreme' : 'through structure'}`;
  return `Success means ${what} within ${binding.outcome.horizonBars} bars of the reference timeframe.`;
}

/** The six display fields every concept carries (Classification Engine). */
export function ClassificationFields({ bundle }: { bundle: CompiledConceptBundle }) {
  const { concept, md } = bundle;
  const c = concept.classification;
  const vp = c.volatilityProfile;
  const cells = [
    {
      title: 'Classification',
      body: (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <ClassificationBadge value={c.primary} size="md" />
            {c.hybridSequence && (
              <span className="text-sm">{c.hybridSequence.map((item) => CLASS_LABELS[item]).join(' → ')}</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            House definitions from rulebook v1; see the Compare tab for how it differs from the other classes.
          </p>
        </div>
      ),
    },
    {
      title: 'Institutional intent',
      body: (
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            <span className="font-medium">{INTENT_LABELS[c.intent]}.</span>{' '}
            <span className="text-muted-foreground">{INTENT_DESCRIPTIONS[c.intent]}</span>
          </p>
          <ContentBlocks nodes={md.intentNote} />
        </div>
      ),
    },
    {
      title: 'Probability',
      body: (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center gap-2">
            <TierBadge tier={c.probability.authorTier} />
            <span className="text-xs text-muted-foreground">Author&apos;s assessment</span>
          </div>
          <p className="text-muted-foreground">{outcomeText(c.probability)}</p>
        </div>
      ),
    },
    {
      title: 'Reliability',
      body: (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center gap-2">
            <TierBadge tier={c.reliability.authorTier} />
            <span className="text-xs text-muted-foreground">Author&apos;s assessment</span>
          </div>
          <p className="text-muted-foreground">{outcomeText(c.reliability)}</p>
        </div>
      ),
    },
    {
      title: 'Volatility profile',
      body: (
        <dl className="numeric grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Preferred regime</dt>
          <dd>
            {vp.preferredRegime === 'any'
              ? 'Any'
              : `${vp.preferredRegime[0]?.toUpperCase()}${vp.preferredRegime.slice(1)} volatility`}
          </dd>
          <dt className="text-muted-foreground">Penetration</dt>
          <dd>
            {vp.penetrationAtr[0]}–{vp.penetrationAtr[1]} ATR
          </dd>
          <dt className="text-muted-foreground">Resolves within</dt>
          <dd>
            {vp.resolutionBars[0]}–{vp.resolutionBars[1]} bars
          </dd>
          <dt className="text-muted-foreground">Expansion after</dt>
          <dd>
            {vp.expansionAfterAtr[0]}–{vp.expansionAfterAtr[1]} ATR
          </dd>
        </dl>
      ),
    },
    {
      title: 'Failure characteristics',
      body: (
        <ul className="flex flex-col gap-2 text-sm">
          {c.failureCharacteristics.map((failure, index) => (
            <li key={failure.signal} className="flex gap-2">
              <OctagonAlert className="mt-0.5 size-4 shrink-0 text-bear" aria-hidden />
              <div>
                <p className="font-medium">{failure.signal}</p>
                <ContentBlocks nodes={md[`failure.${index}`]} className="text-muted-foreground" />
              </div>
            </li>
          ))}
        </ul>
      ),
    },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cells.map((cell) => (
        <Card key={cell.title} className="gap-3 py-4">
          <CardHeader className="px-4">
            <h2 data-slot="card-title" className="text-sm leading-snug font-semibold">
              {cell.title}
            </h2>
          </CardHeader>
          <CardContent className="px-4">{cell.body}</CardContent>
        </Card>
      ))}
    </div>
  );
}

const MECHANICS = [
  ['formation', 'Formation'],
  ['confirmation', 'Confirmation'],
  ['invalidation', 'Invalidation'],
  ['entry', 'Entry'],
  ['stop', 'Stop'],
  ['targets', 'Targets'],
  ['management', 'Management'],
] as const;

export function MechanicsSteps({ bundle }: { bundle: CompiledConceptBundle }) {
  return (
    <ol className="relative flex flex-col gap-5 border-l pl-6">
      {MECHANICS.map(([key, title], index) => (
        <li key={key} className="relative">
          <span className="numeric absolute -left-[2.15rem] flex size-6 items-center justify-center rounded-full border bg-background text-xs font-medium">
            {index + 1}
          </span>
          <h3 className="text-sm font-semibold">{title}</h3>
          <ContentBlocks nodes={bundle.md[`mechanics.${key}`]} className="mt-1" />
        </li>
      ))}
    </ol>
  );
}

export function ConditionsMatrix({ bundle }: { bundle: CompiledConceptBundle }) {
  const { concept, md } = bundle;
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-40">Condition</TableHead>
            <TableHead className="w-24">Reliability</TableHead>
            <TableHead>Behaviour</TableHead>
            <TableHead className="hidden lg:table-cell">Risk</TableHead>
            <TableHead className="w-24 text-right">Example</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MARKET_CONDITIONS.map((condition) => {
            const behavior = concept.conditions[condition];
            if (!behavior) return null;
            const curated = concept.examples.find((slot) => slot.condition === condition);
            return (
              <TableRow key={condition} id={`condition-${condition}`} className="align-top">
                <TableCell className="font-medium">
                  <Link href={href('condition', { condition })} className="hover:underline">
                    {CONDITION_LABELS[condition]}
                  </Link>
                </TableCell>
                <TableCell>
                  <TierBadge tier={behavior.reliabilityTier} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <InlineContent nodes={md[`conditions.${condition}.behaviour`]} />
                  <p className="mt-1 text-xs text-muted-foreground lg:hidden">
                    <InlineContent nodes={md[`conditions.${condition}.risk`]} />
                  </p>
                </TableCell>
                <TableCell className="hidden whitespace-normal text-muted-foreground lg:table-cell">
                  <InlineContent nodes={md[`conditions.${condition}.risk`]} />
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={href(
                      'conceptTab',
                      { concept: concept.id, tab: 'examples' },
                      { condition, archetype: curated?.archetype ?? 'clean' },
                    )}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View <ArrowRight className="size-3" aria-hidden />
                  </Link>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function MtfTable({ bundle }: { bundle: CompiledConceptBundle }) {
  const { concept, md } = bundle;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="mtf-roles">
        <h2 id="mtf-roles" className="mb-3 text-base font-semibold">
          What each timeframe does
        </h2>
        <ol className="flex flex-col divide-y rounded-lg border">
          {TIMEFRAME_IDS.map((tf) => {
            const profile = concept.mtf.profiles[tf];
            if (!profile) return null;
            const muted = profile.role === 'not-applicable';
            return (
              <li
                key={tf}
                className={cn('grid grid-cols-[3.5rem_6rem_1fr] gap-3 p-3 text-sm', muted && 'text-muted-foreground')}
              >
                <span className="numeric font-semibold">{TIMEFRAMES[tf].label}</span>
                <span>
                  <Badge variant={muted ? 'muted' : 'outline'}>{MTF_ROLE_LABELS[profile.role]}</Badge>
                  {profile.typicalDurationBars && (
                    <span className="numeric mt-1 block text-xs text-muted-foreground">
                      {profile.typicalDurationBars[0]}–{profile.typicalDurationBars[1]} bars
                    </span>
                  )}
                </span>
                <ContentBlocks nodes={md[`mtf.${tf}`]} className={muted ? 'text-muted-foreground' : undefined} />
              </li>
            );
          })}
        </ol>
      </section>
      <section aria-labelledby="mtf-relationships">
        <h2 id="mtf-relationships" className="mb-3 text-base font-semibold">
          Relationships across timeframes
        </h2>
        <dl className="flex flex-col gap-3">
          {MTF_RELATIONSHIPS.map((relationship) => (
            <div key={relationship} className="rounded-lg border bg-card p-3">
              <dt className="text-sm font-medium">{MTF_RELATIONSHIP_LABELS[relationship]}</dt>
              <dd className="mt-1">
                <ContentBlocks nodes={md[`relationships.${relationship}`]} className="text-muted-foreground" />
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export function RelatedConcepts({ ids, cards, title }: { ids: string[]; cards: ConceptCard[]; title: string }) {
  const items = ids
    .map((id) => cards.find((card) => card.id === id))
    .filter((card): card is ConceptCard => card !== undefined);
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <ul className="flex flex-wrap gap-2">
        {items.map((card) => (
          <li key={card.id}>
            <Link
              href={href('concept', { concept: card.id })}
              className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-sm hover:border-primary/50 hover:text-primary"
            >
              <ClassificationBadge value={card.classification} className="border-0 bg-transparent px-0" />
              {card.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DomainList({ bundle }: { bundle: CompiledConceptBundle }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {bundle.concept.domainIds.map((domain) => (
        <Badge key={domain} variant="muted">
          {DOMAIN_LABELS[domain]}
        </Badge>
      ))}
    </div>
  );
}

const ENTRY_TYPE_LABELS = {
  limit: 'Limit order in the zone',
  confirmation: 'Entry-timeframe confirmation first',
  market: 'Market order on the close',
} as const;

/** Entry Models: how the model is executed, from window and timeframes to the checklist, stop, target and R. */
export function ModelCard({ bundle }: { bundle: CompiledConceptBundle }) {
  const model = bundle.model;
  if (!model) return null;
  const { md } = bundle;
  const frames = [
    ['Bias', model.timeframes.bias],
    ['Setup', model.timeframes.setup],
    ['Entry', model.timeframes.entry],
  ] as const;
  return (
    <SectionCard title="Model card" description="How the model is traded, in the order you check it.">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Window</dt>
          <dd>
            <ContentBlocks nodes={md['model.window']} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Timeframes</dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            {frames.map(([role, timeframe], index) => (
              <span key={role} className="inline-flex items-center gap-1.5">
                {index > 0 && <ArrowRight aria-hidden className="size-3 text-muted-foreground" />}
                <Badge variant="outline">
                  {role} <span className="numeric ml-1">{timeframe}</span>
                </Badge>
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Entry</dt>
          <dd>{ENTRY_TYPE_LABELS[model.entryType]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Typical reward</dt>
          <dd className="numeric">
            {model.rr[0]} to {model.rr[1]} R
          </dd>
        </div>
      </dl>
      <h3 className="mt-4 text-sm font-semibold">Checklist</h3>
      <ol className="mt-2 flex flex-col gap-2 text-sm">
        {Array.from({ length: model.checklist }, (_, index) => (
          <li key={index} className="flex gap-2">
            <span className="numeric flex size-5 shrink-0 items-center justify-center rounded-full border text-xs">
              {index + 1}
            </span>
            <ContentBlocks nodes={md[`model.checklist.${index}`]} />
          </li>
        ))}
      </ol>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Stop</dt>
          <dd>
            <ContentBlocks nodes={md['model.stop']} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Target</dt>
          <dd>
            <ContentBlocks nodes={md['model.target']} />
          </dd>
        </div>
      </dl>
    </SectionCard>
  );
}

/**
 * What makes an A+ model A+ (A+ Trade Models): the entry model it upgrades, the house gates plus its own, the session
 * windows it trades, and how its nine curated examples grade.
 */
export function GradingCard({
  bundle,
  rubric,
  upgradesTitle,
}: {
  bundle: CompiledConceptBundle;
  rubric: GradingRubric | null;
  upgradesTitle: string;
}) {
  const grading = bundle.grading;
  if (!grading || !rubric) return null;
  const label = (id: string) => rubric.factors.find((factor) => factor.id === id)?.label ?? id;
  const houseGates = rubric.factors.filter((factor) => factor.gate).length;
  const maxScore = rubric.factors.reduce((sum, factor) => sum + factor.weight, 0);
  const aPlus = rubric.grades[0];
  const windows = windowLabels(grading.windows);
  return (
    <SectionCard title="What makes it A+" description="The house rubric, with this model's own requirements on top.">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Upgrades</dt>
          <dd>
            <Link
              href={href('concept', { concept: grading.upgrades })}
              className="font-medium text-primary hover:underline"
            >
              {upgradesTitle}
            </Link>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Window</dt>
          <dd>{windows.length > 0 ? windows.join(', ') : 'Any killzone'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Gates</dt>
          <dd>
            The {houseGates} house gates
            {grading.requires.length > 0 && <>, plus {grading.requires.map((id) => `“${label(id)}”`).join(' and ')}</>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">A+ needs</dt>
          <dd className="numeric">
            Every gate, {aPlus?.minScore ?? maxScore} of {maxScore} points
          </dd>
        </div>
      </dl>
      <h3 className="mt-4 text-sm font-semibold">How the curated examples grade</h3>
      <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {EXAMPLE_ARCHETYPES.map((archetype) => {
          const grade = grading.curated[archetype];
          return (
            <li key={archetype} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
              <span className="truncate text-muted-foreground">{ARCHETYPE_LABELS[archetype]}</span>
              {grade ? <GradeBadge grade={grade} /> : <span className="text-xs text-muted-foreground">no plan</span>}
            </li>
          );
        })}
      </ul>
      <Link
        href={href('aPlusChecklist')}
        className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        Grade your own setup with the pre-trade checklist <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </SectionCard>
  );
}

export function SectionCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('gap-3 py-4', className)}>
      <CardHeader className="px-4">
        <h2 data-slot="card-title" className="text-base leading-snug font-semibold">
          {title}
        </h2>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4">{children}</CardContent>
    </Card>
  );
}
