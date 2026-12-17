/**
 * The session controller: runs one simulator session in the browser. It folds the saved log into the state, loads
 * each market as the session reaches it, plays the clock (play, pause, step, skip), sends the learner's orders to the
 * execution engine, and saves every event: clock moves are coalesced and written every couple of seconds, fills and
 * closed trades at once, each write with a snapshot of the state so a session resumes where it was left.
 *
 * Framework-free; React subscribes through `subscribe` and `getView` (useSyncExternalStore).
 */

import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { ProgressEventRecord } from '@/db/records';
import type { SimSessionResult } from '@/db/records/simulator';
import { getRepositories } from '@/db/client';
import { TIMEFRAMES, type ConceptId, type LibraryId, type TimeframeId } from '@/engines/core';
import { evaluateTrade, GOOD_PROCESS } from '@/engines/evaluation/process';
import { setupFacts } from '@/engines/evaluation/setup';
import type { SetupFacts } from '@/engines/evaluation/types';
import type { SimEventEnvelope, SimSessionConfig, SimState } from '@/engines/execution/events';
import { chartTimeframes, closeTime, type Market } from '@/engines/execution/market';
import {
  addNote,
  advance,
  breakEven,
  cancelOrder,
  closePosition,
  endSession,
  moveStop,
  moveTarget,
  openMarket,
  placeOrder,
  replaceEntry,
  type CommandResult,
  type SimContext,
} from '@/engines/execution/session';
import { foldEvents, workingEntry } from '@/engines/execution/state';
import type { ClosedTrade, OrderIntent } from '@/engines/execution/types';
import type { PlaybookTradeCheck } from '@/engines/playbook/types';
import { bucketStart, indexAtTime } from '@/engines/scenario/bars';
import { sessionOpenMinutes } from '@/engines/scenario/session-clock';
import { appEvents } from '@/lib/event-bus';
import { newId } from '@/lib/ids';
import { loadCatalog, loadMarket, sessionLibraries, type SimCatalog } from './markets';
import { SessionConflictError, type SessionStorage } from './storage';

export interface GuidedStep {
  id: string;
  at: number;
  text: string;
}

export interface MarketBreak {
  index: number;
  /** The next market's index, or null when this was the last. */
  next: number | null;
  trades: ClosedTrade[];
  /** The market's (the trading day's) result. */
  pnl: number;
  balance: number;
}

export type ControllerStatus =
  | { kind: 'loading'; message: string }
  | { kind: 'error'; message: string; canRetry: boolean; conflict?: boolean }
  | { kind: 'trading' }
  | { kind: 'break'; summary: MarketBreak }
  | { kind: 'ended' };

export interface TradeNotice {
  trade: ClosedTrade;
  process: number | null;
  id: number;
}

export interface ControllerView {
  status: ControllerStatus;
  state: SimState | null;
  market: Market | null;
  playing: boolean;
  /** Chart bars per second while playing. */
  speed: number;
  timeframe: TimeframeId;
  /** The turn of the story the guided clock stopped at. */
  guided: GuidedStep | null;
  /** Sessions survive a reload (a profile is active). */
  durable: boolean;
  saveError: string | null;
  notice: TradeNotice | null;
  /** Process score of each closed trade this visit scored, by trade id. */
  scores: Readonly<Record<string, number | null>>;
  warning: string | null;
}

/** Where a session's markets come from: the library's chunks and the scenario worker, or imported data. */
export interface MarketLoader {
  /** The concepts and scenario inputs the session's generated markets need (null when it has none). */
  catalog(config: SimSessionConfig): Promise<SimCatalog | null>;
  market(config: SimSessionConfig, index: number, catalog: SimCatalog | null): Promise<Market>;
}

export interface ControllerDeps {
  sessionId: string;
  storage: SessionStorage;
  profileId: string | null;
  chunks: LabChunkIndex;
  generatorVersion: string;
  conceptLibrary: (id: ConceptId) => LibraryId | null;
  /** Replaces the library and worker (tests). */
  loader?: MarketLoader;
}

