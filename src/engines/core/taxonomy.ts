/**
 * Canonical vocabularies from the specification.
 *
 * Every list here is the single source of truth: content schemas, engines, quizzes and the UI
 * all derive their unions from these constants.
 */

// ---- Curriculum domains (Primary Objective, 13) ------------------------------

export const DOMAIN_IDS = [
  'ict-concepts',
  'smart-money-concepts',
  'market-structure',
  'liquidity-engineering',
  'engineered-liquidity',
  'institutional-order-flow',
  'trade-execution',
  'session-behavior',
  'market-manipulation',
  'risk-management',
  'pattern-recognition',
  'multi-timeframe-analysis',
  'institutional-delivery-models',
] as const;
export type DomainId = (typeof DOMAIN_IDS)[number];

// ---- Concept families ------------------------------------------------------------

export const CONCEPT_FAMILIES = [
  'engineered-liquidity',
  'creation-model',
  'manipulation-model',
  'advanced-liquidity',
  'structure',
  'candle',
  'pd-array',
  'pattern',
  'structural-inducement',
  'pool-inducement',
  'poi-inducement',
  'trap-inducement',
  'ict-model',
  'array-entry',
  'session-model',
  'reversal-model',
  'htf-reversal',
  'trend-continuation',
  'killzone-model',
  'confluence-stack',
  'time-session',
  'smt',
  'delivery-model',
  'execution',
  'risk',
  'mtf',
] as const;
export type ConceptFamily = (typeof CONCEPT_FAMILIES)[number];

// ---- Libraries: the concept catalogues the app presents -----------------------------

export const LIBRARY_IDS = [
  'liquidity',
  'price-action',
  'inducement',
  'sessions',
  'entry-models',
  'a-plus-models',
] as const;
export type LibraryId = (typeof LIBRARY_IDS)[number];

/** Which families each library shows, in display order. Families not listed belong to later modules. */
export const LIBRARY_FAMILIES = {
  liquidity: ['engineered-liquidity', 'creation-model', 'manipulation-model', 'advanced-liquidity'],
  'price-action': ['structure', 'candle', 'pd-array', 'pattern'],
  inducement: ['structural-inducement', 'pool-inducement', 'poi-inducement', 'trap-inducement'],
  sessions: ['time-session', 'smt', 'mtf'],
  'entry-models': ['ict-model', 'array-entry', 'session-model', 'reversal-model'],
  'a-plus-models': ['htf-reversal', 'trend-continuation', 'killzone-model', 'confluence-stack'],
} as const satisfies Record<LibraryId, readonly ConceptFamily[]>;

/** The library a family belongs to, or null for families no library shows yet. */
export function libraryOfFamily(family: ConceptFamily): LibraryId | null {
  for (const library of LIBRARY_IDS) {
    if ((LIBRARY_FAMILIES[library] as readonly ConceptFamily[]).includes(family)) return library;
  }
  return null;
}

// ---- Market conditions (union of the two spec lists, 14) --------------------

export const MARKET_CONDITIONS = [
  'bull',
  'bear',
  'sideways',
  'trending',
  'volatile',
  'low-volatility',
  'high-volatility',
  'news',
  'session-open',
  'session-transition',
  'liquidity-crisis',
  'expansion',
  'compression',
  'correlation-divergence',
] as const;
export type MarketCondition = (typeof MARKET_CONDITIONS)[number];

// ---- Example archetypes (9) --------------------------------------------------------

export const EXAMPLE_ARCHETYPES = [
  'clean',
  'complex',
  'messy',
  'failed',
  'trap',
  'advanced',
  'multi-timeframe',
  'multi-liquidity',
  'multi-inducement',
] as const;
export type ExampleArchetype = (typeof EXAMPLE_ARCHETYPES)[number];

// ---- Global classification system (5) ------------------------------------------

export const LIQUIDITY_CLASSES = ['sweep', 'grab', 'reclaim', 'breakout', 'hybrid'] as const;
export type LiquidityClass = (typeof LIQUIDITY_CLASSES)[number];

export const BASE_LIQUIDITY_CLASSES = ['sweep', 'grab', 'reclaim', 'breakout'] as const;
/** A non-hybrid class; hybrids are sequences of these. */
export type BaseLiquidityClass = (typeof BASE_LIQUIDITY_CLASSES)[number];

