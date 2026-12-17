'use client';

/**
 * A library index: its concepts with search, filters and a reliability strip across the fourteen market conditions.
 * Filtering runs in memory (the lists are small) and the filters live in the URL query, so the back button and a
 * shared link bring them back. Only classes, intents and levels that occur in the library are offered.
 */

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { SearchField } from '@/components/common/search-field';
import { ClassificationBadge } from '@/components/domain/chips';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CLASS_LABELS,
  CONDITION_LABELS,
  FAMILY_GROUP_LABELS,
  FAMILY_LABELS,
  INTENT_LABELS,
  TIER_LABELS,
} from '@/config/labels';
import { href } from '@/config/route-utils';
import type { ConceptCard } from '@/content-runtime/library-types';
import {
  INSTITUTIONAL_INTENTS,
  LIQUIDITY_CLASSES,
  MARKET_CONDITIONS,
  type ConceptFamily,
  type InstitutionalIntent,
  type LiquidityClass,
  type ReliabilityTier,
} from '@/engines/core';
import { cn } from '@/lib/cn';
import { queryList, useQuerySync } from '@/lib/hooks/use-query-sync';

const TIER_FILL: Record<ReliabilityTier, string> = { low: 'bg-bear/55', moderate: 'bg-warning/55', high: 'bg-bull/65' };
const SORT_KEYS = ['framework', 'title', 'difficulty'] as const;
type SortKey = (typeof SORT_KEYS)[number];
const LEVELS = [1, 2, 3, 4, 5] as const;

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center rounded-full border px-3 text-xs whitespace-nowrap transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-card text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

export function ConditionStrip({ tiers, className }: { tiers: ConceptCard['conditionTiers']; className?: string }) {
  return (
    <div className={cn('flex gap-0.5', className)} aria-label="Reliability by market condition">
      {MARKET_CONDITIONS.map((condition) => (
        <span
          key={condition}
          title={`${CONDITION_LABELS[condition]}: ${TIER_LABELS[tiers[condition]]}`}
          className={cn('h-1.5 flex-1 rounded-full', TIER_FILL[tiers[condition]])}
        />
      ))}
    </div>
  );
}