/** The loader the app uses: the lab's runtime chunks, the scenario worker and the profile's datasets. */
export function libraryLoader(deps: Pick<ControllerDeps, 'chunks' | 'conceptLibrary'>): MarketLoader {
  return {
    catalog: (config) =>
      config.markets.some((ref) => ref.type === 'scenario')
        ? loadCatalog(deps.chunks, sessionLibraries(config, deps.conceptLibrary))
        : Promise.resolve(null),
    market: loadMarket,
  };
}

/** Shown when the log moved on in another tab or window; retrying loads it from there. */
const CONFLICT_MESSAGE =
  'This session was played on in another tab or window, so it stopped here. Continue here to pick it up from where it is now (the other tab then stops).';

const TICK_MS = 100;
/** Pending clock moves are written at least this often; trades and fills at once. */
const FLUSH_MS = 2_000;
const URGENT = new Set<SimEventEnvelope['event']['type']>([
  'market-opened',
  'order-filled',
  'position-closed',
  'rule-breached',
  'challenge-changed',
  'market-closed',
  'session-ended',
]);
/** New York minutes at which a session opens: Asia, London, New York AM, New York PM. */
const SESSION_OPENS = sessionOpenMinutes();

export class SessionController {
  private view: ControllerView;
  private readonly listeners = new Set<() => void>();
  private readonly loader: MarketLoader;
  private catalog: SimCatalog | null = null;
  private readonly markets = new Map<number, Market>();
  private readonly setups = new Map<number, SetupFacts | null>();
  private pending: SimEventEnvelope[] = [];
  private lastSeq = 0;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private saving = true;
  private playTimer: ReturnType<typeof setInterval> | null = null;
  private lastTick = 0;
  private carry = 0;
  private readonly seenSteps = new Set<string>();
  private resumeAfterStep = false;
  private disposed = false;
  private noticeId = 0;
  private readonly scores: Record<string, number | null> = {};
  /** The playbook checks of the session's entries, by entry order id (R66). */
  private readonly checks: Record<string, PlaybookTradeCheck> = {};

  constructor(private readonly deps: ControllerDeps) {
    this.loader = deps.loader ?? libraryLoader(deps);
    this.view = {
      status: { kind: 'loading', message: 'Loading the session…' },
      state: null,
      market: null,
      playing: false,
      speed: 4,
      timeframe: 'M5',
      guided: null,
      durable: deps.storage.durable,
      saveError: null,
      notice: null,
      scores: {},
      warning: null,
    };
  }

  // ---- Subscription ------------------------------------------------------------------------------------

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getView = () => this.view;

  private set(patch: Partial<ControllerView>) {
    if (this.disposed) return;
    this.view = { ...this.view, ...patch };
    for (const listener of this.listeners) listener();
  }

  private fail(message: string, canRetry: boolean) {
    this.stopTimer();
    this.set({ status: { kind: 'error', message, canRetry }, playing: false });
  }

  private get state(): SimState {
    if (!this.view.state) throw new Error('The session has not loaded.');
    return this.view.state;
  }

  private context(): SimContext | null {
    const market = this.view.market;
    return market ? { market, newId } : null;
  }

  // ---- Loading -------------------------------------------------------------------------------------------

  private started: Promise<void> | null = null;

  /** Loads the session once (a remount after `dispose` picks up where it was). */
  start(): Promise<void> {
    this.disposed = false;
    this.started ??= this.load();
    return this.started;
  }

  /** Loads again after a failure. */
  retry(): Promise<void> {
    this.started = this.load();
    return this.started;
  }