export const INSTITUTIONAL_INTENTS = [
  'accumulate',
  'distribute',
  'induce',
  'rebalance',
  'expand',
  'defend',
  'transfer',
] as const;
export type InstitutionalIntent = (typeof INSTITUTIONAL_INTENTS)[number];

export const RELIABILITY_TIERS = ['low', 'moderate', 'high'] as const;
export type ReliabilityTier = (typeof RELIABILITY_TIERS)[number];

// ---- Global comparison engine (6 pairs × 10 dimensions) -----------------------

export const COMPARISON_PAIRS = [
  { id: 'sweep-vs-grab', a: 'sweep', b: 'grab' },
  { id: 'sweep-vs-reclaim', a: 'sweep', b: 'reclaim' },
  { id: 'sweep-vs-breakout', a: 'sweep', b: 'breakout' },
  { id: 'grab-vs-reclaim', a: 'grab', b: 'reclaim' },
  { id: 'grab-vs-breakout', a: 'grab', b: 'breakout' },
  { id: 'reclaim-vs-breakout', a: 'reclaim', b: 'breakout' },
] as const satisfies readonly { id: string; a: BaseLiquidityClass; b: BaseLiquidityClass }[];

export const COMPARISON_PAIR_IDS = [
  'sweep-vs-grab',
  'sweep-vs-reclaim',
  'sweep-vs-breakout',
  'grab-vs-reclaim',
  'grab-vs-breakout',
  'reclaim-vs-breakout',
] as const;
export type ComparisonPairId = (typeof COMPARISON_PAIR_IDS)[number];

/**
 * A lookalike comparison between two concepts (content/comparisons/lookalikes.yaml), `<conceptA>-vs-<conceptB>`.
 * Concept ids never contain "-vs-", so the id splits back into its two concepts.
 */
export type LookalikePairId = `${string}-vs-${string}`;

export function lookalikePairId(a: string, b: string): LookalikePairId {
  return `${a}-vs-${b}`;
}

/** The two concept ids of a lookalike pair id, or null if the id is not of that form. */
export function parseLookalikePairId(id: string): [string, string] | null {
  const parts = id.split('-vs-');
  return parts.length === 2 && parts[0] && parts[1] ? [parts[0], parts[1]] : null;
}

export const COMPARISON_DIMENSIONS = [
  'smart-money-objective',
  'candle-behavior',
  'structure-behavior',
  'liquidity-objective',
  'confirmation',
  'invalidation',
  'entry',
  'stop-placement',
  'target-logic',
  'failure-conditions',
] as const;
export type ComparisonDimension = (typeof COMPARISON_DIMENSIONS)[number];

// ---- Multi-timeframe relationships (6) -----------------------------------------

export const MTF_RELATIONSHIPS = ['nesting', 'alignment', 'stacking', 'chaining', 'conflict', 'confluence'] as const;
export type MtfRelationshipType = (typeof MTF_RELATIONSHIPS)[number];

// ---- Liquidity geometry vocabulary -------------------------------------------------

export const LIQUIDITY_SIDES = ['buy-side', 'sell-side'] as const;
export type LiquiditySide = (typeof LIQUIDITY_SIDES)[number];

export const LIQUIDITY_TIERS = ['internal', 'external'] as const;
export type LiquidityTier = (typeof LIQUIDITY_TIERS)[number];

export const PD_ZONES = ['premium', 'equilibrium', 'discount'] as const;
export type PdZone = (typeof PD_ZONES)[number];

// ---- The 48 framework concepts (Engineered Liquidity Framework) ---------------

export const ENGINEERED_LIQUIDITY_CONCEPTS = [
  'buy-side-liquidity',
  'sell-side-liquidity',
  'engineered-liquidity',
  'engineered-buy-side-liquidity',
  'engineered-sell-side-liquidity',
  'engineered-equal-highs',
  'engineered-equal-lows',
  'engineered-double-tops',
  'engineered-double-bottoms',
  'engineered-range-liquidity',
  'engineered-consolidation-liquidity',
  'engineered-trendline-liquidity',
  'engineered-channel-liquidity',
  'engineered-session-liquidity',
  'engineered-internal-liquidity',
  'engineered-external-liquidity',
  'internal-range-liquidity',
  'external-range-liquidity',
  'engineered-premium-liquidity',
  'engineered-discount-liquidity',
] as const;

