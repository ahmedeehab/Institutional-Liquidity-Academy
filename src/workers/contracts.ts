/**
 * Worker API contracts (Blueprint §1.2). Each worker implements one of these APIs over a typed request/response
 * message protocol — `{ id, ...request }` in, `{ id, ok, ... }` out — as scenario-worker.ts does; there is no RPC
 * library. Bars cross as transferable typed arrays, and failures come back as messages instead of throwing.
 * The scenario worker is built (scenario-worker.ts with scenario-client.ts); analysis and search arrive with their
 * phases and follow the same pattern.
 */

import type {
  BarColumns,
  DataSourceRef,
  InstrumentSpec,
  Result,
  Rulebook,
  SessionProfile,
  TimeRange,
  TimeframeId,
  UtcMs,
} from '@/engines/core';
import type {
  ClassificationResult,
  LiquidityInteraction,
  ModelRecognition,
  SequencePattern,
} from '@/engines/classification';
import type { CounterfactualTwin, TwinRequest } from '@/engines/comparison';
import type { ConditionWindowResult, NewsCalendarEvent } from '@/engines/conditions';
import type { DetectionResult } from '@/engines/detection';
import type { EvidenceBinding, EvidenceObservation, EvidenceReport } from '@/engines/evidence';
import type { MtfSnapshot } from '@/engines/mtf';
import type { GenerationProgress, GenerationRequest, ScenarioBundle } from '@/engines/scenario';
import type { SearchDocument, SearchQuery, SearchResults } from '@/engines/search';

export const WORKER_NAMES = ['scenario', 'analysis', 'search'] as const;
export type WorkerName = (typeof WORKER_NAMES)[number];

export type ProgressCallback = (progress: GenerationProgress) => void;

export interface ScenarioWorkerApi {
  generate(request: GenerationRequest, onProgress?: ProgressCallback): Promise<Result<ScenarioBundle>>;
  generateTwins(request: TwinRequest): Promise<Result<CounterfactualTwin>>;
  /** Returns the cache key a request would produce, without generating. */
  keyFor(request: GenerationRequest): Promise<string>;
}

export interface AnalysisRequest {
  instrument: InstrumentSpec;
  sessionProfile: SessionProfile;
  rulebook: Rulebook;
  /** Bars per timeframe; the worker computes ATR and session context itself. */
  bars: Partial<Record<TimeframeId, BarColumns>>;
  /** Only bars up to this time are analysed (replay). */
  revealedUntil: UtcMs | null;
  news: NewsCalendarEvent[];
  correlated: BarColumns | null;
}

export interface AnalysisResult {
  detection: Partial<Record<TimeframeId, DetectionResult>>;
  interactions: LiquidityInteraction[];
  classifications: Record<string, Partial<Record<TimeframeId, ClassificationResult>>>;
  models: ModelRecognition[];
  conditions: ConditionWindowResult[];
  mtf: MtfSnapshot | null;
}

export interface AnalysisWorkerApi {
  analyze(request: AnalysisRequest): Promise<Result<AnalysisResult>>;
  recognize(result: AnalysisResult, patterns: SequencePattern[]): Promise<Result<ModelRecognition[]>>;
  evidence(binding: EvidenceBinding, observations: EvidenceObservation[]): Promise<Result<EvidenceReport>>;
  // CSV files (bars and trade histories) are read in the import worker (`import-worker.ts`, R41, R46), trade
  // analytics run in the page: 5,000 entries take about 30 ms once warm (R47), and playbook scans generate their
  // markets in the scenario worker and evaluate them in the page, a market at a time (R60).
  /** Loads bars for a source, resampled to the requested timeframes. */
  loadBars(
    source: DataSourceRef,
    timeframes: TimeframeId[],
    range: TimeRange | null,
  ): Promise<Result<Partial<Record<TimeframeId, BarColumns>>>>;
}

export interface SearchWorkerApi {
  loadContentIndex(url: string, contentVersion: string): Promise<Result<{ documents: number }>>;
  upsertUserDocuments(documents: SearchDocument[]): Promise<void>;
  removeUserDocuments(ids: string[]): Promise<void>;
  resetUserIndex(profileId: string): Promise<void>;
  query(query: SearchQuery): Promise<SearchResults>;
}

export interface WorkerTask {
  id: string;
  worker: WorkerName;
  method: string;
  startedAt: UtcMs;
  progress: number | null;
}