  private async load(): Promise<void> {
    // A retry starts from what is stored: events this page could not save are dropped.
    this.stopTimer();
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.pending = [];
    this.saving = true;
    this.set({
      status: { kind: 'loading', message: 'Loading the session…' },
      playing: false,
      guided: null,
      saveError: null,
    });
    let stored;
    try {
      stored = await this.deps.storage.load(this.deps.sessionId);
    } catch {
      this.fail('The session could not be read from this device’s storage.', true);
      return;
    }
    if (!stored) {
      this.fail(
        this.deps.storage.durable
          ? 'This session is not saved in this profile on this device.'
          : 'This session was kept in this tab only, so it ended when the page reloaded. Start a new one.',
        false,
      );
      return;
    }
    const state = foldEvents(stored.events, stored.record.snapshot?.state ?? null);
    if (!state) {
      this.fail('The session’s log could not be read.', false);
      return;
    }
    this.lastSeq = stored.record.lastSeq;
    const { config } = state;
    // Scores of trades closed before this visit (sessions saved before v0.10.1 have none: their current market's
    // trades are scored again below, the rest in the debrief).
    for (const [tradeId, score] of Object.entries(stored.record.result?.processScores ?? {}))
      if (state.trades.some((trade) => trade.id === tradeId)) this.scores[tradeId] = score;
    Object.assign(this.checks, stored.record.result?.playbookChecks ?? {});
    this.set({
      state: { ...state, seq: this.lastSeq },
      timeframe: this.view.state ? this.view.timeframe : config.chartTimeframe,
      speed: this.view.state ? this.view.speed : config.playback.speed,
      scores: { ...this.scores },
    });
    if (state.status === 'ended') {
      this.set({ status: { kind: 'ended' } });
      return;
    }
    if (config.markets.some((ref) => ref.type === 'scenario')) {
      this.set({ status: { kind: 'loading', message: 'Loading the library…' } });
      try {
        this.catalog = await this.loader.catalog(config);
      } catch (error) {
        this.fail(error instanceof Error ? error.message : 'The library could not be loaded.', true);
        return;
      }
      const older = config.markets.some(
        (ref) => ref.type === 'scenario' && ref.generatorVersion !== this.deps.generatorVersion,
      );
      if (older)
        this.set({
          warning:
            'This session began on an earlier version of the market generator, so its markets may differ from when it started.',
        });
    }
    if (state.marketIndex < 0) await this.open(0);
    else if (state.marketOpen) {
      const market = await this.marketAt(state.marketIndex);
      if (!market) return;
      this.scoreMissing(market);
      this.set({ market, status: { kind: 'trading' } });
      this.autoplay();
    } else this.toBreak();
  }

  /** Scores, without announcing them, the market's closed trades that have no saved score. */
  private scoreMissing(market: Market) {
    const state = this.state;
    const missing = state.trades.filter((trade) => trade.market === market.index && !(trade.id in this.scores));
    if (missing.length === 0) return;
    for (const trade of missing) this.scores[trade.id] = this.processOf(trade, market, state);
    this.set({ scores: { ...this.scores } });
  }

  private async marketAt(index: number): Promise<Market | null> {
    const cached = this.markets.get(index);
    if (cached) return cached;
    this.set({ status: { kind: 'loading', message: `Generating market ${index + 1}…` } });
    try {
      const market = await this.loader.market(this.state.config, index, this.catalog);
      this.markets.set(index, market);
      return market;
    } catch (error) {
      this.fail(error instanceof Error ? error.message : 'The market could not be generated.', true);
      return null;
    }
  }

  private async open(index: number) {
    const market = await this.marketAt(index);
    if (!market || this.disposed) return;
    this.set({ market, guided: null });
    this.commit(openMarket(this.state, { market, newId }));
    this.set({ status: { kind: 'trading' } });
    this.autoplay();
  }

  /** A gauntlet plays on its own. */
  private autoplay() {
    if (!this.state.config.playback.pausable) this.play();
  }

  /** Opens the next market after a break. */
  async nextMarket(): Promise<void> {
    const status = this.view.status;
    if (status.kind !== 'break' || status.summary.next === null) return;
    await this.open(status.summary.next);
  }

  // ---- Applying commands ----------------------------------------------------------------------------------

  /** Applies a command's result: assigns sequence numbers (coalescing clock moves), scores closed trades, saves. */
  private commit(result: CommandResult): string | null {
    let rejection: string | null = null;
    let urgent = false;
    const now = Date.now();
    for (const { event, at } of result.events) {
      if (event.type === 'order-rejected') rejection = event.reason;
      if (URGENT.has(event.type)) urgent = true;
      const last = this.pending[this.pending.length - 1];
      if (event.type === 'clock-advanced' && last?.event.type === 'clock-advanced')
        this.pending[this.pending.length - 1] = { ...last, cursorTime: at, recordedAt: now, event };
      else
        this.pending.push({
          id: newId(),
          sessionId: this.deps.sessionId,
          seq: ++this.lastSeq,
          cursorTime: at,
          recordedAt: now,
          event,
        });
    }
    const state = { ...result.state, seq: this.lastSeq };
    this.set({ state });
    for (const { event } of result.events) if (event.type === 'position-closed') this.scoreTrade(event.trade, state);
    if (result.events.length > 0) this.scheduleFlush(urgent);
    return rejection;
  }

