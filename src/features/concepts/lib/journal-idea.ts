/**
 * One-tap capture from an example chart (Blueprint §15.1): the generated example as a planned journal entry (an idea),
 * with its scenario, condition, classification, bias, PD array, the concept, the model's levels and a snapshot of the
 * chart. Loaded only when the button is tapped, so concept pages carry none of it.
 */

import { renderTradeSnapshot, type SnapshotLevel } from '@/components/charts/trade-snapshot';
import type { Annotation, PdArrayAnnotation, PoolAnnotation, TimeframeId } from '@/engines/core';
import { entryFromIdea } from '@/engines/journal/capture';
import { indexAtTime } from '@/engines/scenario/bars';
import type { ScenarioBundle } from '@/engines/scenario/bundle';
import { nyMinuteOfDay, sessionAt } from '@/engines/scenario/session-clock';
import { newId } from '@/lib/ids';
import { saveCapturedEntry } from '@/lib/journal-capture';
import { formatInZone } from '@/lib/time';

export interface IdeaRequest {
  profileId: string;
  bundle: ScenarioBundle;
  conceptId: string;
  conceptTitle: string;
  objective: string | null;
  timeframe: TimeframeId;
  mainTakeId: string | null;
  /** Path back to the example (with its cell and seed). */
  examplePath: string;
  currency: string;
  timeZone: string;
}

const levelOf = (annotations: readonly Annotation[], id: string) => {
  const note = annotations.find((annotation) => annotation.id === id);
  return note?.kind === 'note' && note.geometry.type === 'level' ? note.geometry : null;
};

/** Saves the example as an idea in the journal; returns the new entry's id. */
export async function journalIdea(request: IdeaRequest): Promise<string> {
  const { bundle, timeframe } = request;
  const truth = bundle.groundTruth;
  const entry = levelOf(truth.annotations, 'plan-entry');
  const stop = levelOf(truth.annotations, 'plan-stop');
  const target = levelOf(truth.annotations, 'plan-target');
  const takes = truth.events.filter((event) => event.type === 'take-liquidity');
  const take = takes.find((event) => event.specId === request.mainTakeId) ?? takes[0];
  const pool = take
    ? truth.annotations.find(
        (annotation): annotation is PoolAnnotation =>
          annotation.kind === 'pool' && take.annotationIds.includes(annotation.id),
      )
    : undefined;
  const direction =
    entry && target ? (target.price > entry.price ? 'long' : 'short') : pool?.side === 'buy-side' ? 'short' : 'long';
  const at = entry?.from ?? take?.completedAt ?? bundle.meta.focusRange.to;
  const array = entry
    ? truth.annotations
        .filter(
          (annotation): annotation is PdArrayAnnotation =>
            annotation.kind === 'pd-array' &&
            annotation.geometry.type === 'zone' &&
            annotation.lifecycle.formedAt <= at &&
            entry.price >= annotation.geometry.bottom &&
            entry.price <= annotation.geometry.top,
        )
        .sort((a, b) => b.lifecycle.formedAt - a.lifecycle.formedAt)[0]
    : undefined;

  const bars = bundle.bars[timeframe];
  let picture = null;
  if (bars && bars.length > 3) {
    const focus = Math.max(0, indexAtTime(bars, at));
    const from = Math.max(0, focus - 90);
    const to = Math.min(bars.length - 1, focus + 40);
    const levels: SnapshotLevel[] = [
      ...(entry ? [{ price: entry.price, label: 'Entry', tone: 'entry' as const }] : []),
      ...(stop ? [{ price: stop.price, label: 'Stop', tone: 'stop' as const }] : []),
      ...(target ? [{ price: target.price, label: 'Target', tone: 'target' as const }] : []),
    ];
    const snapshot = await renderTradeSnapshot({
      bars,
      from,
      to,
      title: `${request.conceptTitle} · ${bundle.instrument.symbol} · ${timeframe}`,
      subtitle: `Example idea, ${direction}${request.objective ? ` · ${request.objective}` : ''}`,
      direction,
      precision: bundle.instrument.pricePrecision,
      levels,
      markers: [],
      span: null,
      formatTime: (time) => formatInZone(time, request.timeZone, 'd MMM HH:mm'),
    }).catch(() => null);
    if (snapshot)
      picture = {
        id: newId(),
        mime: 'image/png',
        blob: snapshot.blob,
        thumbnail: snapshot.thumbnail,
        width: snapshot.width,
        height: snapshot.height,
        bytes: snapshot.blob.size,
        caption: `The ${request.conceptTitle} example on the ${timeframe} chart`,
        createdAt: Date.now(),
      };
  }

  const data = entryFromIdea({
    instrument: bundle.instrument.symbol,
    direction,
    at,
    currency: request.currency,
    context: {
      session: sessionAt(nyMinuteOfDay(at)),
      conditions: bundle.meta.condition ? [bundle.meta.condition] : [],
      htfBias: direction === 'long' ? 'bullish' : 'bearish',
      drawOnLiquidity: null,
      classification: take?.resolution ?? null,
      pdArray: array?.arrayType ?? null,
      timeframes: [timeframe],
      conceptIds: [request.conceptId],
      scenario: bundle.meta.ref,
    },
    levels: { entry: entry?.price ?? null, stop: stop?.price ?? null, target: target?.price ?? null },
    note: `An idea from the ${request.conceptTitle} examples${request.objective ? `: ${request.objective}` : ''}.\n\n[Open the example](${request.examplePath})`,
    attachmentIds: [],
  });
  return saveCapturedEntry(request.profileId, data, picture);
}
