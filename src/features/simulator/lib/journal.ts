/**
 * Journaling simulator trades from the debrief (Blueprint §15.1 capture, §6.5 trade.closed → journal): one tap per
 * trade, or every trade of the session, each with its context read from the market's ground truth (session,
 * condition, classification, bias, draw, PD array, concepts), the process score and mistakes, and a chart snapshot.
 * A trade already in the journal is not added twice. The entry is written through the journal repository; the
 * journal feature reads it like any other.
 */

import { renderTradeSnapshot, type SnapshotLevel } from '@/components/charts/trade-snapshot';
import { getRepositories } from '@/db/client';
import { TIMEFRAMES, type PdArrayAnnotation, type ScenarioRef, type TimeframeId } from '@/engines/core';
import { formatR } from '@/engines/core/format';
import { setupFacts } from '@/engines/evaluation/setup';
import type { TradeEvaluation } from '@/engines/evaluation/types';
import type { Market } from '@/engines/execution/market';
import type { ClosedTrade } from '@/engines/execution/types';
import { entryFromSimulatorTrade, type CaptureContext, type SimulatorCapture } from '@/engines/journal/capture';
import { indexAtTime } from '@/engines/scenario/bars';
import { sessionAt } from '@/engines/scenario/session-clock';
import { newId } from '@/lib/ids';
import { saveCapturedEntry, type CapturedPicture } from '@/lib/journal-capture';
import { formatInZone } from '@/lib/time';

/** The market around a trade, read from the market and its ground truth. */
export function captureContext(
  market: Market | null,
  trade: ClosedTrade,
  scenario: ScenarioRef | null,
): CaptureContext {
  if (!market)
    return {
      session: null,
      conditions: [],
      htfBias: null,
      drawOnLiquidity: null,
      classification: null,
      pdArray: null,
      timeframes: [],
      conceptIds: [],
      scenario,
    };
  const setup = setupFacts(market);
  const truth = market.groundTruth;
  const takes = truth?.events.filter((event) => event.type === 'take-liquidity') ?? [];
  const take = takes.find((event) => event.specId === market.mainTakeId) ?? takes[0];
  // The PD array the entry was taken from: the latest one formed before the entry whose zone holds its price.
  const arrays = (truth?.annotations ?? []).filter(
    (annotation): annotation is PdArrayAnnotation =>
      annotation.kind === 'pd-array' &&
      annotation.geometry.type === 'zone' &&
      annotation.lifecycle.formedAt <= trade.openedAt &&
      trade.averageEntry >= annotation.geometry.bottom &&
      trade.averageEntry <= annotation.geometry.top,
  );
  const array = arrays.sort((a, b) => b.lifecycle.formedAt - a.lifecycle.formedAt)[0] ?? null;
  const draw = setup?.draw?.label ?? null;
  return {
    session: sessionAt(market.clock.minuteOfDay(trade.openedAt)),
    conditions: market.ref.type === 'scenario' ? [market.ref.condition] : [],
    htfBias: setup ? (setup.direction === 'long' ? 'bullish' : 'bearish') : null,
    drawOnLiquidity: draw ? draw.charAt(0).toUpperCase() + draw.slice(1) : null,
    classification: take?.resolution ?? null,
    pdArray: array?.arrayType ?? null,
    timeframes: [market.baseTimeframe],
    conceptIds: market.ref.type === 'scenario' ? [market.ref.conceptId] : [],
    scenario,
  };
}

const SNAPSHOT_TIMEFRAMES: TimeframeId[] = ['M1', 'M5', 'M15', 'H1', 'H4'];

