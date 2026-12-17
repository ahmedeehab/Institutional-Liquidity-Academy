'use client';

/**
 * One entry read back: result, fills, context, plan, psychology, tags, notes, review and screenshots. The desktop
 * drawer and the print view show it.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo } from 'react';
import { GradeBadge } from '@/components/domain/chips';
import { Badge } from '@/components/ui/badge';
import {
  BIAS_LABELS,
  CLASS_LABELS,
  CONDITION_LABELS,
  EXIT_REASON_LABELS,
  PD_ARRAY_LABELS,
  TRADE_KIND_LABELS,
} from '@/config/labels';
import { getRepositories } from '@/db/client';
import type { AttachmentRecord, JournalEntryRecord } from '@/db/records';
import { TIMEFRAMES } from '@/engines/core';
import { checklistCompliance } from '@/engines/journal/samples';
import { formatHolding, sessionOf } from '@/engines/journal/derive';
import { splitTags, tagLabel, type Taxonomy } from '@/engines/journal/taxonomy';
import { cn } from '@/lib/cn';
import { formatCurrency, formatR } from '@/lib/format';
import { formatInZone } from '@/lib/time';
import { entryMoney, entryResult, entryTitle, entryWhen, resultTone, TONE_TEXT } from '../lib/display';
import {
  ENTRY_TIMING_LABELS,
  REVIEW_STATUS_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  STOP_PLACEMENT_LABELS,
} from '../lib/labels';
import { MarkdownView } from './markdown-view';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (
    children === null ||
    children === undefined ||
    children === '' ||
    (Array.isArray(children) && children.length === 0)
  )
    return null;
  return (
    <div className="grid grid-cols-[minmax(7rem,35%)_1fr] gap-2 py-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Chips({ ids, label, tone }: { ids: string[]; label: (id: string) => string; tone?: 'caution' }) {
  if (ids.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {ids.map((id) => (
        <Badge key={id} variant={tone === 'caution' ? 'destructive' : 'secondary'} className="text-xs font-normal">
          {label(id)}
        </Badge>
      ))}
    </span>
  );
}

/** Object URLs of an entry's pictures (thumbnails, or full size for print), revoked when they go. */
function usePictures(ids: readonly string[], full: boolean): { record: AttachmentRecord; url: string }[] {
  const records = useLiveQuery(
    () => getRepositories().attachments.many(ids),
    [ids.join(',')],
    [] as AttachmentRecord[],
  );
  const pictures = useMemo(
    () =>
      (records ?? []).map((record) => ({
        record,
        url: URL.createObjectURL(full ? record.blob : (record.thumbnail ?? record.blob)),
      })),
    [records, full],
  );
  useEffect(
    () => () => {
      for (const item of pictures) URL.revokeObjectURL(item.url);
    },
    [pictures],
  );
  return pictures;
}