function ConceptTile({ card }: { card: ConceptCard }) {
  return (
    <li>
      <Link
        href={href('concept', { concept: card.id })}
        className="flex h-full flex-col gap-2 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:border-primary"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm leading-snug font-semibold">{card.title}</h3>
          <ClassificationBadge value={card.classification} />
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{card.summary}</p>
        <div className="mt-auto flex flex-col gap-2 pt-1">
          <ConditionStrip tiers={card.conditionTiers} />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{INTENT_LABELS[card.intent]}</span>
            <span aria-hidden>·</span>
            <span>Level {card.difficulty}</span>
            <span aria-hidden>·</span>
            <span>{card.estimatedMinutes} min</span>
            <span className="ml-auto numeric">{card.questionCount} Q</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

/** Question and flashcard totals for a library's concepts (page header). */
export function LibraryTotals({ cards }: { cards: ConceptCard[] }) {
  const questions = cards.reduce((sum, card) => sum + card.questionCount, 0);
  const flashcards = cards.reduce((sum, card) => sum + card.cardCount, 0);
  return (
    <span className="numeric text-xs text-muted-foreground">
      {questions} questions · {flashcards} cards
    </span>
  );
}

export function ConceptLibrary({ cards }: { cards: ConceptCard[] }) {
  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim().toLowerCase());
  const [families, setFamilies] = useState<ConceptFamily[]>([]);
  const [classes, setClasses] = useState<LiquidityClass[]>([]);
  const [intents, setIntents] = useState<InstitutionalIntent[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [sort, setSort] = useState<SortKey>('framework');

  const familyList = useMemo(() => [...new Set(cards.map((card) => card.family))], [cards]);
  const classList = useMemo(
    () => LIQUIDITY_CLASSES.filter((cls) => cards.some((card) => card.classification === cls)),
    [cards],
  );
  const intentList = useMemo(
    () => INSTITUTIONAL_INTENTS.filter((intent) => cards.some((card) => card.intent === intent)),
    [cards],
  );
  const levelList = useMemo(() => LEVELS.filter((level) => cards.some((card) => card.difficulty === level)), [cards]);

  useQuerySync(
    {
      q: text.trim(),
      family: families.join(','),
      class: classes.join(','),
      intent: intents.join(','),
      level: levels.join(','),
      sort: sort === 'framework' ? '' : sort,
    },
    (params) => {
      setText(params.get('q') ?? '');
      setFamilies(queryList(params, 'family', familyList));
      setClasses(queryList(params, 'class', classList));
      setIntents(queryList(params, 'intent', intentList));
      setLevels(queryList(params, 'level', levelList.map(String)).map(Number));
      const sortParam = params.get('sort');
      setSort(SORT_KEYS.find((key) => key === sortParam) ?? 'framework');
    },
  );
  const filtered = useMemo(() => {
    const list = cards.filter((card) => {
      if (families.length && !families.includes(card.family)) return false;
      if (classes.length && !classes.includes(card.classification)) return false;
      if (intents.length && !intents.includes(card.intent)) return false;
      if (levels.length && !levels.includes(card.difficulty)) return false;
      if (!query) return true;
      return [card.title, card.summary, ...card.aliases].some((value) => value.toLowerCase().includes(query));
    });
    if (sort === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'difficulty')
      return [...list].sort((a, b) => a.difficulty - b.difficulty || a.title.localeCompare(b.title));
    return list;
  }, [cards, families, classes, intents, levels, query, sort]);

  const filtering = families.length + classes.length + intents.length + levels.length > 0 || query.length > 0;
  const clear = () => {
    setText('');
    setFamilies([]);
    setClasses([]);
    setIntents([]);
    setLevels([]);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            value={text}
            onChange={setText}
            placeholder="Search concepts, aliases and summaries"
            label="Search the library"
            className="min-w-56"
          />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="h-9 rounded-md border bg-background px-2 text-sm text-foreground"
            >
              <option value="framework">Framework order</option>
              <option value="title">A to Z</option>
              <option value="difficulty">Difficulty</option>
            </select>
          </label>
          {filtering && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <X className="size-4" aria-hidden /> Clear
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Family">
            {familyList.map((family) => (
              <FilterChip
                key={family}
                active={families.includes(family)}
                onClick={() => setFamilies((value) => toggle(value, family))}
              >
                {FAMILY_LABELS[family]}
              </FilterChip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Classification">
            {classList.map((cls) => (
              <FilterChip
                key={cls}
                active={classes.includes(cls)}
                onClick={() => setClasses((value) => toggle(value, cls))}
              >
                {CLASS_LABELS[cls]}
              </FilterChip>
            ))}
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            {intentList.map((intent) => (
              <FilterChip
                key={intent}
                active={intents.includes(intent)}
                onClick={() => setIntents((value) => toggle(value, intent))}
              >
                {INTENT_LABELS[intent]}
              </FilterChip>
            ))}
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            {levelList.map((level) => (
              <FilterChip
                key={level}
                active={levels.includes(level)}
                onClick={() => setLevels((value) => toggle(value, level))}
              >
                Level {level}
              </FilterChip>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <p aria-live="polite">
          {filtered.length === cards.length
            ? `${cards.length} concepts`
            : `${filtered.length} of ${cards.length} concepts`}
        </p>
        <span className="inline-flex items-center gap-2 text-xs">
          Reliability strip:
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-bull/65" /> high
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-warning/55" /> moderate
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-bear/55" /> low
          </span>
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No concept matches these filters.
        </p>
      ) : filtering || sort !== 'framework' ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((card) => (
            <ConceptTile key={card.id} card={card} />
          ))}
        </ul>
      ) : (
        familyList.map((family) => {
          const members = filtered.filter((card) => card.family === family);
          return (
            <section key={family} aria-labelledby={`family-${family}`} className="flex flex-col gap-3">
              <h2 id={`family-${family}`} className="flex items-baseline gap-2 text-base font-semibold">
                {FAMILY_GROUP_LABELS[family]}
                <Badge variant="muted" className="numeric">
                  {members.length}
                </Badge>
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {members.map((card) => (
                  <ConceptTile key={card.id} card={card} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
