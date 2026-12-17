'use client';

/**
 * A simulator session (/simulator/session/?id=). The chart fills the workspace with the clock below it; the ticket,
 * the position, the account and the log sit beside it on wide screens and below it on phones. Generated markets are
 * regenerated in the scenario worker as the session reaches them; the session saves as it goes and resumes from the
 * same link.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Eye, EyeOff, Flag, Info } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorPanel } from '@/components/common/error-panel';
import { Alert, AlertDescription } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { href } from '@/config/route-utils';
import type { TimeframeId } from '@/engines/core';
import { chartTimeframes, closeTime } from '@/engines/execution/market';
import { currentQuote } from '@/engines/execution/session';
import { equityAt, positionOrders } from '@/engines/execution/state';
import { sessionAt } from '@/engines/scenario/session-clock';
import type { Order } from '@/engines/execution/types';
import type { PlaybookTradeCheck } from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import { useSessionController } from '../hooks/use-session-controller';
import { useSessionPlaybook } from '../hooks/use-session-playbook';
import type { SessionController, ControllerView } from '../lib/controller';
import { clockLabel, formatMoney, formatR } from '../lib/format';
import { EMPTY_GATE, gateRefusal, type GateState } from '../lib/gate';
import { draftToIntent, emptyDraft, TARGET_SHARES, type TicketDraft } from '../lib/ticket';
import type { SimulatorPageData } from '../types';
import { AccountPanel } from './account-panel';
import { ClockBar } from './clock-bar';
import { OrderTicket } from './order-ticket';
import { PositionPanel } from './position-panel';
import { BreakCard, EndedCard, GuidedCard } from './session-overlays';
import { MissingSession } from './missing-session';
import { SessionLog } from './session-log';
import { SimChart, type PickTarget } from './sim-chart';

// The gate (with the rule check) loads only in sessions traded by a playbook.
const PlaybookGate = dynamic(() => import('./playbook-gate').then((module) => module.PlaybookGate), {
  ssr: false,
  loading: () => <Skeleton className="mb-3 h-24 w-full rounded-lg" />,
});

const TIMEFRAME_SHORT: Partial<Record<TimeframeId, string>> = {
  M1: '1m',
  M5: '5m',
  M15: '15m',
  H1: '1h',
  H4: '4h',
  D1: '1D',
};

/** Reads the session id and remounts the workspace for another session. */
export function SessionWorkspaceRoute({ data }: { data: SimulatorPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  if (!id) return <MissingSession action="Start one in the simulator" />;
  return <SessionWorkspace key={id} sessionId={id} data={data} />;
}

function SessionWorkspace({ sessionId, data }: { sessionId: string; data: SimulatorPageData }) {
  const { controller, view } = useSessionController(sessionId, data);

  // A closed trade is announced with its result and process score.
  const notice = view?.notice ?? null;
  useEffect(() => {
    if (!notice) return;
    const { trade, process } = notice;
    toast(`${trade.direction === 'long' ? 'Long' : 'Short'} closed: ${formatR(trade.rMultiple)}`, {
      description: `${formatMoney(trade.netPnl, 'USD', true)}${process === null ? '' : ` · process ${process}/100`}`,
    });
  }, [notice]);

  if (!controller || !view || view.status.kind === 'loading')
    return (
      <div className="flex h-full flex-col gap-2 p-3" aria-busy="true">
        <p className="text-sm text-muted-foreground">
          {view?.status.kind === 'loading' ? view.status.message : 'Loading the session…'}
        </p>
        <Skeleton className="min-h-64 flex-1 rounded-lg" />
      </div>
    );
  if (view.status.kind === 'error')
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-4 p-6">
        <ErrorPanel
          title={view.status.conflict ? 'Playing in another tab' : 'The session could not continue'}
          message={view.status.message}
          onRetry={view.status.canRetry ? () => void controller.retry() : null}
          retryLabel={view.status.conflict ? 'Continue here' : undefined}
        />
        <Button asChild variant="outline" className="self-start">
          <Link href={href('simulator')}>Back to the simulator</Link>
        </Button>
      </div>
    );
  return <Workspace controller={controller} view={view} sessionId={sessionId} data={data} />;
}

