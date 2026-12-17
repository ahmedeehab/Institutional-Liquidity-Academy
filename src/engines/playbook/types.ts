/**
 * Playbook engine (Blueprint §18): a playbook is a versioned set of rule trees over a typed feature registry. The
 * builder renders its pickers from the registry, the evaluator turns a feature snapshot into pass, fail or unknown with
 * reasons, the validator checks a definition on every edit, and the scanner tests a version on generated markets. The
 * simulator evaluates the same rules live, and the journal reads them from what an entry records.
 */

import type {
  AtrMultiple,
  BooleanTree,
  ConceptId,
  Direction,
  ExampleArchetype,
  Fraction,
  InstrumentSymbol,
  MarketCondition,
  Markdown,
  OrderId,
  Percent,
  PlaybookVersionId,
  Price,
  RMultiple,
  ScenarioRef,
  TimeframeId,
  UtcMs,
} from '../core';
import type { OrderType } from '../execution/types';
import type { RateEstimate } from '../statistics/types';

// ---- Feature registry --------------------------------------------------------------------------------

/** The registry's groups, in the order the builder lists them. */
export const FEATURE_GROUPS = ['context', 'time', 'liquidity', 'structure', 'entry', 'risk', 'setup'] as const;
export type FeatureGroup = (typeof FEATURE_GROUPS)[number];