  private setupOf(market: Market): SetupFacts | null {
    if (!this.setups.has(market.index)) this.setups.set(market.index, setupFacts(market));
    return this.setups.get(market.index) ?? null;
  }

  /** A closed trade's process score on its market (null when the market cannot judge it). */
  private processOf(trade: ClosedTrade, market: Market, state: SimState): number | null {
    const evaluation = evaluateTrade(trade, {
      market,
      setup: this.setupOf(market),
      plannedRiskPercent: state.config.defaultRiskPercent,
      earlier: state.trades.filter((item) => item.id !== trade.id),
    });
    return evaluation.process.checks.length > 0 ? evaluation.process.total : null;
  }

  private scoreTrade(trade: ClosedTrade, state: SimState) {
    const market = this.markets.get(trade.market) ?? null;
    const process = market ? this.processOf(trade, market, state) : null;
    this.scores[trade.id] = process;
    this.set({ notice: { trade, process, id: ++this.noticeId }, scores: { ...this.scores } });
    const ref = state.config.markets[trade.market];
    const concept = ref?.type === 'scenario' ? this.catalog?.concepts.get(ref.conceptId) : undefined;
    appEvents.emit('trade.closed', {
      sessionId: this.deps.sessionId,
      tradeId: trade.id,
      processScore: process,
      rMultiple: trade.rMultiple,
      conceptIds: ref?.type === 'scenario' ? [ref.conceptId] : [],
      playbookVersionId: state.config.playbook?.versionId ?? null,
    });
    if (!this.deps.profileId) return;
    const event: ProgressEventRecord = {
      id: newId(),
      profileId: this.deps.profileId,
      at: Date.now(),
      verb: 'traded',
      objectType: 'trade',
      objectId: `sim:${this.deps.sessionId}:${trade.id}`,
      conceptIds: ref?.type === 'scenario' ? [ref.conceptId] : [],
      result: {
        score: process === null ? null : process / 100,
        success: process === null ? null : process >= GOOD_PROCESS,
        durationMs: trade.closedAt - trade.openedAt,
        response: { rMultiple: trade.rMultiple, exitReason: trade.exitReason, direction: trade.direction },
      },
      context: {
        source: 'simulator',
        archetype: ref?.type === 'scenario' ? ref.archetype : null,
        condition: ref?.type === 'scenario' ? ref.condition : null,
        timeframe: this.view.timeframe,
        classification: concept?.classification ?? null,
      },
    };
    getRepositories()
      .progress.append(event)
      .catch(() => undefined);
  }

  // ---- Saving -----------------------------------------------------------------------------------------------

  private scheduleFlush(urgent: boolean) {
    if (urgent) {
      void this.flush();
      return;
    }
    this.flushTimer ??= setTimeout(() => void this.flush(), FLUSH_MS);
  }

  /** Writes the pending events with a snapshot of the state they lead to. */
  flush(): Promise<void> {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (this.pending.length === 0 || !this.saving || !this.view.state) return this.writing;
    const batch = this.pending;
    this.pending = [];
    const state = this.view.state;
    const ended = state.status === 'ended';
    const patch = {
      snapshot: { seq: batch[batch.length - 1]!.seq, state },
      status: ended ? ('ended' as const) : ('running' as const),
      endedAt: ended ? Date.now() : null,
      result: this.result(state),
    };
    this.writing = this.writing
      .then(() => this.deps.storage.save(batch, patch))
      .then(() => {
        if (ended) appEvents.emit('progress.dirty', { reason: 'simulator' });
      })
      .catch((error: unknown) => {
        this.saving = false;
        if (error instanceof SessionConflictError) {
          // Another tab or window saved this session since this page loaded it: stop rather than diverge.
          this.stopTimer();
          this.set({
            status: { kind: 'error', message: CONFLICT_MESSAGE, canRetry: true, conflict: true },
            playing: false,
          });
        } else this.set({ saveError: 'This session could not be saved, so it will not resume after you leave.' });
      });
    return this.writing;
  }