export const LIQUIDITY_CREATION_MODELS = [
  'liquidity-generation',
  'liquidity-manufacturing',
  'liquidity-accumulation',
  'liquidity-distribution',
  'liquidity-attraction',
  'draw-on-liquidity',
  'liquidity-delivery',
  'liquidity-migration',
  'liquidity-transfer',
  'liquidity-harvesting',
  'liquidity-conversion',
  'liquidity-reallocation',
] as const;

export const MANIPULATION_MODELS = [
  'stop-hunts',
  'liquidity-sweeps',
  'liquidity-grabs',
  'liquidity-reclaims',
  'liquidity-breakouts',
  'false-breakouts',
  'distribution-campaigns',
  'accumulation-campaigns',
  'failure-auctions',
  'engineered-inducement',
  'engineered-reaction-points',
] as const;

export const ADVANCED_LIQUIDITY_CONCEPTS = [
  'internal-to-external-transfers',
  'external-to-internal-transfers',
  'liquidity-cascades',
  'liquidity-cycling',
  'liquidity-chains',
  'algorithmic-delivery',
  'delivery-imbalances',
  'liquidity-voids',
  'engineered-fair-value-gaps',
  'engineered-inverse-fair-value-gaps',
  'engineered-breakers',
  'engineered-order-blocks',
  'engineered-mitigation-blocks',
] as const;

