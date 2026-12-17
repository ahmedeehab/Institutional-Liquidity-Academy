/** The five standard fonts the artifacts use, and text measurement with their metrics. */

import { encodeWinAnsi } from './encoding';
import { COURIER_WIDTH, HELVETICA_BOLD_WIDTHS, HELVETICA_WIDTHS } from './metrics';

export const FONT_IDS = ['regular', 'bold', 'italic', 'boldItalic', 'mono'] as const;
export type FontId = (typeof FONT_IDS)[number];

export const FONT_NAMES: Record<FontId, string> = {
  regular: 'Helvetica',
  bold: 'Helvetica-Bold',
  italic: 'Helvetica-Oblique',
  boldItalic: 'Helvetica-BoldOblique',
  mono: 'Courier',
};

/** Resource names in page content (/F1 … /F5). */
export const FONT_RESOURCES: Record<FontId, string> = {
  regular: 'F1',
  bold: 'F2',
  italic: 'F3',
  boldItalic: 'F4',
  mono: 'F5',
};

/** Width of one WinAnsi code in 1/1000 em. */
export function codeWidth(code: number, font: FontId): number {
  if (font === 'mono') return COURIER_WIDTH;
  if (code < 32 || code > 255) return 0;
  const table = font === 'bold' || font === 'boldItalic' ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  return table[code - 32] ?? 0;
}

export function measureCodes(codes: readonly number[], font: FontId, size: number): number {
  let total = 0;
  for (const code of codes) total += codeWidth(code, font);
  return (total * size) / 1000;
}

export function measureText(value: string, font: FontId, size: number): number {
  return measureCodes(encodeWinAnsi(value).codes, font, size);
}

export function fontOf(marks: { bold?: boolean; italic?: boolean; code?: boolean }): FontId {
  if (marks.code) return 'mono';
  if (marks.bold && marks.italic) return 'boldItalic';
  if (marks.bold) return 'bold';
  if (marks.italic) return 'italic';
  return 'regular';
}

/** Shortens a string with an ellipsis until it fits the width. */
export function fitText(value: string, font: FontId, size: number, width: number): string {
  if (measureText(value, font, size) <= width) return value;
  let low = 0;
  let high = value.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measureText(`${value.slice(0, middle).trimEnd()}…`, font, size) <= width) low = middle;
    else high = middle - 1;
  }
  return low <= 0 ? '' : `${value.slice(0, low).trimEnd()}…`;
}