  private result(state: SimState): SimSessionResult {
    const processScores: Record<string, number | null> = {};
    for (const trade of state.trades)
      if (trade.id in this.scores) processScores[trade.id] = this.scores[trade.id] ?? null;
    const scored = Object.values(processScores).filter((score): score is number => typeof score === 'number');
    return {
      netR: state.trades.reduce((sum, trade) => sum + trade.rMultiple, 0),
      netPnl: state.trades.reduce((sum, trade) => sum + trade.netPnl, 0),
      trades: state.trades.length,
      wins: state.trades.filter((trade) => trade.netPnl > 0).length,
      maxDrawdown: state.account.maxDrawdown,
      averageProcess:
        scored.length > 0 ? Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length) : null,
      processScores,
      ...(state.config.playbook ? { playbookChecks: { ...this.checks } } : {}),
      challengeStatus: state.challenge,
      marketsPlayed: state.marketIndex + 1,
      endBalance: state.account.balance,
    };
  }

  // ---- The clock --------------------------------------------------------------------------------------------

  get canPause(): boolean {
    return this.view.state?.config.playback.pausable ?? true;
  }

  play() {
    if (this.view.status.kind !== 'trading' || this.view.guided || this.playTimer) return;
    this.lastTick = performance.now();
    this.carry = 0;
    this.playTimer = setInterval(() => this.tick(), TICK_MS);
    this.set({ playing: true });
  }

  pause() {
    if (!this.canPause) return;
    this.stopTimer();
    this.set({ playing: false });
    void this.flush();
  }

  toggle() {
    if (this.view.playing) this.pause();
    else this.play();
  }

  private stopTimer() {
    if (this.playTimer) clearInterval(this.playTimer);
    this.playTimer = null;
  }

  setSpeed(speed: number) {
    this.set({ speed });
  }

  setTimeframe(timeframe: TimeframeId) {
    const market = this.view.market;
    if (market && chartTimeframes(market).includes(timeframe)) this.set({ timeframe });
  }

  private tick() {
    const market = this.view.market;
    if (!market || this.view.status.kind !== 'trading') return;
    const now = performance.now();
    const seconds = Math.min(0.5, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const ratio = (TIMEFRAMES[this.view.timeframe].durationMs ?? market.baseMs) / market.baseMs;
    this.carry += seconds * this.view.speed * ratio;
    const bars = Math.floor(this.carry);
    if (bars < 1) return;
    this.carry -= bars;
    this.advanceTo(this.state.revealed + bars);
  }

  /** Plays to `target` base bars revealed, stopping at a guided turn of the story or the market's end. */
  private advanceTo(target: number) {
    const ctx = this.context();
    if (!ctx || this.view.status.kind !== 'trading') return;
    let goal = Math.max(target, this.state.revealed + 1);
    let step: GuidedStep | null = null;
    if (this.state.config.playback.guided && ctx.market.groundTruth) {
      const next = ctx.market.groundTruth.narrative.find(
        (item) => item.at >= this.state.now && !this.seenSteps.has(item.id),
      );
      if (next) {
        const stepIndex = indexAtTime(ctx.market.base, next.at) + 1;
        if (stepIndex <= goal) {
          goal = Math.max(stepIndex, this.state.revealed + 1);
          step = { id: next.id, at: next.at, text: next.text };
        }
      }
    }
    const result = advance(this.state, ctx, goal);
    this.commit(result);
    if (result.stopped === 'market-end') this.toBreak();
    else if (result.stopped === 'session-end') this.toEnded();
    else if (step) {
      this.seenSteps.add(step.id);
      this.resumeAfterStep = this.view.playing;
      this.stopTimer();
      this.set({ guided: step, playing: false });
    }
  }

  /** Continues after a guided stop. */
  dismissGuided() {
    if (!this.view.guided) return;
    this.set({ guided: null });
    if (this.resumeAfterStep) this.play();
  }

  /** Plays one bar of the chart's timeframe. */
  stepBar() {
    const market = this.view.market;
    if (!market || !this.canPause) return;
    const state = this.state;
    if (state.revealed < 1) return;
    const timeframe = this.view.timeframe;
    if (timeframe === market.baseTimeframe) {
      this.advanceTo(state.revealed + 1);
      return;
    }
    const duration = TIMEFRAMES[timeframe].durationMs ?? 86_400_000;
    const bucket = bucketStart(market.base.t[state.revealed - 1]!, timeframe);
    const end = state.now >= bucket + duration ? bucket + 2 * duration : bucket + duration;
    this.advanceTo(indexAtTime(market.base, end - 1) + 1);
  }

  /** Plays to the next session open (Asia, London, New York, New York PM), or an hour when none comes first. */
  skipToSession() {
    const market = this.view.market;
    if (!market || !this.canPause) return;
    const from = this.state.revealed;
    let target = -1;
    for (let index = from + 1; index <= market.endIndex; index++) {
      const minute = market.clock.minuteOfDay(market.base.t[index]!);
      const previous = market.clock.minuteOfDay(market.base.t[index - 1]!);
      if (SESSION_OPENS.some((open) => minute >= open && (previous < open || previous > minute))) {
        target = index;
        break;
      }
    }
    this.advanceTo(target > from ? target : indexAtTime(market.base, this.state.now + 3_600_000 - 1) + 1);
  }

  /** Plays an hour of market time. */
  skipHour() {
    const market = this.view.market;
    if (!market || !this.canPause) return;
    this.advanceTo(indexAtTime(market.base, this.state.now + 3_600_000 - 1) + 1);
  }

  private toBreak() {
    this.stopTimer();
    const state = this.state;
    const index = Math.max(0, state.marketIndex);
    this.set({
      playing: false,
      guided: null,
      status: {
        kind: 'break',
        summary: {
          index,
          next: index + 1 < state.config.markets.length ? index + 1 : null,
          trades: state.trades.filter((trade) => trade.market === index),
          pnl: state.account.balance - state.account.dayStartBalance,
          balance: state.account.balance,
        },
      },
    });
    void this.flush();
  }

  private toEnded() {
    this.stopTimer();
    this.set({ playing: false, guided: null, status: { kind: 'ended' } });
    void this.flush();
  }

  // ---- Orders -------------------------------------------------------------------------------------------------

  private run(command: (state: SimState, ctx: SimContext) => CommandResult): string | null {
    const ctx = this.context();
    if (!ctx || this.view.status.kind !== 'trading') return 'The market is not open.';
    return this.commit(command(this.state, ctx));
  }

  /**
   * Places a bracket, or replaces the working entry's. Returns why it was refused, or null. With a playbook, the
   * ticket's check is kept with the entry order (a replaced entry's check goes with it).
   */
  submit(intent: OrderIntent, check?: Omit<PlaybookTradeCheck, 'orderId'>): string | null {
    const ctx = this.context();
    if (!ctx || this.view.status.kind !== 'trading') return 'The market is not open.';
    const state = this.state;
    const working = workingEntry(state);
    const result = working ? replaceEntry(state, ctx, intent) : placeOrder(state, ctx, intent);
    const refusal = this.commit(result);
    if (refusal || !check) return refusal;
    for (const { event } of result.events)
      if (event.type === 'order-placed' && event.order.role === 'entry') {
        if (working) delete this.checks[working.id];
        this.checks[event.order.id] = { ...check, orderId: event.order.id };
      }
    return null;
  }

  cancel(orderId: string): string | null {
    return this.run((state) => cancelOrder(state, orderId));
  }

  moveStop(price: number): string | null {
    return this.run((state, ctx) => moveStop(state, ctx, price));
  }

  moveTarget(orderId: string, price: number): string | null {
    return this.run((state, ctx) => moveTarget(state, ctx, orderId, price));
  }

  breakEven(): string | null {
    return this.run((state, ctx) => breakEven(state, ctx));
  }

  closePosition(): string | null {
    return this.run((state, ctx) => closePosition(state, ctx));
  }

  note(text: string) {
    if (!this.view.state) return;
    this.commit(addNote(this.state, text));
  }

  /** Ends the session now; resolves once it is saved. */
  async end(): Promise<void> {
    if (!this.view.state || this.state.status === 'ended') return;
    this.stopTimer();
    this.commit(endSession(this.state, this.context()));
    this.toEnded();
    await this.flush();
  }

  /** The time the clock shows: the close of the last bar out. */
  clockTime(): number | null {
    const market = this.view.market;
    const state = this.view.state;
    return market && state ? closeTime(market, state.revealed - 1) : null;
  }

  dispose() {
    this.stopTimer();
    void this.flush();
    this.disposed = true;
  }
}