function Workspace({
  controller,
  view,
  sessionId,
  data,
}: {
  controller: SessionController;
  view: ControllerView;
  sessionId: string;
  data: SimulatorPageData;
}) {
  const state = view.state!;
  const market = view.market;
  // The ticket's draft and the price being picked belong to one market: the next market (a new day, or another
  // instrument in a gauntlet) starts with an empty ticket.
  const [drafted, setDrafted] = useState<{ market: number; draft: TicketDraft } | null>(null);
  const ticket = drafted?.market === state.marketIndex ? drafted.draft : emptyDraft(state.config.defaultRiskPercent);
  const setDraft = (draft: TicketDraft) => setDrafted({ market: state.marketIndex, draft });
  const [picking, setPicking] = useState<{ market: number; target: PickTarget } | null>(null);
  const pick = picking?.market === state.marketIndex ? picking.target : null;
  const setPick = (target: PickTarget | null) => setPicking(target ? { market: state.marketIndex, target } : null);
  const [tab, setTab] = useState('trade');
  const [showLevels, setShowLevels] = useState(state.config.playback.guided);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const trading = view.status.kind === 'trading';

  // Trading by a playbook (R66): its checklist gates each entry, and its rules are read on the market. Guided
  // scenarios, free replays and backtests show the reading as you plan; tests (challenges, gauntlets) keep it for
  // the debrief, so it does not tell you what to see.
  const playbookRef = state.config.playbook ?? null;
  const playbook = useSessionPlaybook(playbookRef);
  const [gated, setGated] = useState<{ market: number; gate: GateState } | null>(null);
  const gate = gated?.market === state.marketIndex ? gated.gate : EMPTY_GATE;
  const setGate = (next: GateState) => setGated({ market: state.marketIndex, gate: next });
  const liveRules =
    state.config.playback.guided || state.config.mode === 'free-replay' || state.config.mode === 'backtest';
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);
  const conceptTitle = (conceptId: string) => titles.get(conceptId) ?? conceptId;
  const draftParsed = draftToIntent(ticket);
  const draftIntent = 'intent' in draftParsed ? draftParsed.intent : null;
  const liveEvaluation =
    playbook.status === 'ready' && liveRules && market && state.revealed > 0 && !state.position
      ? playbook.tools.ticketEvaluation(
          playbook.definition,
          market,
          playbook.tools.ticketPlan(ticket.side, draftIntent, state, market),
          data.gradingParams,
        )
      : null;

  const applyPick = (target: PickTarget | null) => setPick(target);
  const onChartPick: PickTarget | null = pick
    ? {
        label: pick.label,
        apply: (price) => {
          pick.apply(price);
          setPick(null);
        },
      }
    : null;

  /** Loads the working entry into the ticket to change it. */
  const edit = (entry: Order) => {
    const children = state.orders.filter((order) => order.parentId === entry.id);
    const stop = children.find((order) => order.role === 'stop-loss');
    const targets = children
      .filter((order) => order.role === 'take-profit')
      .sort((a, b) => (a.target ?? 0) - (b.target ?? 0));
    const precision = market?.instrument.pricePrecision ?? 5;
    const total = targets.reduce((sum, order) => sum + order.quantity, 0) || 1;
    setDraft({
      ...ticket,
      side: entry.side,
      type: entry.type,
      price: entry.price?.toFixed(precision) ?? '',
      limitPrice: entry.limitPrice?.toFixed(precision) ?? '',
      stopLoss: stop?.price?.toFixed(precision) ?? '',
      targets: targets.length
        ? targets.map((order) => ({
            price: order.price?.toFixed(precision) ?? '',
            share: String(Math.round((order.quantity / total) * 100)),
          }))
        : [{ price: '', share: TARGET_SHARES[1]![0]! }],
    });
    setTab('trade');
  };

  const quote = market && state.revealed > 0 ? currentQuote(state, market) : null;
  const equity = quote ? equityAt(state, quote.bid, quote.costs.spread) : state.account.balance;
  const change = equity - state.config.account.startingBalance;
  const now = market ? closeTime(market, state.revealed - 1) : state.now;
  const { stop } = positionOrders(state);

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-2 py-1.5 text-xs">
          {market && (
            <>
              <span className="font-semibold">{market.instrument.symbol}</span>
              <ToggleGroup
                type="single"
                value={view.timeframe}
                onValueChange={(value) => value && controller.setTimeframe(value as TimeframeId)}
                aria-label="Chart timeframe"
                className="gap-0"
              >
                {chartTimeframes(market).map((timeframe) => (
                  <ToggleGroupItem key={timeframe} value={timeframe} className="h-7 px-2 text-xs">
                    {TIMEFRAME_SHORT[timeframe] ?? timeframe}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <span className="tabular-nums" aria-live="off">
                <span>{clockLabel(market, now)}</span>
                <span className="ml-1 text-muted-foreground">· {sessionAt(market.clock.minuteOfDay(now))}</span>
              </span>
            </>
          )}
          {state.config.markets.length > 1 && (
            <span className="text-muted-foreground">
              {state.config.mode === 'challenge' ? 'Day' : 'Market'} {Math.max(1, state.marketIndex + 1)} of{' '}
              {state.config.markets.length}
            </span>
          )}
          <span className={cn('tabular-nums', change > 0 && 'text-bull', change < 0 && 'text-bear')}>
            Equity {formatMoney(equity, state.config.account.currency)}
          </span>
          <div className="ml-auto flex items-center gap-1">
            {market?.groundTruth && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7"
                aria-pressed={showLevels}
                onClick={() => setShowLevels((value) => !value)}
              >
                {showLevels ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                Levels
              </Button>
            )}
            {state.status !== 'ended' && (
              <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setConfirmEnd(true)}>
                <Flag aria-hidden />
                End
              </Button>
            )}
          </div>
        </div>

        {(view.warning ?? view.saveError ?? (!view.durable ? 'no-profile' : null)) && (
          <Alert className="rounded-none border-x-0 border-t-0 py-2">
            <Info aria-hidden />
            <AlertDescription className="text-xs">
              {view.saveError ??
                view.warning ??
                'No profile is active, so this session lives in this tab only: it ends if the page reloads.'}
            </AlertDescription>
          </Alert>
        )}

        <div className="relative min-h-[15rem] flex-1">
          {market && state.revealed > 0 ? (
            <SimChart
              market={market}
              state={state}
              timeframe={view.timeframe}
              pick={onChartPick}
              showLevels={showLevels}
              className="h-full rounded-none border-0 md:h-full"
            />
          ) : (
            <Skeleton className="h-full w-full rounded-none" />
          )}
          {pick && (
            <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
              <p className="pointer-events-auto flex items-center gap-2 rounded-full border bg-background/95 px-3 py-1 text-xs shadow">
                Tap the chart to set {pick.label}
                <Button type="button" size="sm" variant="ghost" className="h-6 px-2" onClick={() => setPick(null)}>
                  Cancel
                </Button>
              </p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col">
            {view.guided && <GuidedCard step={view.guided} onContinue={() => controller.dismissGuided()} />}
            {view.status.kind === 'break' && (
              <BreakCard
                state={state}
                summary={view.status.summary}
                loading={false}
                onNext={() => void controller.nextMarket()}
              />
            )}
            {view.status.kind === 'ended' && <EndedCard state={state} sessionId={sessionId} />}
          </div>
        </div>

        <ClockBar controller={controller} view={view} />
      </div>

      <aside
        aria-label="Trading"
        className="flex max-h-[46dvh] min-h-0 flex-col border-t lg:max-h-none lg:w-[22rem] lg:border-l lg:border-t-0"
      >
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-0">
          <TabsList className="m-2 grid grid-cols-4">
            <TabsTrigger value="trade">Trade</TabsTrigger>
            <TabsTrigger value="position">
              Position
              {(state.position ?? stop) && <span className="ml-1 size-1.5 rounded-full bg-bull" aria-hidden />}
            </TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="log">Log</TabsTrigger>
          </TabsList>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <TabsContent value="trade">
              {playbookRef && playbook.status === 'ready' && market && !state.position && (
                <PlaybookGate
                  playbook={playbookRef}
                  definition={playbook.definition}
                  gate={gate}
                  onGate={setGate}
                  evaluation={liveEvaluation}
                  live={liveRules}
                  conceptTitle={conceptTitle}
                />
              )}
              {playbookRef && playbook.status === 'missing' && (
                <p className="mb-3 text-xs text-muted-foreground">
                  {playbookRef.name} v{playbookRef.version} is not on this device, so the ticket places orders without
                  its checklist.
                </p>
              )}
              {market ? (
                <OrderTicket
                  state={state}
                  market={market}
                  draft={ticket}
                  onDraft={setDraft}
                  picking={pick?.label ?? null}
                  onPick={applyPick}
                  onSubmit={(intent) => {
                    let check: Omit<PlaybookTradeCheck, 'orderId'> | undefined;
                    if (playbookRef && playbook.status === 'ready') {
                      const closed = gateRefusal(playbook.definition, gate);
                      if (closed) return closed;
                      check = playbook.tools.tradeCheck({
                        ref: playbookRef,
                        definition: playbook.definition,
                        ticks: gate.ticks,
                        evaluation: playbook.tools.ticketEvaluation(
                          playbook.definition,
                          market,
                          playbook.tools.ticketPlan(intent.side, intent, state, market),
                          data.gradingParams,
                        ),
                        at: state.now,
                        conceptTitle,
                      });
                    }
                    const refusal = controller.submit(intent, check);
                    if (!refusal) {
                      setTab('position');
                      if (check) setGate(EMPTY_GATE);
                    }
                    return refusal;
                  }}
                  disabled={!trading || state.position !== null}
                />
              ) : (
                <p className="text-sm text-muted-foreground">The market is loading.</p>
              )}
              {state.position && (
                <p className="mt-2 text-xs text-muted-foreground">
                  One position at a time: manage the open one on the Position tab.
                </p>
              )}
            </TabsContent>
            <TabsContent value="position">
              {market && (
                <PositionPanel
                  state={state}
                  market={market}
                  picking={pick?.label ?? null}
                  onPick={applyPick}
                  onMoveStop={(price) => controller.moveStop(price)}
                  onMoveTarget={(orderId, price) => controller.moveTarget(orderId, price)}
                  onBreakEven={() => controller.breakEven()}
                  onClose={() => controller.closePosition()}
                  onCancel={(orderId) => controller.cancel(orderId)}
                  onEdit={edit}
                  scores={view.scores}
                />
              )}
            </TabsContent>
            <TabsContent value="account">
              <AccountPanel state={state} market={market} />
            </TabsContent>
            <TabsContent value="log">
              <SessionLog state={state} market={market} onNote={(text) => controller.note(text)} />
            </TabsContent>
          </div>
        </Tabs>
      </aside>

      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End this session?"
        description={
          state.position
            ? 'The open position closes at the market and working orders are cancelled. The debrief follows.'
            : 'Working orders are cancelled. The debrief follows.'
        }
        confirmLabel="End the session"
        destructive
        requireTyping={null}
        onConfirm={() => controller.end()}
      />
    </div>
  );
}
