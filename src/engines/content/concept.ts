/**
 * Concept model (Blueprint §8.2–8.4).
 *
 * Authored as a folder: concept.yaml (ConceptFile), body.md (ConceptBody), conditions.yaml,
 * examples.yaml, questions.yaml and flashcards.yaml. The compiler merges them into a `Concept`.
 */

import type {
  BaseLiquidityClass,
  ConceptFamily,
  ConceptId,
  ContentStatus,
  Difficulty,
  DomainId,
  ExampleArchetype,
  ExampleSlotId,
  InstitutionalIntent,
  IsoDate,
  LiquidityClass,
  MarketCondition,
  Markdown,
  MtfRelationshipType,
  NumericRange,
  OverlayLayerId,
  RecipeId,
  ReliabilityTier,
  RuleId,
  Seed,
  TimeframeId,
} from '../core';
import type { ComparisonOverride } from '../comparison';
import type { EvidenceBinding } from '../evidence';

export interface EditorialInfo {
  status: ContentStatus;
  version: number;
  lastReviewed: IsoDate | null;
  reviewer: string | null;
}

export interface ConceptMechanics {
  formation: Markdown;
  confirmation: Markdown;
  invalidation: Markdown;
  entry: Markdown;
  stop: Markdown;
  targets: Markdown;
  management: Markdown;
}

export interface VolatilityProfileSpec {
  preferredRegime: 'low' | 'normal' | 'high' | 'any';
  penetrationAtr: NumericRange;
  resolutionBars: NumericRange;
  expansionAfterAtr: NumericRange;
}

export interface FailureCharacteristic {
  signal: string;
  explanation: Markdown;
  ruleRef: RuleId | null;
}

/** The six fields the Global Classification System displays for every concept. */
export interface ClassificationProfile {
  primary: LiquidityClass;
  hybridSequence: BaseLiquidityClass[] | null;
  intent: InstitutionalIntent;
  intentNote: Markdown;
  probability: EvidenceBinding;
  reliability: EvidenceBinding;
  volatilityProfile: VolatilityProfileSpec;
  failureCharacteristics: FailureCharacteristic[];
}

export interface ConditionBehavior {
  behaviour: Markdown;
  /** Rulebook parameter adjustments in this condition, e.g. { "equalLevels.toleranceAtr": 0.15 }. */
  parameterAdjustments: Record<string, number>;
  reliabilityTier: ReliabilityTier;
  riskNotes: Markdown;
  exampleSlotIds: ExampleSlotId[];
}

export const MTF_ROLES = ['context', 'setup', 'trigger', 'execution', 'not-applicable'] as const;
export type MtfRole = (typeof MTF_ROLES)[number];

export interface MtfProfile {
  role: MtfRole;
  typicalDurationBars: NumericRange | null;
  notes: Markdown;
}

export interface MtfRelationshipNote {
  explanation: Markdown;
  exampleSlotId: ExampleSlotId | null;
}

export interface ConceptMtf {
  profiles: Record<TimeframeId, MtfProfile>;
  relationships: Record<MtfRelationshipType, MtfRelationshipNote>;
}

export type NarrativeAnchor = { type: 'event'; eventId: string } | { type: 'bar-offset'; bars: number };

export interface NarrativeStepSpec {
  at: NarrativeAnchor;
  text: Markdown;
  overlays: OverlayLayerId[];
}

/** One cell of the concept × condition × archetype matrix. */
export interface ExampleSlot {
  id: ExampleSlotId;
  archetype: ExampleArchetype;
  condition: MarketCondition;
  recipeId: RecipeId;
  /** QA-passed seeds; quizzes and cards rotate through them. */
  seeds: Seed[];
  primaryTimeframe: TimeframeId;
  timeframes: TimeframeId[];
  objective: string;
  narrative: NarrativeStepSpec[];
  qaStatus: 'pending' | 'passed' | 'failed';
}

export interface Concept {
  id: ConceptId;
  slug: string;
  title: string;
  aliases: string[];
  family: ConceptFamily;
  domainIds: DomainId[];
  summary: string;
  definition: Markdown;
  rulebookRefs: RuleId[];
  institutionalIntent: Markdown;
  mechanics: ConceptMechanics;
  classification: ClassificationProfile;
  conditions: Record<MarketCondition, ConditionBehavior>;
  mtf: ConceptMtf;
  comparisons: ComparisonOverride[];
  examples: ExampleSlot[];
  prerequisites: ConceptId[];
  related: ConceptId[];
  difficulty: Difficulty;
  estimatedMinutes: number;
  editorial: EditorialInfo;
}

// ---- Source files ---------------------------------------------------------------------------------

/** concept.yaml */
export type ConceptFile = Omit<Concept, 'definition' | 'institutionalIntent' | 'mechanics' | 'conditions' | 'examples'>;

/** body.md, parsed by heading: Definition, Institutional intent, Formation … Management. */
export type ConceptBody = Pick<Concept, 'definition' | 'institutionalIntent' | 'mechanics'>;

/** conditions.yaml: all 14 conditions are required. */
export type ConceptConditionsFile = Record<MarketCondition, ConditionBehavior>;

/** examples.yaml */
export interface ConceptExamplesFile {
  examples: ExampleSlot[];
}