export const FRAMEWORK_CONCEPT_GROUPS = {
  'engineered-liquidity': ENGINEERED_LIQUIDITY_CONCEPTS,
  'creation-model': LIQUIDITY_CREATION_MODELS,
  'manipulation-model': MANIPULATION_MODELS,
  'advanced-liquidity': ADVANCED_LIQUIDITY_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const FRAMEWORK_CONCEPT_IDS = [
  ...ENGINEERED_LIQUIDITY_CONCEPTS,
  ...LIQUIDITY_CREATION_MODELS,
  ...MANIPULATION_MODELS,
  ...ADVANCED_LIQUIDITY_CONCEPTS,
] as const;
export type FrameworkConceptId = (typeof FRAMEWORK_CONCEPT_IDS)[number];

// ---- The 30 price action concepts (Price Action Library, Phase 5) ----------------

export const MARKET_STRUCTURE_CONCEPTS = [
  'swing-points',
  'trend-structure',
  'break-of-structure',
  'internal-bos',
  'external-bos',
  'change-of-character',
  'market-structure-shift',
  'internal-external-structure',
  'weak-highs-lows',
  'strong-highs-lows',
  'dealing-ranges',
  'displacement',
  'price-expansion',
  'price-compression',
  'repricing',
  'retracements-ote',
] as const;

export const CANDLE_BEHAVIOR_CONCEPTS = [
  'candle-anatomy',
  'rejection-wicks',
  'engulfing-candles',
  'inside-bars',
  'outside-bars',
  'doji-indecision',
  'star-reversals',
  'candle-range-theory',
] as const;

export const PRICE_DELIVERY_ARRAY_CONCEPTS = [
  'balanced-price-range',
  'volume-imbalances',
  'opening-gaps',
  'consequent-encroachment',
  'rejection-blocks',
  'propulsion-blocks',
] as const;

export const PRICE_PATTERN_CONCEPTS = [
  'head-and-shoulders',
  'triple-tops-bottoms',
  'triangles',
  'wedges',
  'flags-pennants',
  'quasimodo',
  'three-drives',
] as const;

export const PRICE_ACTION_CONCEPT_GROUPS = {
  structure: MARKET_STRUCTURE_CONCEPTS,
  candle: CANDLE_BEHAVIOR_CONCEPTS,
  'pd-array': PRICE_DELIVERY_ARRAY_CONCEPTS,
  pattern: PRICE_PATTERN_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const PRICE_ACTION_CONCEPT_IDS = [
  ...MARKET_STRUCTURE_CONCEPTS,
  ...CANDLE_BEHAVIOR_CONCEPTS,
  ...PRICE_DELIVERY_ARRAY_CONCEPTS,
  ...PRICE_PATTERN_CONCEPTS,
] as const;
export type PriceActionConceptId = (typeof PRICE_ACTION_CONCEPT_IDS)[number];

// ---- The 20 inducement concepts (Inducement Library, Phase 6) --------------------

export const STRUCTURAL_INDUCEMENT_CONCEPTS = [
  'structural-inducement',
  'inducement-idm',
  'valid-pullback',
  'inducement-shift',
  'fake-bos',
  'fake-choch',
  'candle-inducement',
] as const;

export const POOL_INDUCEMENT_CONCEPTS = [
  'equal-level-inducement',
  'trendline-inducement',
  'inducement-ladder',
  'compression-inducement',
  'session-inducement',
] as const;

export const POI_INDUCEMENT_CONCEPTS = [
  'decisional-poi',
  'extreme-poi',
  'order-block-inducement',
  'fvg-inducement',
  'ote-inducement',
] as const;

export const TRAP_INDUCEMENT_CONCEPTS = [
  'confirmation-trap',
  'counter-trend-inducement',
  'news-inducement',
  'smt-inducement',
  'two-sided-inducement',
  'algorithmic-inducement',
] as const;

export const INDUCEMENT_CONCEPT_GROUPS = {
  'structural-inducement': STRUCTURAL_INDUCEMENT_CONCEPTS,
  'pool-inducement': POOL_INDUCEMENT_CONCEPTS,
  'poi-inducement': POI_INDUCEMENT_CONCEPTS,
  'trap-inducement': TRAP_INDUCEMENT_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const INDUCEMENT_CONCEPT_IDS = [
  ...STRUCTURAL_INDUCEMENT_CONCEPTS,
  ...POOL_INDUCEMENT_CONCEPTS,
  ...POI_INDUCEMENT_CONCEPTS,
  ...TRAP_INDUCEMENT_CONCEPTS,
] as const;
export type InducementConceptId = (typeof INDUCEMENT_CONCEPT_IDS)[number];

// ---- The 20 entry models (Entry Models library, Phase 7) -----------------------------

export const ICT_MODEL_CONCEPTS = [
  'ict-2022-model',
  'silver-bullet',
  'unicorn-model',
  'turtle-soup',
  'ote-entry-model',
  'venom-model',
  'cisd',
] as const;

export const ARRAY_ENTRY_CONCEPTS = [
  'order-block-entry',
  'breaker-entry',
  'fvg-ce-entry',
  'ifvg-entry',
  'bpr-entry',
] as const;

export const SESSION_MODEL_CONCEPTS = [
  'london-open-model',
  'ny-open-model',
  'london-close-reversal',
  'power-of-three-daily',
  'ny-pm-continuation',
] as const;

export const REVERSAL_MODEL_CONCEPTS = [
  'market-maker-buy-model',
  'crt-entry-model',
  'smt-reversal-model',
  'breakout-retest-model',
  'refined-entry-model',
] as const;

export const ENTRY_MODEL_CONCEPT_GROUPS = {
  'ict-model': ICT_MODEL_CONCEPTS,
  'array-entry': ARRAY_ENTRY_CONCEPTS,
  'session-model': SESSION_MODEL_CONCEPTS,
  'reversal-model': REVERSAL_MODEL_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const ENTRY_MODEL_CONCEPT_IDS = [
  ...ICT_MODEL_CONCEPTS,
  ...ARRAY_ENTRY_CONCEPTS,
  ...SESSION_MODEL_CONCEPTS,
  ...REVERSAL_MODEL_CONCEPTS,
] as const;
export type EntryModelConceptId = (typeof ENTRY_MODEL_CONCEPT_IDS)[number];

// ---- A+ Trade Models (Phase 8): entry models graded by the house rubric, in four families ------------------------

export const HTF_REVERSAL_CONCEPTS = [
  'a-plus-htf-poi-reversal',
  'a-plus-smt-reversal',
  'a-plus-turtle-soup',
  'a-plus-market-maker-reversal',
  'a-plus-ifvg-reversal',
] as const;

export const TREND_CONTINUATION_CONCEPTS = [
  'a-plus-ote-continuation',
  'a-plus-idm-continuation',
  'a-plus-breakout-retest',
  'a-plus-reclaim-continuation',
  'a-plus-ny-continuation',
] as const;

export const KILLZONE_MODEL_CONCEPTS = [
  'a-plus-judas-swing',
  'a-plus-silver-bullet',
  'a-plus-ny-open-reversal',
  'a-plus-power-of-three',
  'a-plus-london-close-reversal',
] as const;

export const CONFLUENCE_STACK_CONCEPTS = [
  'a-plus-unicorn-smt',
  'a-plus-triple-confluence',
  'a-plus-extreme-poi',
  'a-plus-news-sweep',
  'a-plus-crt-reversal',
] as const;

export const A_PLUS_MODEL_CONCEPT_GROUPS = {
  'htf-reversal': HTF_REVERSAL_CONCEPTS,
  'trend-continuation': TREND_CONTINUATION_CONCEPTS,
  'killzone-model': KILLZONE_MODEL_CONCEPTS,
  'confluence-stack': CONFLUENCE_STACK_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const A_PLUS_MODEL_CONCEPT_IDS = [
  ...HTF_REVERSAL_CONCEPTS,
  ...TREND_CONTINUATION_CONCEPTS,
  ...KILLZONE_MODEL_CONCEPTS,
  ...CONFLUENCE_STACK_CONCEPTS,
] as const;
export type APlusModelConceptId = (typeof A_PLUS_MODEL_CONCEPT_IDS)[number];

// ---- Sessions, SMT and timeframes (v1.0): the time, correlation and multi-timeframe concepts --------------------------

export const TIME_SESSION_CONCEPTS = [
  'asian-session',
  'london-session',
  'new-york-session',
  'killzones',
  'midnight-open',
  'judas-swing',
  'session-manipulation',
] as const;

export const SMT_CONCEPTS = ['smt-divergence', 'smt-continuation', 'correlated-pair-analysis'] as const;

export const MTF_LIQUIDITY_CONCEPTS = [
  'liquidity-nesting',
  'liquidity-stacking',
  'liquidity-alignment',
  'liquidity-conflict',
] as const;

export const SESSIONS_CONCEPT_GROUPS = {
  'time-session': TIME_SESSION_CONCEPTS,
  smt: SMT_CONCEPTS,
  mtf: MTF_LIQUIDITY_CONCEPTS,
} as const satisfies Partial<Record<ConceptFamily, readonly string[]>>;

export const SESSIONS_CONCEPT_IDS = [...TIME_SESSION_CONCEPTS, ...SMT_CONCEPTS, ...MTF_LIQUIDITY_CONCEPTS] as const;
export type SessionsConceptId = (typeof SESSIONS_CONCEPT_IDS)[number];

/** Every concept a library must ship, by library (the compiler fails if one is missing). */
export const LIBRARY_CONCEPT_GROUPS = {
  liquidity: FRAMEWORK_CONCEPT_GROUPS,
  'price-action': PRICE_ACTION_CONCEPT_GROUPS,
  inducement: INDUCEMENT_CONCEPT_GROUPS,
  sessions: SESSIONS_CONCEPT_GROUPS,
  'entry-models': ENTRY_MODEL_CONCEPT_GROUPS,
  'a-plus-models': A_PLUS_MODEL_CONCEPT_GROUPS,
} as const;

// ---- Curriculum tracks (Blueprint §9.3) -----------------------------------------

export const CURRICULUM_TRACK_IDS = [
  'market-mechanics-and-structure',
  'engineered-liquidity',
  'liquidity-creation-models',
  'manipulation-and-classification',
  'pd-arrays-and-advanced-liquidity',
  'time-sessions-and-delivery-models',
  'multi-timeframe-analysis',
  'market-conditions',
  'execution-risk-and-psychology',
  'capstone',
] as const;
export type CurriculumTrackId = (typeof CURRICULUM_TRACK_IDS)[number];

// ---- Editorial status ----------------------------------------------------------------

export const CONTENT_STATUSES = ['draft', 'review', 'published'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