export function EntrySummary({
  entry,
  taxonomy,
  timeZone,
  versionLabel,
  conceptTitle,
  print = false,
}: {
  entry: JournalEntryRecord;
  taxonomy: Taxonomy;
  timeZone: string;
  versionLabel: (id: string) => string;
  conceptTitle: (id: string) => string;
  print?: boolean;
}) {
  const pictures = usePictures(entry.attachmentIds, print);
  const tags = splitTags(taxonomy, entry.tags);
  const label = (id: string) => tagLabel(taxonomy, id);
  const compliance = checklistCompliance(entry.plan.checklist);
  const tone = resultTone(entry.outcome.rMultiple);
  const money = (value: number | null) =>
    value === null ? null : formatCurrency(value, entry.currency, { showSign: true });
  const fills = (items: JournalEntryRecord['entries']) =>
    items.map(
      (fill) =>
        `${Number(fill.quantity.toPrecision(6))} at ${fill.price} · ${formatInZone(fill.time, timeZone, 'd MMM HH:mm')}`,
    );

  return (
    <article className={cn('flex flex-col gap-4', print && 'break-inside-avoid-page')} aria-label={entryTitle(entry)}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold">{entryTitle(entry)}</h3>
          <p className="text-sm text-muted-foreground">{entryWhen(entry, timeZone)}</p>
          <div className="flex flex-wrap gap-1">
            <Badge variant="outline">{TRADE_KIND_LABELS[entry.kind]}</Badge>
            <Badge variant="outline">{STATUS_LABELS[entry.status]}</Badge>
            <Badge
              variant={
                entry.review.status === 'flagged'
                  ? 'destructive'
                  : entry.review.status === 'reviewed'
                    ? 'secondary'
                    : 'muted'
              }
            >
              {REVIEW_STATUS_LABELS[entry.review.status]}
            </Badge>
            {entry.plan.grade && <GradeBadge grade={entry.plan.grade} />}
          </div>
        </div>
        <div className="text-right">
          <p className={cn('numeric text-2xl font-semibold', TONE_TEXT[tone])}>{entryResult(entry)}</p>
          {entryMoney(entry) && <p className="numeric text-sm text-muted-foreground">{entryMoney(entry)}</p>}
        </div>
      </header>

      <dl className="divide-y">
        <Row label="Entries">{fills(entry.entries).join('; ')}</Row>
        <Row label="Exits">{fills(entry.exits).join('; ')}</Row>
        <Row label="Stop">{entry.stopLoss}</Row>
        <Row label="Targets">{entry.targets.join(', ')}</Row>
        <Row label="Risk">
          {entry.riskAmount === null
            ? null
            : `${formatCurrency(entry.riskAmount, entry.currency)}${entry.riskPercent !== null ? ` (${entry.riskPercent}%)` : ''}`}
        </Row>
        <Row label="Gross / fees">
          {entry.outcome.grossPnl === null
            ? null
            : `${money(entry.outcome.grossPnl)} / ${formatCurrency(entry.outcome.fees, entry.currency)}`}
        </Row>
        <Row label="Planned reward">{entry.plan.plannedR === null ? null : `${entry.plan.plannedR.toFixed(2)} R`}</Row>
        <Row label="MAE / MFE">
          {entry.outcome.maeR === null && entry.outcome.mfeR === null
            ? null
            : `${entry.outcome.maeR === null ? '—' : `${entry.outcome.maeR.toFixed(2)} R`} / ${entry.outcome.mfeR === null ? '—' : `${entry.outcome.mfeR.toFixed(2)} R`}`}
        </Row>
        <Row label="Held for">{entry.outcome.holdingMs === null ? null : formatHolding(entry.outcome.holdingMs)}</Row>
        <Row label="Exit">{entry.outcome.exitReason ? EXIT_REASON_LABELS[entry.outcome.exitReason] : null}</Row>
        <Row label="Session">{sessionOf(entry)}</Row>
        <Row label="Conditions">
          <Chips
            ids={entry.context.conditions}
            label={(id) => CONDITION_LABELS[id as keyof typeof CONDITION_LABELS] ?? id}
          />
        </Row>
        <Row label="HTF bias">{entry.context.htfBias ? BIAS_LABELS[entry.context.htfBias] : null}</Row>
        <Row label="Draw on liquidity">{entry.context.drawOnLiquidity}</Row>
        <Row label="Classification">{entry.classification ? CLASS_LABELS[entry.classification] : null}</Row>
        <Row label="PD array">{entry.context.pdArray ? PD_ARRAY_LABELS[entry.context.pdArray] : null}</Row>
        <Row label="Timeframes">{entry.context.timeframes.map((id) => TIMEFRAMES[id].label).join(', ')}</Row>
        <Row label="Stop placement">
          {entry.context.stopPlacement ? STOP_PLACEMENT_LABELS[entry.context.stopPlacement] : null}
        </Row>
        <Row label="Entry timing">
          {entry.context.entryTiming ? ENTRY_TIMING_LABELS[entry.context.entryTiming] : null}
        </Row>
        <Row label="Playbook">{entry.plan.playbookVersionId ? versionLabel(entry.plan.playbookVersionId) : null}</Row>
        <Row label="Checklist met">{compliance === null ? null : `${compliance}%`}</Row>
        <Row label="Process score">
          {entry.source.type === 'simulator' && entry.source.processScore !== null
            ? `${Math.round(entry.source.processScore)}/100`
            : null}
        </Row>
        <Row label="Setups">
          <Chips ids={[...tags.setups, ...tags.other]} label={label} />
        </Row>
        <Row label="Confluences">
          <Chips ids={tags.confluences} label={label} />
        </Row>
        <Row label="Concepts">{entry.conceptIds.map(conceptTitle).join(', ')}</Row>
        <Row label="Before the trade">{entry.psychology.preTradeState}</Row>
        <Row label="Emotions">
          <Chips ids={entry.psychology.emotions} label={label} />
        </Row>
        <Row label="Rules broken">{entry.psychology.ruleBreaks.join('; ')}</Row>
        <Row label="Confidence">
          {entry.psychology.confidence === null ? null : `${entry.psychology.confidence} of 5`}
        </Row>
        <Row label="Mistakes">
          <Chips ids={entry.mistakes} label={label} tone="caution" />
        </Row>
        <Row label="Source">{SOURCE_LABELS[entry.source.type]}</Row>
      </dl>

      {entry.notes.trim() && (
        <section aria-label="Notes" className="flex flex-col gap-1">
          <h4 className="text-sm font-semibold">Notes</h4>
          <MarkdownView source={entry.notes} />
        </section>
      )}
      {(entry.review.notes.trim() || entry.review.lessonsLearned.trim()) && (
        <section aria-label="Review" className="flex flex-col gap-1">
          <h4 className="text-sm font-semibold">Review</h4>
          <MarkdownView source={entry.review.notes} />
          {entry.review.lessonsLearned.trim() && (
            <>
              <h4 className="mt-2 text-sm font-semibold">Lessons learned</h4>
              <MarkdownView source={entry.review.lessonsLearned} />
            </>
          )}
        </section>
      )}
      {pictures.length > 0 && (
        <section aria-label="Screenshots" className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold">Screenshots</h4>
          <ul className={cn('grid gap-2', print ? 'grid-cols-1' : 'grid-cols-2')}>
            {pictures.map(({ record, url }) => (
              <li key={record.id} className="flex flex-col gap-1">
                <a href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-md border">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                  <img
                    src={url}
                    alt={record.caption?.trim() ? record.caption : 'Screenshot'}
                    className="h-auto w-full"
                  />
                </a>
                {record.caption && <p className="text-xs text-muted-foreground">{record.caption}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!print && entry.outcome.rMultiple !== null && (
        <p className="sr-only">Result {formatR(entry.outcome.rMultiple)}</p>
      )}
    </article>
  );
}
