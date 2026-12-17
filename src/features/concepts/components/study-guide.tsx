/**
 * The study guide sections of a concept overview: the ten study examples, the smart money narrative of the clean
 * example, the real-market walkthrough and the worked risk example. Server component: every value is computed at
 * build time by study.server.ts.
 */

import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Badge } from '@/components/ui/badge';
import { ARCHETYPE_LABELS, CONDITION_LABELS, TIER_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { CompiledConceptBundle } from '@/content-runtime/library-types';
import { STUDY_ACCOUNT, type StudyGuide } from '../lib/study';
import { SectionCard } from './concept-sections';

const money = (value: number) =>
  `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${STUDY_ACCOUNT.currency}`;

export function StudyExamples({ bundle, guide }: { bundle: CompiledConceptBundle; guide: StudyGuide }) {
  const examples: string = href('conceptTab', { concept: bundle.concept.id, tab: 'examples' });
  return (
    <section aria-labelledby="study-examples" className="flex flex-col gap-3">
      <div>
        <h2 id="study-examples" className="text-base font-semibold">
          Ten ways to study it
        </h2>
        <p className="text-sm text-muted-foreground">
          The same concept in a bullish, bearish, ranging, trending and volatile market, failing, trapping and across
          timeframes, then on a real chart and with real risk.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {guide.examples.map((example) => {
          const query = example.cell ? `?archetype=${example.cell.archetype}&condition=${example.cell.condition}` : '';
          const target = (example.cell ? examples + query : `#${example.anchor ?? ''}`) as Route;
          return (
            <li key={example.kind} data-study-example={example.kind}>
              <Link
                href={target}
                className="flex h-full flex-col gap-1.5 rounded-lg border bg-card p-3 text-sm transition-colors hover:border-primary/50"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium">{example.label}</span>
                  {example.tier ? (
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {TIER_LABELS[example.tier]}
                    </Badge>
                  ) : null}
                </span>
                {example.cell ? (
                  <span className="text-xs text-muted-foreground">
                    {ARCHETYPE_LABELS[example.cell.archetype]} · {CONDITION_LABELS[example.cell.condition]}
                  </span>
                ) : null}
                <span className="text-muted-foreground">{example.text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SmartMoneyNarrative({ guide }: { guide: StudyGuide }) {
  if (!guide.narrative || guide.narrative.steps.length === 0) return null;
  const { instrument, timeframe, condition, steps } = guide.narrative;
  return (
    <SectionCard
      title="Smart money narrative"
      description={`The clean example told as the story of the participant behind it: ${instrument}, ${timeframe}, ${CONDITION_LABELS[condition].toLowerCase()} market.`}
    >
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </SectionCard>
  );
}

export function RealMarketWalkthrough({ bundle, guide }: { bundle: CompiledConceptBundle; guide: StudyGuide }) {
  const { md, concept } = bundle;
  return (
    <section id="real-market" aria-labelledby="real-market-title" className="scroll-mt-20">
      <SectionCard title="Real-market example: finding it on a live chart">
        <span id="real-market-title" className="sr-only">
          Real-market example
        </span>
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm leading-relaxed">
          {guide.timeframes.length > 0 ? (
            <li>
              <span className="font-medium">Set up the timeframes.</span>
              <ul className="mt-1 flex flex-col gap-1">
                {guide.timeframes.map((item) => (
                  <li key={item.timeframe}>
                    <span className="numeric font-medium">{item.timeframe}</span>{' '}
                    <span className="text-muted-foreground">({item.role})</span>: {item.note}
                  </li>
                ))}
              </ul>
            </li>
          ) : null}
          <li>
            <span className="font-medium">Mark the structure before it forms.</span>
            <ContentBlocks nodes={md['mechanics.formation']} className="mt-1" />
          </li>
          {guide.window ? (
            <li>
              <span className="font-medium">Watch the clock.</span> In the examples the main run comes in the{' '}
              {guide.window}; outside its window, expect less follow-through.
            </li>
          ) : null}
          <li>
            <span className="font-medium">Wait for confirmation, then act.</span>
            <ContentBlocks nodes={md['mechanics.confirmation']} className="mt-1" />
            <ContentBlocks nodes={md['mechanics.entry']} className="mt-1" />
          </li>
          <li>
            <span className="font-medium">Know when you are wrong.</span>
            <ContentBlocks nodes={md['mechanics.invalidation']} className="mt-1" />
          </li>
          <li>
            <span className="font-medium">Practise on real prices.</span> Import your own price history in Replay, step
            through it bar by bar and log what you find in the journal. The academy ships no historical data of its own,
            so every example above is generated; your imported history is where you meet {concept.title} in the wild.
          </li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <Link
            href={href('replay')}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            Open Replay <ArrowRight className="size-3.5" aria-hidden />
          </Link>
          <Link
            href={href('journal')}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            Open the journal <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </SectionCard>
    </section>
  );
}

export function RiskManagementExample({ bundle, guide }: { bundle: CompiledConceptBundle; guide: StudyGuide }) {
  const { md } = bundle;
  const risk = guide.risk;
  return (
    <section id="risk-management" aria-labelledby="risk-management-title" className="scroll-mt-20">
      <SectionCard title="Risk management example">
        <span id="risk-management-title" className="sr-only">
          Risk management example
        </span>
        {risk ? (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground">
              The clean example&apos;s trade plan ({risk.instrument}, {risk.timeframe}), sized for a{' '}
              {STUDY_ACCOUNT.balance.toLocaleString('en-US')} {STUDY_ACCOUNT.currency} account that risks{' '}
              {STUDY_ACCOUNT.riskPercent}% per trade.
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
              <dt className="text-muted-foreground">Direction</dt>
              <dd className="capitalize">{risk.direction}</dd>
              <dt className="text-muted-foreground">Entry</dt>
              <dd className="numeric">{risk.entry}</dd>
              <dt className="text-muted-foreground">Stop</dt>
              <dd className="numeric">{risk.stop}</dd>
              <dt className="text-muted-foreground">Target</dt>
              <dd className="numeric">{risk.target}</dd>
              <dt className="text-muted-foreground">Stop distance</dt>
              <dd className="numeric">
                {risk.stopDistance} ({risk.stopTicks} ticks)
              </dd>
              <dt className="text-muted-foreground">Reward</dt>
              <dd className="numeric">{risk.reward} R</dd>
              <dt className="text-muted-foreground">Position size</dt>
              <dd className="numeric">
                {risk.quantity} {risk.quantityUnit}
              </dd>
              <dt className="text-muted-foreground">Risk / reward</dt>
              <dd className="numeric">
                {money(risk.riskAmount)} / {money(risk.rewardAmount)}
              </dd>
            </dl>
            <p className="text-muted-foreground">
              Size = (balance × risk %) ÷ (stop distance in ticks × tick value), rounded down so the risk never exceeds
              the plan.
            </p>
            {risk.warnings.map((warning) => (
              <p key={warning} className="text-xs text-muted-foreground">
                {warning}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            This concept is context rather than a trade on its own: it is traded through an entry model. Its stop rule
            is below; size every trade so that the distance from entry to stop costs no more than{' '}
            {STUDY_ACCOUNT.riskPercent}% of the account.
          </p>
        )}
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-xs font-medium text-muted-foreground">Stop rule</h3>
            <ContentBlocks nodes={md['mechanics.stop']} />
          </div>
          <div>
            <h3 className="mb-1 text-xs font-medium text-muted-foreground">Management</h3>
            <ContentBlocks nodes={md['mechanics.management']} />
          </div>
        </div>
      </SectionCard>
    </section>
  );
}
