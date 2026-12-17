/**
 * The artifact document model (Phase 14). Every generated artifact (guide, checklist, card pack, report, playbook or
 * package) is one `ArtifactDocument`: plain JSON, so it is stored as is in IndexedDB and rendered to PDF, HTML,
 * Markdown and CSV by the renderers of this engine. Templates build documents; renderers never read anything else.
 */

import type { UtcMs } from '../core';

/** A run of text with its emphasis. `href` is kept only for external links (http and https). */
export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  href?: string;
}

export const TONES = ['neutral', 'note', 'tip', 'warning', 'risk', 'success', 'bull', 'bear'] as const;
export type Tone = (typeof TONES)[number];

export interface TableColumn {
  label: string;
  align?: 'left' | 'right' | 'center';
  /** Relative width; columns without one share the rest equally. */
  weight?: number;
}

export interface ChecklistItem {
  text: string;
  checked: boolean;
  /** One line under the item, in smaller type. */
  detail?: string;
  /** A gate: the setup is off when it fails. */
  gate?: boolean;
}

export interface StatItem {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
}

export interface BarItem {
  label: string;
  value: number;
  /** The value as printed beside the bar. */
  display: string;
  tone?: Tone;
}

export interface LinePoint {
  label: string;
  value: number;
}

export interface CardItem {
  front: string;
  back: string;
  /** Small label on the card, e.g. the concept. */
  tag: string;
}

export interface QaItem {
  question: string;
  /** Answer options as printed ("A. …"); empty for open questions. */
  options: string[];
  answer: string;
  explanation: string;
  tag: string;
}

// ---- Chart figures ---------------------------------------------------------------------------------------------

export type FigureTone = 'bull' | 'bear' | 'neutral' | 'accent' | 'muted';

/** Times in a figure are bar indices (fractional where an annotation starts inside a bar). */
export interface FigureLevel {
  price: number;
  from: number;
  /** Null extends to the right edge. */
  to: number | null;
  label: string;
  tone: FigureTone;
  dashed: boolean;
}

export interface FigureZone {
  top: number;
  bottom: number;
  from: number;
  to: number | null;
  label: string;
  tone: FigureTone;
}

export interface FigureMarker {
  at: number;
  price: number;
  position: 'above' | 'below';
  label: string;
  tone: FigureTone;
}

export interface FigureSegment {
  a: { at: number; price: number };
  b: { at: number; price: number };
  label: string;
  tone: FigureTone;
}

export interface FigureBand {
  from: number;
  to: number;
  label: string;
}

/** A candlestick chart with its annotations, drawn as vectors in every format. */
export interface ChartFigure {
  instrument: string;
  timeframe: string;
  /** Decimal places of the instrument's prices. */
  precision: number;
  /** Open, high, low and close of each bar. */
  bars: [number, number, number, number][];
  levels: FigureLevel[];
  zones: FigureZone[];
  markers: FigureMarker[];
  segments: FigureSegment[];
  bands: FigureBand[];
}

// ---- Blocks ----------------------------------------------------------------------------------------------------

export type Block =
  | { type: 'heading'; level: 2 | 3 | 4; text: string }
  | { type: 'paragraph'; content: Inline[]; style?: 'lead' | 'muted' | 'small' }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'checklist'; items: ChecklistItem[] }
  | { type: 'table'; columns: TableColumn[]; rows: string[][]; caption?: string }
  | { type: 'callout'; tone: Tone; title: string; content: Inline[][] }
  | { type: 'facts'; items: { label: string; value: string }[] }
  | { type: 'stats'; items: StatItem[] }
  | { type: 'bars'; title: string; items: BarItem[] }
  | { type: 'line'; title: string; points: LinePoint[]; unit: string }
  | { type: 'figure'; title: string; caption: string; figure: ChartFigure }
  | { type: 'cards'; cards: CardItem[] }
  | { type: 'qa'; items: QaItem[]; showAnswers: boolean }
  | { type: 'lines'; count: number; label?: string }
  | { type: 'rule' }
  | { type: 'page-break' };

export type BlockType = Block['type'];

export interface ArtifactSection {
  id: string;
  title: string;
  /** 1 is a chapter (outline top level; may start a new page), 2 a section inside it. */
  level: 1 | 2;
  blocks: Block[];
}

/** A table of rows shipped beside the document, for CSV export (flashcards for Anki, trades, quiz answers). */
export interface ArtifactDataset {
  id: string;
  title: string;
  /** File name without extension. */
  fileName: string;
  columns: string[];
  rows: string[][];
}

export const ARTIFACT_DOCUMENT_VERSION = 1;

export interface ArtifactDocument {
  version: typeof ARTIFACT_DOCUMENT_VERSION;
  /** The template that built it. */
  templateId: string;
  /** The template's label ("Liquidity Guide"), printed on the cover. */
  label: string;
  title: string;
  subtitle: string;
  author: string;
  createdAt: UtcMs;
  /** The IANA time zone dates are printed in. */
  timeZone: string;
  /** One paragraph for the cover and the library card. */
  summary: string;
  /** Cover facts: scope, period, counts. */
  facts: { label: string; value: string }[];
  sections: ArtifactSection[];
  datasets: ArtifactDataset[];
  /** The content version the document was built from, so a rebuild can tell what changed. */
  contentVersion: string;
}

// ---- Rendering -------------------------------------------------------------------------------------------------

export const PAGE_SIZES = ['a4', 'letter'] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export const TYPE_SCALES = ['compact', 'standard', 'large'] as const;
export type TypeScale = (typeof TYPE_SCALES)[number];

export const ACCENTS = ['indigo', 'teal', 'amber', 'crimson', 'ink'] as const;
export type Accent = (typeof ACCENTS)[number];

export interface RenderOptions {
  pageSize: PageSize;
  typeScale: TypeScale;
  accent: Accent;
  cover: boolean;
  toc: boolean;
  /** Chapters start on a new page. */
  chapterBreaks: boolean;
  /** Compress page content (Flate); off only for tests that read the raw streams. */
  compress: boolean;
}

export const DEFAULT_RENDER_OPTIONS: RenderOptions = {
  pageSize: 'a4',
  typeScale: 'standard',
  accent: 'indigo',
  cover: true,
  toc: true,
  chapterBreaks: true,
  compress: true,
};

export const EXPORT_FORMATS = ['pdf', 'html', 'markdown', 'csv', 'json', 'zip'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_EXTENSIONS: Record<ExportFormat, string> = {
  pdf: 'pdf',
  html: 'html',
  markdown: 'md',
  csv: 'csv',
  json: 'ila-artifact.json',
  zip: 'zip',
};

export const EXPORT_MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  html: 'text/html',
  markdown: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
};

// ---- Packages ----------------------------------------------------------------------------------------------------

export const ARTIFACT_PACKAGE_FORMAT = 'ila-artifact';
export const ARTIFACT_PACKAGE_VERSION = 1;

/** The JSON file that carries an artifact to another installation of the academy. */
export interface ArtifactPackage {
  format: typeof ARTIFACT_PACKAGE_FORMAT;
  version: typeof ARTIFACT_PACKAGE_VERSION;
  exportedAt: number;
  app: string;
  artifact: {
    title: string;
    templateId: string;
    tags: string[];
    /** The template's settings, as the builder stores them. */
    settings: unknown;
    render: RenderOptions;
    document: ArtifactDocument;
  };
}
