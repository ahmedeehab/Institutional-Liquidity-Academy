/**
 * Journal exports (Blueprint §15.1): a flat CSV for spreadsheets, one row per entry with its derived figures, and a
 * JSON file with the entries as they are stored (optionally with their screenshots). Text cells that a spreadsheet
 * would run as a formula are written with a leading apostrophe.
 */

import type { UtcMs } from '../core';
import { zoneOffsetAt } from '../core/zones';
import { averagePrice, sessionOf, totalQuantity } from './derive';
import { checklistCompliance } from './samples';
import type { JournalEntryLike } from './types';

export const JOURNAL_EXPORT_FORMAT = 'ila-journal';
export const JOURNAL_EXPORT_VERSION = 1;

type Cell = string | number | boolean | null | undefined;

/** An instant as ISO 8601 in a zone, with the zone's offset: "2026-12-16T09:30:00+02:00". */
export function isoInZone(time: UtcMs | null, timeZone: string): string {
  if (time === null) return '';
  const offset = zoneOffsetAt(time, timeZone);
  const wall = new Date(time + offset).toISOString().slice(0, 19);
  const minutes = Math.round(offset / 60_000);
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${wall}${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** One CSV cell: quoted when it holds a delimiter, quote or line break; formula-like text defused. */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export interface CsvExportOptions {
  timeZone: string;
  /** Labels for tag ids (setups, confluences, mistakes, emotions). */
  labelOf?: (id: string) => string;
  /** Names of playbook versions, by id. */
  playbookVersionName?: (id: string) => string;
}

const COLUMNS = [
  'id',
  'kind',
  'status',
  'instrument',
  'direction',
  'opened_at',
  'closed_at',
  'quantity',
  'average_entry',
  'average_exit',
  'stop_loss',
  'targets',
  'currency',
  'risk_amount',
  'risk_percent',
  'fees',
  'gross_pnl',
  'net_pnl',
  'r_multiple',
  'planned_r',
  'mae_r',
  'mfe_r',
  'holding_minutes',
  'exit_reason',
  'session',
  'conditions',
  'htf_bias',
  'draw_on_liquidity',
  'classification',
  'pd_array',
  'timeframes',
  'stop_placement',
  'entry_timing',
  'playbook_version',
  'grade',
  'checklist_met_percent',
  'process_score',
  'pre_trade_state',
  'emotions',
  'rule_breaks',
  'confidence',
  'setups_and_confluences',
  'mistakes',
  'concepts',
  'review_status',
  'review_notes',
  'lessons_learned',
  'notes',
  'source',
  'screenshots',
] as const;

const round = (value: number | null, places = 6) =>
  value === null ? null : Math.round(value * 10 ** places) / 10 ** places;

function row(entry: JournalEntryLike, options: CsvExportOptions): Cell[] {
  const label = options.labelOf ?? ((id: string) => id);
  const list = (values: readonly string[], map: (value: string) => string = (value) => value) =>
    values.map(map).join('; ');
  const source =
    entry.source.type === 'simulator'
      ? `simulator ${entry.source.simSessionId}`
      : entry.source.type === 'import'
        ? ['import', entry.source.account, entry.source.externalId].filter(Boolean).join(' ')
        : 'manual';
  const cells: Record<(typeof COLUMNS)[number], Cell> = {
    id: entry.id,
    kind: entry.kind,
    status: entry.status,
    instrument: entry.instrument,
    direction: entry.direction,
    opened_at: isoInZone(entry.openedAt, options.timeZone),
    closed_at: isoInZone(entry.closedAt, options.timeZone),
    quantity: totalQuantity(entry.entries) || null,
    average_entry: round(averagePrice(entry.entries)),
    average_exit: round(averagePrice(entry.exits)),
    stop_loss: entry.stopLoss,
    targets: entry.targets.join('; '),
    currency: entry.currency,
    risk_amount: entry.riskAmount,
    risk_percent: entry.riskPercent,
    fees: entry.outcome.fees,
    gross_pnl: entry.outcome.grossPnl,
    net_pnl: entry.outcome.netPnl,
    r_multiple: entry.outcome.rMultiple,
    planned_r: entry.plan.plannedR,
    mae_r: entry.outcome.maeR,
    mfe_r: entry.outcome.mfeR,
    holding_minutes: entry.outcome.holdingMs === null ? null : Math.round(entry.outcome.holdingMs / 60_000),
    exit_reason: entry.outcome.exitReason,
    session: sessionOf(entry),
    conditions: list(entry.context.conditions),
    htf_bias: entry.context.htfBias,
    draw_on_liquidity: entry.context.drawOnLiquidity,
    classification: entry.classification ?? entry.context.triggerClassification,
    pd_array: entry.context.pdArray,
    timeframes: list(entry.context.timeframes),
    stop_placement: entry.context.stopPlacement,
    entry_timing: entry.context.entryTiming,
    playbook_version:
      entry.plan.playbookVersionId === null
        ? null
        : (options.playbookVersionName?.(entry.plan.playbookVersionId) ?? entry.plan.playbookVersionId),
    grade: entry.plan.grade,
    checklist_met_percent: checklistCompliance(entry.plan.checklist),
    process_score: entry.source.type === 'simulator' ? entry.source.processScore : null,
    pre_trade_state: entry.psychology.preTradeState,
    emotions: list(entry.psychology.emotions, label),
    rule_breaks: list(entry.psychology.ruleBreaks),
    confidence: entry.psychology.confidence,
    setups_and_confluences: list(entry.tags, label),
    mistakes: list(entry.mistakes, label),
    concepts: list(entry.conceptIds),
    review_status: entry.review.status,
    review_notes: entry.review.notes,
    lessons_learned: entry.review.lessonsLearned,
    notes: entry.notes,
    source,
    screenshots: entry.attachmentIds.length,
  };
  return COLUMNS.map((column) => cells[column]);
}

/** The entries as CSV (CRLF line ends, as spreadsheets expect), header first. */
export function entriesToCsv(entries: readonly JournalEntryLike[], options: CsvExportOptions): string {
  const lines = [COLUMNS.join(',')];
  for (const entry of entries) lines.push(row(entry, options).map(csvCell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

export interface ExportedAttachment {
  id: string;
  ownerId: string;
  mime: string;
  caption: string;
  width: number;
  height: number;
  /** data: URL of the image. */
  data: string;
}

export interface JournalExport<E = JournalEntryLike> {
  format: typeof JOURNAL_EXPORT_FORMAT;
  version: typeof JOURNAL_EXPORT_VERSION;
  exportedAt: string;
  timeZone: string;
  entries: E[];
  attachments: ExportedAttachment[];
}

/** The entries as a JSON document, pretty-printed. */
export function entriesToJson<E extends JournalEntryLike>(
  entries: readonly E[],
  options: { timeZone: string; exportedAt: UtcMs; attachments?: ExportedAttachment[] },
): string {
  const document: JournalExport<E> = {
    format: JOURNAL_EXPORT_FORMAT,
    version: JOURNAL_EXPORT_VERSION,
    exportedAt: new Date(options.exportedAt).toISOString(),
    timeZone: options.timeZone,
    entries: [...entries],
    attachments: options.attachments ?? [],
  };
  return JSON.stringify(document, null, 2);
}

/** "journal-2026-12-16.csv" */
export function exportFileName(extension: 'csv' | 'json', at: UtcMs, timeZone: string): string {
  return `journal-${isoInZone(at, timeZone).slice(0, 10)}.${extension}`;
}