/** A picture of the trade on the finest timeframe that shows it whole in about 160 bars. */
export async function tradeSnapshot(
  market: Market,
  trade: ClosedTrade,
  timeZone: string,
): Promise<CapturedPicture | null> {
  const span = Math.max(1, trade.closedAt - trade.openedAt);
  const timeframe =
    SNAPSHOT_TIMEFRAMES.find((id) => {
      const ms = TIMEFRAMES[id].durationMs;
      return market.bars[id] && ms !== null && span / ms <= 100;
    }) ?? SNAPSHOT_TIMEFRAMES.find((id) => market.bars[id]);
  const bars = timeframe ? market.bars[timeframe] : undefined;
  if (!timeframe || !bars || bars.length < 3) return null;
  const first = Math.max(0, indexAtTime(bars, trade.openedAt));
  const last = Math.max(first, indexAtTime(bars, trade.closedAt));
  const from = Math.max(0, first - 40);
  const to = Math.min(bars.length - 1, last + 15, from + 159);
  const precision = market.instrument.pricePrecision;
  const levels: SnapshotLevel[] = [
    { price: trade.averageEntry, label: 'Entry', tone: 'entry' },
    { price: trade.initialStop, label: 'Stop', tone: 'stop' },
    ...trade.targets.map((price, index) => ({
      price,
      label: trade.targets.length > 1 ? `Target ${index + 1}` : 'Target',
      tone: 'target' as const,
    })),
    { price: trade.averageExit, label: 'Exit', tone: 'exit' },
  ];
  const snapshot = await renderTradeSnapshot({
    bars,
    from,
    to,
    title: `${trade.direction === 'long' ? 'Long' : 'Short'} ${trade.instrument} · ${TIMEFRAMES[timeframe].label}`,
    subtitle: `${formatInZone(trade.openedAt, timeZone, 'd MMM yyyy HH:mm')} · ${formatR(trade.rMultiple)} · ${trade.exitReason.replace('-', ' ')}`,
    direction: trade.direction,
    precision,
    levels,
    markers: [
      ...trade.entries.map((fill) => ({ time: fill.time, price: fill.price, kind: 'entry' as const })),
      ...trade.exits.map((fill) => ({ time: fill.time, price: fill.price, kind: 'exit' as const })),
    ],
    span: { from: trade.openedAt, to: trade.closedAt },
    formatTime: (time) => formatInZone(time, timeZone, 'd MMM HH:mm'),
  });
  return {
    id: newId(),
    mime: 'image/png',
    blob: snapshot.blob,
    thumbnail: snapshot.thumbnail,
    width: snapshot.width,
    height: snapshot.height,
    bytes: snapshot.blob.size,
    caption: 'The trade on the chart, captured from the simulator',
    createdAt: Date.now(),
  };
}

export interface JournalTradeInput {
  profileId: string;
  sessionId: string;
  sessionName: string;
  trade: ClosedTrade;
  evaluation: TradeEvaluation | null;
  market: Market | null;
  scenario: ScenarioRef | null;
  /** Generated markets give simulated trades; imported data, backtests. */
  kind: 'sim' | 'backtest';
  currency: string;
  timeZone: string;
  /** The playbook the session traded by, with the trade's checklist. */
  playbook: SimulatorCapture['playbook'];
}

/** Adds a simulator trade to the journal (with a snapshot when its market is loaded); an existing capture is kept. */
export async function journalTrade(input: JournalTradeInput): Promise<{ entryId: string; created: boolean }> {
  const repositories = getRepositories();
  const existing = await repositories.journal.findBySimTrade(input.profileId, input.sessionId, input.trade.id);
  if (existing) return { entryId: existing.id, created: false };
  const picture = input.market
    ? await tradeSnapshot(input.market, input.trade, input.timeZone).catch(() => null)
    : null;
  const data = entryFromSimulatorTrade({
    sessionId: input.sessionId,
    sessionName: input.sessionName,
    trade: input.trade,
    kind: input.kind,
    currency: input.currency,
    evaluation: input.evaluation,
    context: captureContext(input.market, input.trade, input.scenario),
    playbook: input.playbook,
    attachmentIds: [],
  });
  return { entryId: await saveCapturedEntry(input.profileId, data, picture), created: true };
}