export const FEATURE_KEYS = [
  // Context
  'trade.direction',
  'htf.bias',
  'htf.withBias',
  'condition.labels',
  'draw.real',
  // Time
  'time.weekday',
  'entry.windows',
  'take.windows',
  'news.minutesAway',
  // Liquidity
  'take.class',
  'take.tier',
  'take.poolType',
  'take.stopSide',
  'take.meaningful',
  'take.score',
  'take.inducementCleared',
  'take.minutesAgo',
  'take.extremeHeld',
  // Structure
  'shift.confirmed',
  'shift.structureBreak',
  'shift.bodyAtr',
  'smt.divergence',
  'entry.afterConfirmation',
  // Entry
  'entry.retracement',
  'entry.inDiscount',
  'entry.inOte',
  'entry.pdArrays',
  'entry.confluence',
  // Risk
  'risk.plannedR',
  'risk.stopBeyondSweep',
  'risk.percent',
  'account.tradesToday',
  // Setup
  'setup.concepts',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type FeatureValueType = 'boolean' | 'number' | 'enum' | 'enum-list';

/**
 * `is` compares a yes-or-no feature; `in` and `not-in` take a set of values (for a list feature: any of them is there,
 * or none is); the rest compare numbers, `between` inclusively.
 */
export const FEATURE_OPERATORS = ['is', 'in', 'not-in', 'gt', 'gte', 'lt', 'lte', 'between'] as const;
export type FeatureOperator = (typeof FEATURE_OPERATORS)[number];

/** A condition's value: a boolean for `is`, a set for `in`/`not-in`, a number, or an inclusive range. */
export type FeatureValue = boolean | number | string[] | [number, number];

/** Where a feature can be read: a scan of generated markets, the simulator's live market, a journal entry. */
export const FEATURE_SOURCES = ['scan', 'simulator', 'journal'] as const;
export type FeatureSource = (typeof FEATURE_SOURCES)[number];

export interface FeatureOption {
  value: string;
  label: string;
}

/** A registry entry: the builder renders its pickers from it and the evaluator dispatches on it. */
export interface FeatureDefinition {
  key: FeatureKey;
  group: FeatureGroup;
  /** Short label for pickers: "Daily bias". */
  label: string;
  /** The feature in a sentence: "the daily bias". */
  noun: string;
  /** How it is measured, in a sentence or two. */
  description: string;
  valueType: FeatureValueType;
  /** Allowed values of an enum feature; null for other types and for values the library supplies (concepts). */
  options: readonly FeatureOption[] | null;
  /** Enum values that come from the library rather than the registry. */
  optionSource: 'concepts' | null;
  unit: string | null;
  operators: readonly FeatureOperator[];
  /** Bounds a sensible value stays within (numbers). */
  range: readonly [number, number] | null;
  step: number | null;
  sources: Readonly<Record<FeatureSource, boolean>>;
  /** How a yes-or-no feature reads as a statement, either way: "Trades with the daily bias". */
  statements: { yes: string; no: string } | null;
}

/** A feature that left the registry, and what a playbook still using it should do. */
export interface RetiredFeature {
  key: string;
  retiredIn: string;
  reason: string;
  replacement: FeatureKey | null;
}

export interface FeatureCondition {
  feature: FeatureKey;
  operator: FeatureOperator;
  value: FeatureValue;
}

export type PlaybookRule = BooleanTree<FeatureCondition>;

/** A feature's reading: a string for an enum, a list for an enum list; null where the source cannot say. */
export type SnapshotValue = boolean | number | string | string[] | null;

/** Feature values at one moment. A missing or null key is unknown: rules on it are neither met nor failed. */
export type FeatureSnapshot = Partial<Record<FeatureKey, SnapshotValue>>;

// ---- Playbook definition ---------------------------------------------------------------------------------

export const ENTRY_MODELS = [
  'fvg-consequent-encroachment',
  'fvg-edge',
  'order-block-mean-threshold',
  'breaker-retest',
  'ote',
  'market-on-confirmation',
  'limit-at-level',
] as const;
export type EntryModel = (typeof ENTRY_MODELS)[number];

export const STOP_ANCHORS = ['sweep-extreme', 'structure-invalidation', 'pd-array-edge', 'fixed-atr'] as const;
export type StopAnchor = (typeof STOP_ANCHORS)[number];

export interface StopRule {
  anchor: StopAnchor;
  /** Added beyond the anchor in ticks (the instrument's tick size). */
  bufferTicks: number | null;
  /** Added beyond the anchor in ATR (for `fixed-atr`, the stop's whole distance from the entry). */
  bufferAtr: AtrMultiple | null;
}

export const TARGET_KINDS = ['internal-to-external', 'opposing-pool', 'fixed-r', 'session-extreme'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

/** A target and the share of the position it closes; the last target closes what is left. */
export type TargetRule =
  | { kind: 'internal-to-external'; fraction: Fraction }
  | { kind: 'opposing-pool'; fraction: Fraction }
  | { kind: 'fixed-r'; r: RMultiple; fraction: Fraction }
  | { kind: 'session-extreme'; fraction: Fraction };

export const MANAGEMENT_KINDS = ['break-even', 'partial', 'trail', 'time-stop'] as const;
export type ManagementKind = (typeof MANAGEMENT_KINDS)[number];

export type ManagementRule =
  | { kind: 'break-even'; atR: RMultiple }
  | { kind: 'partial'; atR: RMultiple; fraction: Fraction }
  | { kind: 'trail'; method: 'structure' | 'atr'; atrMultiple: AtrMultiple | null }
  | { kind: 'time-stop'; bars: number; timeframe: TimeframeId };

export interface ChecklistItem {
  id: string;
  text: string;
  /** `rule`: written from a rule or a trade setting, and rewritten when it changes; `custom`: the trader's own. */
  source: 'rule' | 'custom';
  /** Where a rule item comes from: "trigger/0", "risk.stop". */
  rulePath: string | null;
}

export interface PlaybookExampleRef {
  type: 'scenario' | 'journal-entry';
  /** A generated market: opens on its concept's examples tab. */
  scenario: ScenarioRef | null;
  conceptId: ConceptId | null;
  entryId: string | null;
  caption: string;
  addedAt: UtcMs;
}

export interface PlaybookDefinition {
  meta: {
    name: string;
    description: Markdown;
    instruments: InstrumentSymbol[];
    timeframes: TimeframeId[];
    /** The library setups the playbook trades; a scan draws its markets from them. */
    conceptIds: ConceptId[];
    tags: string[];
  };
  context: PlaybookRule;
  time: PlaybookRule;
  liquidity: PlaybookRule;
  trigger: PlaybookRule;
  entry: { model: EntryModel; orderType: OrderType; rule: PlaybookRule };
  risk: {
    stop: StopRule | null;
    riskPercent: Percent;
    maxTradesPerSession: number | null;
    minPlannedR: RMultiple | null;
  };
  targets: TargetRule[];
  management: ManagementRule[];
  /** What cancels the setup: it matches when the setup is off. An empty tree never cancels. */
  invalidation: PlaybookRule;
  checklist: ChecklistItem[];
  examples: PlaybookExampleRef[];
}

export const PLAYBOOK_SECTIONS = [
  'meta',
  'context',
  'time',
  'liquidity',
  'trigger',
  'entry',
  'risk',
  'targets',
  'management',
  'invalidation',
  'checklist',
  'examples',
] as const;
export type PlaybookSection = (typeof PLAYBOOK_SECTIONS)[number];

/** The sections that hold a rule tree (the entry's tree is `entry.rule`). */
export const RULE_SECTIONS = ['context', 'time', 'liquidity', 'trigger', 'entry', 'invalidation'] as const;
export type RuleSection = (typeof RULE_SECTIONS)[number];

/**
 * The sections a setup is judged on: the rule trees, and the risk settings that act as rules (the minimum reward and
 * the most trades a day), in playbook order.
 */
export const EVALUATED_SECTIONS = ['context', 'time', 'liquidity', 'trigger', 'entry', 'risk', 'invalidation'] as const;
export type EvaluatedSection = (typeof EVALUATED_SECTIONS)[number];

/** The sections a setup must pass; the invalidation must not match. */
export const REQUIRED_SECTIONS = ['context', 'time', 'liquidity', 'trigger', 'entry', 'risk'] as const;

// ---- Evaluation ------------------------------------------------------------------------------------------

export type Verdict = 'pass' | 'fail' | 'unknown';

export interface ConditionResult {
  section: EvaluatedSection;
  /** Path of the leaf inside its section's tree: "0", "1.2". */
  path: string;
  condition: FeatureCondition;
  verdict: Verdict;
  actual: SnapshotValue | undefined;
  /** Whether the leaf sits under an odd number of `not`s (its verdict is inverted in the tree). */
  negated: boolean;
}

export interface RuleEvaluation {
  verdict: Verdict;
  leaves: ConditionResult[];
}

export interface PlaybookEvaluation {
  sections: Record<EvaluatedSection, RuleEvaluation>;
  /** Whether the invalidation matched: `pass` means the setup is cancelled. */
  invalidated: Verdict;
  /** The setup is valid: every required section passes and the invalidation does not match. */
  verdict: Verdict;
  /** Leaves that decided a failure: failed conditions of failing sections, and invalidation conditions that matched. */
  failures: ConditionResult[];
  /** Leaves the source could not read. */
  unknowns: ConditionResult[];
}

// ---- Validation -------------------------------------------------------------------------------------------

export const VALIDATION_CODES = [
  'missing-name',
  'contradiction',
  'unreachable',
  'missing-stop',
  'missing-invalidation',
  'target-below-min-r',
  'no-targets',
  'target-fractions',
  'unknown-feature',
  'retired-feature',
  'invalid-operator',
  'invalid-value',
  'empty-section',
  'duplicate-condition',
  'high-risk',
  'target-order',
  'management-order',
] as const;
export type ValidationCode = (typeof VALIDATION_CODES)[number];

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: ValidationCode;
  message: string;
  section: PlaybookSection;
  /** Where in the definition: "trigger/0.1", "targets/2", "risk.stop". */
  path: string;
}

// ---- Scanning ---------------------------------------------------------------------------------------------

/** One generated market a scan plays: a library setup in a condition, archetype and seed. */
export interface ScanCell {
  conceptId: ConceptId;
  condition: MarketCondition;
  archetype: ExampleArchetype;
  seed: number;
  generatorVersion: string;
}

export const SCAN_MISS_REASONS = ['no-setup', 'no-entry', 'rules', 'invalidated', 'no-target'] as const;
export type ScanMissReason = (typeof SCAN_MISS_REASONS)[number];

export type TradeOutcome = 'win' | 'loss' | 'scratch' | 'open';

/** The playbook's own trade on a setup, walked bar by bar. */
export interface PlaybookTrade {
  direction: Direction;
  entryTime: UtcMs;
  entry: Price;
  stop: Price;
  /** Target prices in order, with the share each closes. */
  targets: { price: Price; fraction: Fraction }[];
  plannedR: RMultiple;
  rMultiple: RMultiple;
  outcome: TradeOutcome;
  exitTime: UtcMs | null;
  exitReason: 'stop' | 'target' | 'break-even' | 'time-stop' | 'trail' | 'open';
}

export interface ScanOccurrence {
  cell: ScanCell;
  trade: PlaybookTrade;
  /** The trading session of the entry ("London"…). */
  session: string;
  /** Rules the source could not judge (scans read every feature but the account's). */
  unknown: number;
}

export interface ScanMiss {
  cell: ScanCell;
  reason: ScanMissReason;
  section: EvaluatedSection | null;
  /** The first failing condition, in words. */
  detail: string;
  /** The trade the setup would have given (for the baseline), when one could be built. */
  trade: PlaybookTrade | null;
}

export interface ScanStats {
  n: number;
  wins: number;
  losses: number;
  scratches: number;
  open: number;
  winRate: RateEstimate | null;
  expectancyR: RMultiple | null;
  totalR: RMultiple;
}

export interface ScanSummary {
  /** The version scanned, or null for a draft. */
  versionId: string | null;
  scannedAt: UtcMs;
  generatorVersion: string;
  seed: number;
  markets: number;
  /** Markets whose setup gave a trade (an entry and a target). */
  setups: number;
  occurrences: ScanOccurrence[];
  misses: ScanMiss[];
  stats: ScanStats;
  /** Every setup traded the playbook's way, rules or not: what the rules add. */
  baseline: ScanStats;
  /** How many setups each section turned away (the first that failed). */
  rejectedBy: Partial<Record<EvaluatedSection, number>>;
  byCondition: Partial<Record<MarketCondition, ScanStats>>;
  bySession: Record<string, ScanStats>;
}

// ---- Simulator checks -----------------------------------------------------------------------------------

/**
 * What the ticket recorded when an entry was placed under a playbook (R66): the checklist as ticked and the rules on
 * the market at that moment. Kept with the session by the entry order, so the debrief and the journal capture find
 * each trade's check through its first entry fill.
 */
export interface PlaybookTradeCheck {
  orderId: OrderId;
  versionId: PlaybookVersionId;
  at: UtcMs;
  ticks: Record<string, boolean>;
  /** Share of the checklist ticked (0–100); null when the checklist is empty. */
  checklist: Percent | null;
  /** The rules read on the market at the ticket. */
  verdict: Verdict;
  /** The conditions the setup failed, in words. */
  failed: string[];
  /** Conditions the market could not tell. */
  unknown: number;
  /** Placed with the checklist not fully ticked. */
  override: boolean;
}

// ---- Statistics per version -----------------------------------------------------------------------------

/** Journal entries by kind (live, backtest, simulator) and the latest scan of generated markets. */
export const STAT_SOURCES = ['live', 'backtest', 'sim', 'scan'] as const;
export type StatSource = (typeof STAT_SOURCES)[number];

export interface VersionStats {
  versionId: string;
  source: StatSource;
  n: number;
  winRate: RateEstimate | null;
  expectancyR: RMultiple | null;
  /** Mean share of the checklist met (0–100) over trades that filled it in. */
  checklist: Percent | null;
  /** Share of trades whose recorded context passed every rule the journal could judge (0–100). */
  rules: Percent | null;
  byCondition: Partial<Record<MarketCondition, { n: number; winRate: RateEstimate | null }>>;
  bySession: Record<string, { n: number; winRate: RateEstimate | null }>;
}

// ---- Exchange ------------------------------------------------------------------------------------------------

export const PLAYBOOK_EXPORT_FORMAT = 'ila-playbook';
export const PLAYBOOK_EXPORT_VERSION = 1;

export interface ExportedPlaybookVersion {
  version: number;
  changelog: string;
  createdAt: string;
  definition: PlaybookDefinition;
}

export interface PlaybookExport {
  format: typeof PLAYBOOK_EXPORT_FORMAT;
  version: typeof PLAYBOOK_EXPORT_VERSION;
  exportedAt: string;
  /** The registry the rules were written against. */
  registryVersion: string;
  playbook: { name: string; status: string; tags: string[]; templateId: string | null };
  versions: ExportedPlaybookVersion[];
  draft: PlaybookDefinition | null;
}
