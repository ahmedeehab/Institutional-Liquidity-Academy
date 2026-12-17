'use client';

/**
 * A flashcard review: the queue from the FSRS engine (learning cards, due reviews, then new cards interleaved across
 * concepts), the front, the answer, and four ratings with the interval each would schedule. Every rating is saved as
 * the card's new memory and a review log in one transaction, and recorded for progress. Cram mode never touches the
 * schedule.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ContentBlocks } from '@/components/content/content-blocks';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorPanel } from '@/components/common/error-panel';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { Kbd, Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { CardStateRecord } from '@/db/records';
import type { ContentNode } from '@/engines/content';
import { buildReviewQueue } from '@/engines/srs/queue';
import { intervalLabel, nextMemory, previewMemory } from '@/engines/srs/scheduler';
import { RATINGS, type Rating, type ReviewQueueItem } from '@/engines/srs';
import { newId } from '@/lib/ids';
import { loadScopeConcepts, mergedMarkdown } from '@/lib/practice-content';
import { recordCardReview } from '@/lib/progress-record';
import { useProfileStore } from '@/stores/profile-store';
import { deckCards, deckScope, schedulableCards, type DeckCard } from '../lib/decks';
import { startOfToday } from '../lib/dates';
import type { PracticePageData } from '../types';

const RATING_LABELS: Record<Rating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };
const REQUEUE_WINDOW_MS = 20 * 60_000;

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      cards: Map<string, DeckCard>;
      states: Map<string, CardStateRecord>;
      queue: ReviewQueueItem[];
      md: Record<string, ContentNode[]>;
    };

export function ReviewSession({ data }: { data: PracticePageData }) {
  const params = useSearchParams();
  const scope = deckScope(params.get('deck'));
  const cram = params.get('cram') === '1';
  const scopeKey = JSON.stringify(scope);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const profileStatus = useProfileStore((state) => state.status);
  const [loadedState, setLoadedState] = useState<State>({ status: 'loading' });
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const shownAtRef = useRef(0);

  useEffect(() => {
    const parsed = JSON.parse(scopeKey) as ReturnType<typeof deckScope>;
    if (!data.chunks || !parsed) return;
    if (!profileId && profileStatus !== 'no-profile') return;
    let alive = true;
    void (async () => {
      const concepts = await loadScopeConcepts(data.chunks!, parsed);
      const cards = deckCards(concepts);
      const stored = profileId
        ? await getRepositories().cards.states(
            profileId,
            cards.map((card) => card.cardId),
          )
        : [];
      const states = new Map(stored.map((record) => [record.cardId, record]));
      const now = Date.now();
      const today = startOfToday(now);
      const newSeenToday = stored.filter(
        (record) =>
          record.memory.lastReview !== null &&
          record.memory.lastReview >= today &&
          record.memory.lapses === 0 &&
          record.memory.reps <= 3,
      ).length;
      const plan = buildReviewQueue(schedulableCards(cards, states), { now, cram, newSeenToday });
      if (!alive) return;
      setLoadedState({
        status: 'ready',
        cards: new Map(cards.map((card) => [card.cardId, card])),
        states,
        queue: plan.items,
        md: mergedMarkdown(concepts),
      });
      setPosition(0);
      setRevealed(false);
      shownAtRef.current = Date.now();
      setClock(Date.now());
    })().catch((error: unknown) => {
      if (alive) setLoadedState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
    });
    return () => {
      alive = false;
    };
  }, [cram, data.chunks, profileId, profileStatus, scopeKey]);

  const invalid = !data.chunks || !scope;
  const state: State = useMemo(
    () => (invalid ? { status: 'error', message: 'This deck link is not valid.' } : loadedState),
    [invalid, loadedState],
  );
  const current = state.status === 'ready' ? state.queue[position] : undefined;
  const card = current && state.status === 'ready' ? state.cards.get(current.cardId) : undefined;
  const memory = current && state.status === 'ready' ? (state.states.get(current.cardId)?.memory ?? null) : null;
  const preview = useMemo(() => (card ? previewMemory(memory, clock) : null), [card, clock, memory]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (state.status !== 'ready' || !current || !card || saving) return;
      setSaving(true);
      const now = Date.now();
      const elapsedMs = Math.min(10 * 60_000, now - shownAtRef.current);
      let queue = state.queue;
      if (!cram && profileId) {
        const after = nextMemory(memory, rating, now);
        const record: CardStateRecord = {
          id: `${profileId}:${current.cardId}`,
          profileId,
          cardId: current.cardId,
          deckId: current.deckId,
          memory: after,
          due: after.due,
          state: after.state,
          suspended: false,
          buriedUntil: null,
          updatedAt: now,
        };
        try {
          await getRepositories().cards.recordReview(record, {
            id: newId(),
            profileId,
            cardId: current.cardId,
            rating,
            reviewedAt: now,
            elapsedMs,
            before: memory,
            after,
          });
        } catch {
          // The rating still counts for this session; the next visit re-reads the stored state.
        }
        state.states.set(current.cardId, record);
        // A card still learning that is due again within the session comes back at the end.
        if (after.state !== 'review' && after.due - now <= REQUEUE_WINDOW_MS)
          queue = [...queue, { ...current, kind: 'learning', due: after.due }];
      } else if (rating === 'again') queue = [...queue, current];
      void recordCardReview({
        cardId: current.cardId,
        conceptIds: current.conceptIds,
        archetype: card.item.archetype,
        condition: card.item.condition,
        timeframe: card.item.timeframe,
        known: rating !== 'again',
        rating,
      });
      setLoadedState({ ...state, queue });
      setReviewed((value) => value + 1);
      setPosition((value) => value + 1);
      setRevealed(false);
      shownAtRef.current = Date.now();
      setClock(Date.now());
      setSaving(false);
    },
    [card, cram, current, memory, profileId, saving, state],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
      if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        void rate(RATINGS[Number(event.key) - 1]!);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rate, revealed]);

  if (state.status === 'loading')
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  if (state.status === 'error')
    return <ErrorPanel title="The deck could not be opened" message={state.message} onRetry={null} />;
  if (!current || !card)
    return (
      <EmptyState
        icon="flashcards"
        title={reviewed > 0 ? `Done: ${reviewed} cards reviewed` : 'Nothing due'}
        description={
          reviewed > 0
            ? 'Every card due in this deck has been reviewed. The schedule brings each one back when it is due.'
            : 'No card in this deck is due and today’s new cards have been introduced. Cram the deck to study anyway.'
        }
        action={{ label: 'Back to decks', href: href('flashcards') }}
      />
    );

  const front = state.md[`card.${card.item.id}.front`];
  const back = state.md[`card.${card.item.id}.back`];
  const remaining = state.queue.length - position;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="numeric flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {reviewed} reviewed · {remaining} to go{cram ? ' · cram (schedule unchanged)' : ''}
          </span>
          <span className="capitalize">{current.kind}</span>
        </div>
        <Progress value={(position / Math.max(1, state.queue.length)) * 100} aria-label="Review progress" />
      </div>
      <article className="flex min-h-56 flex-col gap-4 rounded-xl border bg-card p-5">
        <p className="text-xs text-muted-foreground">
          <Link href={href('concept', { concept: card.conceptId })} className="hover:underline">
            {card.conceptTitle}
          </Link>
        </p>
        {front ? <ContentBlocks nodes={front} className="text-lg font-medium" /> : <p>{card.item.front.markdown}</p>}
        {revealed ? (
          <div className="border-t pt-4">
            {back ? <ContentBlocks nodes={back} /> : <p>{card.item.back.markdown}</p>}
          </div>
        ) : null}
      </article>
      {revealed ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="How well did you remember it?">
          {RATINGS.map((rating, index) => (
            <Button
              key={rating}
              type="button"
              variant={rating === 'again' ? 'outline' : rating === 'good' ? 'default' : 'secondary'}
              disabled={saving}
              onClick={() => void rate(rating)}
              className="flex h-auto flex-col gap-0.5 py-2"
            >
              <span>{RATING_LABELS[rating]}</span>
              <span className="numeric text-xs opacity-80">
                {cram || !preview ? <Kbd>{index + 1}</Kbd> : intervalLabel(clock, preview[rating].due)}
              </span>
            </Button>
          ))}
        </div>
      ) : (
        <Button type="button" onClick={() => setRevealed(true)} className="self-start">
          Show answer <Kbd className="ml-1">Space</Kbd>
        </Button>
      )}
    </div>
  );
}
