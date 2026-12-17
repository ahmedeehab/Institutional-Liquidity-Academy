/**
 * Page layout of an artifact document: the cover, the contents, chapters and every block type, broken across pages
 * with headings kept with what follows, table headers repeated, and callouts and rows split cleanly. The result is a
 * list of drawing operations per page (top-left origin, points), serialized to PDF by render.ts.
 */

import { barScale, barShapes, figureShapes, lineShapes, type Shape } from '../charts';
import { toneColors, type ColorRole } from '../palette';
import { formatDay } from '../dates';
import type { ArtifactDocument, Block, ChecklistItem, Inline, RenderOptions, TableColumn } from '../types';
import { encodeWinAnsi } from './encoding';
import { codeWidth, fitText, fontOf, measureCodes, measureText, type FontId } from './fonts';

export type Op =
  | {
      k: 'text';
      x: number;
      y: number;
      font: FontId;
      size: number;
      color: ColorRole;
      codes: number[];
    }
  | {
      k: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fill: ColorRole | null;
      stroke: ColorRole | null;
      width: number;
      dash?: number[];
    }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; color: ColorRole; width: number; dash?: number[] }
  | {
      k: 'poly';
      points: [number, number][];
      fill: ColorRole | null;
      stroke: ColorRole | null;
      width: number;
      close: boolean;
    }
  | { k: 'link'; x: number; y: number; w: number; h: number; page: number; top: number }
  | { k: 'uri'; x: number; y: number; w: number; h: number; uri: string };

export interface LayoutPage {
  ops: Op[];
  /** The chapter shown in the running header. */
  chapter: string;
  kind: 'cover' | 'contents' | 'body';
}

export interface OutlineEntry {
  title: string;
  page: number;
  top: number;
  children: OutlineEntry[];
}

export interface Layout {
  width: number;
  height: number;
  pages: LayoutPage[];
  outline: OutlineEntry[];
  /** Characters the standard fonts could not draw. */
  missing: number;
}

export const PAGE_DIMENSIONS = { a4: [595.28, 841.89], letter: [612, 792] } as const;
const SCALES = { compact: 0.9, standard: 1, large: 1.14 } as const;
const MARGIN = { left: 56, right: 56, top: 64, bottom: 60 };

interface Run {
  x: number;
  codes: number[];
  font: FontId;
  width: number;
  color: ColorRole;
  href?: string;
}

interface Line {
  runs: Run[];
  width: number;
}

interface Token {
  codes: number[];
  font: FontId;
  width: number;
  color: ColorRole;
  kind: 'word' | 'space' | 'break';
  href?: string;
}

interface TextStyle {
  size: number;
  color: ColorRole;
  bold?: boolean;
  italic?: boolean;
}

class Flow {
  readonly pages: LayoutPage[] = [];
  page: LayoutPage = { ops: [], chapter: '', kind: 'body' };
  y = 0;
  chapter = '';
  missing = 0;
  readonly outline: OutlineEntry[] = [];

  constructor(
    readonly width: number,
    readonly height: number,
    readonly scale: number,
  ) {}

  get left() {
    return MARGIN.left;
  }
  get right() {
    return this.width - MARGIN.right;
  }
  get contentWidth() {
    return this.width - MARGIN.left - MARGIN.right;
  }
  get top() {
    return MARGIN.top;
  }
  get bottom() {
    return this.height - MARGIN.bottom;
  }
  get contentHeight() {
    return this.bottom - this.top;
  }
  get atTop() {
    return this.y <= this.top + 0.5;
  }
  get pageIndex() {
    return this.pages.length - 1;
  }

  size(base: number) {
    return Math.round(base * this.scale * 100) / 100;
  }

  newPage(kind: LayoutPage['kind'] = 'body') {
    this.page = { ops: [], chapter: this.chapter, kind };
    this.pages.push(this.page);
    this.y = this.top;
  }

  /** Starts a new page unless `height` fits below the cursor (or the cursor is already at the top). */
  ensure(height: number) {
    if (this.y + height > this.bottom + 0.01 && !this.atTop) this.newPage();
  }

  room() {
    return this.bottom - this.y;
  }

  add(op: Op) {
    this.page.ops.push(op);
  }

  text(x: number, baseline: number, value: string, font: FontId, size: number, color: ColorRole) {
    const encoded = encodeWinAnsi(value);
    this.missing += encoded.missing;
    this.add({ k: 'text', x, y: baseline, font, size, color, codes: encoded.codes.filter((code) => code !== 10) });
  }
}

// ---- Text ------------------------------------------------------------------------------------------------------

function tokens(inlines: readonly Inline[], style: TextStyle, flow: Flow): Token[] {
  const out: Token[] = [];
  for (const run of inlines) {
    const font = fontOf({ bold: run.bold ?? style.bold, italic: run.italic ?? style.italic, code: run.code });
    const encoded = encodeWinAnsi(run.text);
    flow.missing += encoded.missing;
    const color: ColorRole = run.href ? 'note' : style.color;
    let word: number[] = [];
    const pushWord = () => {
      if (word.length > 0)
        out.push({
          codes: word,
          font,
          width: measureCodes(word, font, style.size),
          color,
          kind: 'word',
          ...(run.href ? { href: run.href } : {}),
        });
      word = [];
    };
    for (const code of encoded.codes) {
      if (code === 10) {
        pushWord();
        out.push({ codes: [], font, width: 0, color, kind: 'break' });
      } else if (code === 32 || code === 0xa0) {
        pushWord();
        out.push({ codes: [32], font, width: measureCodes([32], font, style.size), color, kind: 'space' });
      } else word.push(code);
    }
    pushWord();
  }
  return out;
}

/** Greedy line breaking; words longer than the line are broken between characters. */
function wrapTokens(list: readonly Token[], maxWidth: number, size: number): Line[] {
  const lines: Line[] = [];
  let runs: Run[] = [];
  let width = 0;
  let pendingSpace: Token | null = null;

  const append = (token: Token, codes: number[], tokenWidth: number) => {
    const last = runs[runs.length - 1];
    if (last?.font === token.font && last.color === token.color && last.href === token.href) {
      last.codes.push(...codes);
      last.width += tokenWidth;
    } else
      runs.push({
        x: width,
        codes: [...codes],
        font: token.font,
        width: tokenWidth,
        color: token.color,
        ...(token.href ? { href: token.href } : {}),
      });
    width += tokenWidth;
  };
  const endLine = () => {
    lines.push({ runs, width });
    runs = [];
    width = 0;
    pendingSpace = null;
  };

  for (const token of list) {
    if (token.kind === 'break') {
      endLine();
      continue;
    }
    if (token.kind === 'space') {
      if (runs.length > 0) pendingSpace = token;
      continue;
    }
    const space: Token | null = pendingSpace;
    const spaceWidth = space ? space.width : 0;
    if (runs.length > 0 && width + spaceWidth + token.width > maxWidth) endLine();
    else if (space && runs.length > 0) append(space, space.codes, space.width);
    pendingSpace = null;
    if (token.width <= maxWidth || runs.length > 0) {
      if (token.width > maxWidth - width && runs.length > 0) endLine();
      if (token.width <= maxWidth) {
        append(token, token.codes, token.width);
        continue;
      }
    }
    // A word wider than the line: break it between characters.
    let chunk: number[] = [];
    let chunkWidth = 0;
    for (const code of token.codes) {
      const charWidth = (codeWidth(code, token.font) * size) / 1000;
      if (chunk.length > 0 && width + chunkWidth + charWidth > maxWidth) {
        append(token, chunk, chunkWidth);
        endLine();
        chunk = [];
        chunkWidth = 0;
      }
      chunk.push(code);
      chunkWidth += charWidth;
    }
    if (chunk.length > 0) append(token, chunk, chunkWidth);
  }
  if (runs.length > 0 || lines.length === 0) endLine();
  return lines;
}

function wrap(inlines: readonly Inline[], style: TextStyle, maxWidth: number, flow: Flow): Line[] {
  return wrapTokens(tokens(inlines, style, flow), maxWidth, style.size);
}

const lineHeightOf = (size: number) => size * 1.42;
const baselineOf = (size: number) => size * 1.07;

function drawLine(
  flow: Flow,
  line: Line,
  x: number,
  top: number,
  size: number,
  align: 'left' | 'right' | 'center' = 'left',
  width = 0,
) {
  const offset = align === 'right' ? width - line.width : align === 'center' ? (width - line.width) / 2 : 0;
  const baseline = top + baselineOf(size);
  for (const run of line.runs) {
    flow.add({
      k: 'text',
      x: x + offset + run.x,
      y: baseline,
      font: run.font,
      size,
      color: run.color,
      codes: run.codes,
    });
    if (run.href) {
      flow.add({
        k: 'line',
        x1: x + offset + run.x,
        y1: baseline + 1.2,
        x2: x + offset + run.x + run.width,
        y2: baseline + 1.2,
        color: 'note',
        width: 0.4,
      });
      flow.add({ k: 'uri', x: x + offset + run.x, y: top, w: run.width, h: lineHeightOf(size), uri: run.href });
    }
  }
}

/** Lays out wrapped lines from the cursor, breaking pages between lines. */
function flowLines(flow: Flow, lines: readonly Line[], x: number, size: number, keepFirst = 1) {
  const lineHeight = lineHeightOf(size);
  lines.forEach((line, index) => {
    flow.ensure(index === 0 ? lineHeight * Math.min(keepFirst, lines.length) : lineHeight);
    drawLine(flow, line, x, flow.y, size);
    flow.y += lineHeight;
  });
}

// ---- Shapes from the chart geometry -----------------------------------------------------------------------------

function drawShapes(flow: Flow, shapes: readonly Shape[], originX: number, originY: number) {
  for (const shape of shapes) {
    switch (shape.kind) {
      case 'rect':
        flow.add({
          k: 'rect',
          x: originX + shape.x,
          y: originY + shape.y,
          w: shape.w,
          h: shape.h,
          fill: shape.fill,
          stroke: shape.stroke,
          width: shape.width ?? 0.5,
          ...(shape.dash ? { dash: shape.dash } : {}),
        });
        break;
      case 'line':
        flow.add({
          k: 'line',
          x1: originX + shape.x1,
          y1: originY + shape.y1,
          x2: originX + shape.x2,
          y2: originY + shape.y2,
          color: shape.stroke,
          width: shape.width,
          ...(shape.dash ? { dash: shape.dash } : {}),
        });
        break;
      case 'poly':
        flow.add({
          k: 'poly',
          points: shape.points.map(([px, py]): [number, number] => [originX + px, originY + py]),
          fill: shape.fill,
          stroke: shape.stroke,
          width: shape.width,
          close: shape.close,
        });
        break;
      case 'text': {
        const font: FontId = shape.bold ? 'bold' : 'regular';
        const width = measureText(shape.text, font, shape.size);
        const x = shape.anchor === 'end' ? shape.x - width : shape.anchor === 'middle' ? shape.x - width / 2 : shape.x;
        flow.text(originX + x, originY + shape.y, shape.text, font, shape.size, shape.color);
        break;
      }
    }
  }
}

// ---- Blocks ----------------------------------------------------------------------------------------------------

function heading(flow: Flow, text: string, level: 2 | 3 | 4) {
  const size = flow.size(level === 2 ? 13.5 : level === 3 ? 11.5 : 10.2);
  const before = level === 2 ? 12 : level === 3 ? 9 : 7;
  if (!flow.atTop) flow.y += before;
  const lines = wrap([{ text, bold: true }], { size, color: 'text' }, flow.contentWidth, flow);
  const body = flow.size(10);
  flow.ensure(lines.length * lineHeightOf(size) + lineHeightOf(body) * 2.2);
  flowLines(flow, lines, flow.left, size);
  flow.y += 2;
}

function paragraph(flow: Flow, content: readonly Inline[], style: 'lead' | 'muted' | 'small' | undefined) {
  const size = flow.size(style === 'lead' ? 11.5 : style === 'small' ? 8.5 : 10);
  const color: ColorRole = style === 'muted' || style === 'small' ? 'muted' : 'text';
  const lines = wrap(content, { size, color }, flow.contentWidth, flow);
  flowLines(flow, lines, flow.left, size, 2);
  flow.y += size * 0.55;
}

function list(flow: Flow, ordered: boolean, items: readonly Inline[][]) {
  const size = flow.size(10);
  const indent = ordered ? flow.size(18) : flow.size(14);
  const lineHeight = lineHeightOf(size);
  items.forEach((item, index) => {
    const lines = wrap(item, { size, color: 'text' }, flow.contentWidth - indent, flow);
    flow.ensure(lineHeight * Math.min(2, lines.length));
    const marker = ordered ? `${index + 1}.` : '•';
    const markerFont: FontId = ordered ? 'regular' : 'bold';
    const markerWidth = measureText(marker, markerFont, size);
    flow.text(
      ordered ? flow.left + indent - 5 - markerWidth : flow.left + 3,
      flow.y + baselineOf(size),
      marker,
      markerFont,
      size,
      ordered ? 'muted' : 'accent',
    );
    lines.forEach((line, lineIndex) => {
      if (lineIndex > 0) flow.ensure(lineHeight);
      drawLine(flow, line, flow.left + indent, flow.y, size);
      flow.y += lineHeight;
    });
    flow.y += 1.5;
  });
  flow.y += size * 0.45;
}

function checkbox(flow: Flow, x: number, top: number, checked: boolean, box: number) {
  flow.add({ k: 'rect', x, y: top, w: box, h: box, fill: 'paper', stroke: 'muted', width: 0.7 });
  if (checked)
    flow.add({
      k: 'poly',
      points: [
        [x + box * 0.2, top + box * 0.52],
        [x + box * 0.42, top + box * 0.76],
        [x + box * 0.82, top + box * 0.22],
      ],
      fill: null,
      stroke: 'accent',
      width: 1.2,
      close: false,
    });
}

function checklist(flow: Flow, items: readonly ChecklistItem[]) {
  const size = flow.size(10);
  const small = flow.size(8.5);
  const box = size * 0.86;
  const indent = box + 8;
  for (const item of items) {
    const content: Inline[] = item.gate ? [{ text: 'Gate  ', bold: true }, { text: item.text }] : [{ text: item.text }];
    const lines = wrap(content, { size, color: 'text' }, flow.contentWidth - indent, flow);
    const detail = item.detail
      ? wrap([{ text: item.detail }], { size: small, color: 'muted' }, flow.contentWidth - indent, flow)
      : [];
    const height = lines.length * lineHeightOf(size) + detail.length * lineHeightOf(small) + 4;
    flow.ensure(Math.min(height, lineHeightOf(size) * 2));
    checkbox(flow, flow.left, flow.y + (lineHeightOf(size) - box) / 2, item.checked, box);
    lines.forEach((line, index) => {
      if (index > 0) flow.ensure(lineHeightOf(size));
      if (index === 0 && item.gate) {
        // Colour the "Gate" mark.
        const first = line.runs[0];
        if (first?.font === 'bold') first.color = 'risk';
      }
      drawLine(flow, line, flow.left + indent, flow.y, size);
      flow.y += lineHeightOf(size);
    });
    for (const line of detail) {
      flow.ensure(lineHeightOf(small));
      drawLine(flow, line, flow.left + indent, flow.y, small);
      flow.y += lineHeightOf(small);
    }
    flow.y += 4;
  }
  flow.y += size * 0.3;
}

function columnWidths(columns: readonly TableColumn[], rows: readonly string[][], width: number): number[] {
  const weights = columns.map((column, index) => {
    if (column.weight !== undefined) return column.weight;
    const lengths = rows.slice(0, 60).map((row) => Math.min(60, (row[index] ?? '').length));
    const average = lengths.length > 0 ? lengths.reduce((sum, value) => sum + value, 0) / lengths.length : 0;
    return Math.max(4, Math.min(36, Math.max(column.label.length * 0.8, average)));
  });
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  return weights.map((weight) => (weight / total) * width);
}

function table(flow: Flow, columns: readonly TableColumn[], rows: readonly string[][], caption: string | undefined) {
  const size = flow.size(8.6);
  const lineHeight = lineHeightOf(size);
  const padX = 4;
  const padY = 3;
  const widths = columnWidths(columns, rows, flow.contentWidth);
  const xs = widths.map((_, index) => flow.left + widths.slice(0, index).reduce((sum, value) => sum + value, 0));
  const cellLines = (values: readonly string[], bold: boolean) =>
    columns.map((_, index) =>
      wrap(
        [{ text: values[index] ?? '' }],
        { size, color: 'text', bold },
        Math.max(8, widths[index]! - padX * 2),
        flow,
      ),
    );
  const header = cellLines(
    columns.map((column) => column.label),
    true,
  );
  const headerHeight = Math.max(...header.map((lines) => lines.length)) * lineHeight + padY * 2;

  const drawRow = (lines: Line[][], height: number, isHeader: boolean) => {
    if (isHeader)
      flow.add({
        k: 'rect',
        x: flow.left,
        y: flow.y,
        w: flow.contentWidth,
        h: height,
        fill: 'shade',
        stroke: null,
        width: 0,
      });
    lines.forEach((cell, index) => {
      const align = columns[index]?.align ?? 'left';
      cell.forEach((line, lineIndex) =>
        drawLine(
          flow,
          line,
          xs[index]! + padX,
          flow.y + padY + lineIndex * lineHeight,
          size,
          align,
          widths[index]! - padX * 2,
        ),
      );
    });
    flow.add({
      k: 'line',
      x1: flow.left,
      y1: flow.y + height,
      x2: flow.right,
      y2: flow.y + height,
      color: isHeader ? 'muted' : 'grid',
      width: isHeader ? 0.7 : 0.4,
    });
    flow.y += height;
  };

  flow.ensure(headerHeight + lineHeight * 2 + padY * 2);
  drawRow(header, headerHeight, true);
  for (const row of rows) {
    let cells = cellLines(row, false);
    let height = Math.max(...cells.map((lines) => lines.length)) * lineHeight + padY * 2;
    if (flow.y + height > flow.bottom) {
      if (height <= flow.contentHeight - headerHeight) {
        flow.newPage();
        drawRow(header, headerHeight, true);
      } else {
        // A row taller than a page: split its lines across pages.
        while (flow.y + height > flow.bottom) {
          const fit = Math.max(1, Math.floor((flow.bottom - flow.y - padY * 2) / lineHeight));
          drawRow(
            cells.map((lines) => lines.slice(0, fit)),
            fit * lineHeight + padY * 2,
            false,
          );
          cells = cells.map((lines) => lines.slice(fit));
          height = Math.max(...cells.map((lines) => lines.length)) * lineHeight + padY * 2;
          flow.newPage();
          drawRow(header, headerHeight, true);
        }
      }
    }
    drawRow(cells, height, false);
  }
  if (caption) {
    flow.y += 3;
    const small = flow.size(8);
    flowLines(
      flow,
      wrap([{ text: caption, italic: true }], { size: small, color: 'muted' }, flow.contentWidth, flow),
      flow.left,
      small,
    );
  }
  flow.y += size * 0.9;
}

function callout(flow: Flow, tone: Parameters<typeof toneColors>[0], title: string, content: readonly Inline[][]) {
  const colors = toneColors(tone);
  const size = flow.size(9.6);
  const pad = 8;
  const bar = 2.6;
  const innerX = flow.left + bar + pad;
  const innerWidth = flow.contentWidth - bar - pad * 2;
  const rows: { line: Line; size: number; gapBefore: number }[] = [];
  if (title)
    for (const line of wrap([{ text: title, bold: true }], { size, color: colors.strong }, innerWidth, flow))
      rows.push({ line, size, gapBefore: 0 });
  content.forEach((paragraphRuns, index) => {
    wrap(paragraphRuns, { size, color: 'text' }, innerWidth, flow).forEach((line, lineIndex) =>
      rows.push({ line, size, gapBefore: lineIndex === 0 && (index > 0 || title) ? 3 : 0 }),
    );
  });
  if (rows.length === 0) return;
  flow.ensure(Math.min(lineHeightOf(size) * 3 + pad * 2, lineHeightOf(size) * rows.length + pad * 2));
  let segmentStart = flow.y;
  let segmentOps = flow.page.ops.length;
  const closeSegment = () => {
    const height = flow.y - segmentStart + pad;
    flow.page.ops.splice(
      segmentOps,
      0,
      {
        k: 'rect',
        x: flow.left,
        y: segmentStart,
        w: flow.contentWidth,
        h: height,
        fill: colors.soft,
        stroke: null,
        width: 0,
      },
      { k: 'rect', x: flow.left, y: segmentStart, w: bar, h: height, fill: colors.strong, stroke: null, width: 0 },
    );
    flow.y = segmentStart + height;
  };
  flow.y += pad;
  for (const row of rows) {
    const height = lineHeightOf(row.size) + row.gapBefore;
    if (flow.y + height + pad > flow.bottom) {
      closeSegment();
      flow.newPage();
      segmentStart = flow.y;
      segmentOps = flow.page.ops.length;
      flow.y += pad;
    }
    flow.y += row.gapBefore;
    drawLine(flow, row.line, innerX, flow.y, row.size);
    flow.y += lineHeightOf(row.size);
  }
  closeSegment();
  flow.y += size * 0.8;
}

function facts(flow: Flow, items: readonly { label: string; value: string }[]) {
  const size = flow.size(9.6);
  const small = flow.size(7.6);
  const columnsPerRow = flow.contentWidth > 380 && items.length > 1 ? 2 : 1;
  const gap = 14;
  const cellWidth = (flow.contentWidth - gap * (columnsPerRow - 1)) / columnsPerRow;
  for (let start = 0; start < items.length; start += columnsPerRow) {
    const row = items.slice(start, start + columnsPerRow);
    const cells = row.map((item) => ({
      label: fitText(item.label.toUpperCase(), 'bold', small, cellWidth),
      lines: wrap([{ text: item.value }], { size, color: 'text' }, cellWidth, flow),
    }));
    const height = lineHeightOf(small) + Math.max(...cells.map((cell) => cell.lines.length)) * lineHeightOf(size) + 6;
    flow.ensure(height);
    flow.add({ k: 'line', x1: flow.left, y1: flow.y, x2: flow.right, y2: flow.y, color: 'grid', width: 0.4 });
    cells.forEach((cell, index) => {
      const x = flow.left + index * (cellWidth + gap);
      flow.text(x, flow.y + 3 + baselineOf(small), cell.label, 'bold', small, 'muted');
      cell.lines.forEach((line, lineIndex) =>
        drawLine(flow, line, x, flow.y + 3 + lineHeightOf(small) + lineIndex * lineHeightOf(size), size),
      );
    });
    flow.y += height;
  }
  flow.y += size * 0.6;
}

function stats(flow: Flow, items: Extract<Block, { type: 'stats' }>['items']) {
  const perRow = items.length === 3 || items.length === 6 || items.length === 5 ? 3 : Math.min(4, items.length);
  const gap = 8;
  const tileWidth = (flow.contentWidth - gap * (perRow - 1)) / perRow;
  const valueSize = flow.size(15);
  const small = flow.size(7.8);
  for (let start = 0; start < items.length; start += perRow) {
    const row = items.slice(start, start + perRow);
    const details = row.map((item) =>
      item.detail
        ? wrap([{ text: item.detail }], { size: small, color: 'muted' }, tileWidth - 16, flow).slice(0, 3)
        : [],
    );
    const height =
      10 +
      lineHeightOf(small) +
      valueSize * 1.25 +
      Math.max(0, ...details.map((lines) => lines.length)) * lineHeightOf(small) +
      8;
    flow.ensure(height + gap);
    row.forEach((item, index) => {
      const x = flow.left + index * (tileWidth + gap);
      flow.add({ k: 'rect', x, y: flow.y, w: tileWidth, h: height, fill: 'paper', stroke: 'rule', width: 0.6 });
      flow.text(
        x + 8,
        flow.y + 8 + baselineOf(small),
        fitText(item.label.toUpperCase(), 'bold', small, tileWidth - 16),
        'bold',
        small,
        'muted',
      );
      const color: ColorRole = item.tone ? toneColors(item.tone).strong : 'text';
      flow.text(
        x + 8,
        flow.y + 8 + lineHeightOf(small) + valueSize * 1.02,
        fitText(item.value, 'bold', valueSize, tileWidth - 16),
        'bold',
        valueSize,
        color,
      );
      details[index]!.forEach((line, lineIndex) =>
        drawLine(
          flow,
          line,
          x + 8,
          flow.y + 8 + lineHeightOf(small) + valueSize * 1.3 + lineIndex * lineHeightOf(small),
          small,
        ),
      );
    });
    flow.y += height + gap;
  }
  flow.y += 2;
}

function chartTitle(flow: Flow, title: string) {
  if (!title) return;
  const size = flow.size(9.8);
  flowLines(
    flow,
    wrap([{ text: title, bold: true }], { size, color: 'text' }, flow.contentWidth, flow),
    flow.left,
    size,
  );
  flow.y += 3;
}

function bars(flow: Flow, title: string, items: Extract<Block, { type: 'bars' }>['items']) {
  if (items.length === 0) return;
  const size = flow.size(8.2);
  const scale = barScale(items, flow.contentWidth, size);
  const rowHeight = scale.rowHeight;
  flow.ensure(lineHeightOf(flow.size(9.8)) + 3 + rowHeight * Math.min(items.length, 3));
  chartTitle(flow, title);
  let start = 0;
  while (start < items.length) {
    const fit = Math.max(1, Math.floor(flow.room() / rowHeight));
    const group = items.slice(start, start + fit);
    const set = barShapes(group, flow.contentWidth, size, scale);
    drawShapes(flow, set.shapes, flow.left, flow.y);
    flow.y += set.height;
    start += group.length;
    if (start < items.length) flow.newPage();
  }
  flow.y += 8;
}

function lineChart(flow: Flow, title: string, points: Extract<Block, { type: 'line' }>['points'], unit: string) {
  const height = flow.size(150);
  flow.ensure(height + lineHeightOf(flow.size(9.8)) + 3);
  chartTitle(flow, title);
  drawShapes(flow, lineShapes(points, flow.contentWidth, height, unit, flow.size(7.4)).shapes, flow.left, flow.y);
  flow.y += height + 10;
}

function figure(flow: Flow, block: Extract<Block, { type: 'figure' }>) {
  const height = Math.min(flow.size(220), flow.contentHeight * 0.6);
  const small = flow.size(8);
  const captionLines = block.caption
    ? wrap([{ text: block.caption, italic: true }], { size: small, color: 'muted' }, flow.contentWidth, flow)
    : [];
  flow.ensure(lineHeightOf(flow.size(9.8)) + 3 + height + captionLines.length * lineHeightOf(small) + 4);
  chartTitle(flow, block.title);
  drawShapes(flow, figureShapes(block.figure, flow.contentWidth, height, flow.size(6.8)).shapes, flow.left, flow.y);
  flow.y += height + 4;
  flowLines(flow, captionLines, flow.left, small);
  flow.y += 8;
}

/** Fits text into a box by shrinking the type, then cutting the last line. */
function fitBox(
  flow: Flow,
  value: string,
  width: number,
  height: number,
  start: number,
  bold: boolean,
): { lines: Line[]; size: number } {
  for (let size = start; size >= 6.4; size -= 0.4) {
    const lines = wrap([{ text: value, bold }], { size, color: 'text' }, width, flow);
    if (lines.length * lineHeightOf(size) <= height) return { lines, size };
  }
  const size = 6.4;
  const lines = wrap([{ text: value, bold }], { size, color: 'text' }, width, flow);
  const fit = Math.max(1, Math.floor(height / lineHeightOf(size)));
  return { lines: lines.slice(0, fit), size };
}

function cards(flow: Flow, items: Extract<Block, { type: 'cards' }>['cards']) {
  const height = flow.size(122);
  const gap = 10;
  const half = flow.contentWidth / 2;
  const small = flow.size(7);
  for (const card of items) {
    flow.ensure(height + gap);
    const top = flow.y;
    flow.add({
      k: 'rect',
      x: flow.left,
      y: top,
      w: flow.contentWidth,
      h: height,
      fill: null,
      stroke: 'faint',
      width: 0.6,
      dash: [4, 3],
    });
    flow.add({
      k: 'line',
      x1: flow.left + half,
      y1: top + 4,
      x2: flow.left + half,
      y2: top + height - 4,
      color: 'faint',
      width: 0.5,
      dash: [2, 2],
    });
    flow.text(
      flow.left + 10,
      top + 8 + baselineOf(small),
      fitText(card.tag.toUpperCase(), 'bold', small, half - 20),
      'bold',
      small,
      'accent',
    );
    flow.text(flow.left + half + 10, top + 8 + baselineOf(small), 'ANSWER', 'bold', small, 'muted');
    const boxTop = top + 10 + lineHeightOf(small);
    const boxHeight = height - (boxTop - top) - 8;
    const front = fitBox(flow, card.front, half - 20, boxHeight, flow.size(10.5), true);
    front.lines.forEach((line, index) =>
      drawLine(flow, line, flow.left + 10, boxTop + index * lineHeightOf(front.size), front.size),
    );
    const back = fitBox(flow, card.back, half - 20, boxHeight, flow.size(9.6), false);
    back.lines.forEach((line, index) =>
      drawLine(flow, line, flow.left + half + 10, boxTop + index * lineHeightOf(back.size), back.size),
    );
    flow.y += height + gap;
  }
}

function qa(flow: Flow, items: Extract<Block, { type: 'qa' }>['items'], showAnswers: boolean) {
  const size = flow.size(10);
  const small = flow.size(8.6);
  const indent = flow.size(20);
  items.forEach((item, index) => {
    const question = wrap(
      [{ text: item.question, bold: true }],
      { size, color: 'text' },
      flow.contentWidth - indent,
      flow,
    );
    flow.ensure(lineHeightOf(size) * (question.length + Math.min(2, item.options.length)) + 4);
    const number = `${index + 1}.`;
    flow.text(
      flow.left + indent - 5 - measureText(number, 'bold', size),
      flow.y + baselineOf(size),
      number,
      'bold',
      size,
      'accent',
    );
    for (const line of question) {
      flow.ensure(lineHeightOf(size));
      drawLine(flow, line, flow.left + indent, flow.y, size);
      flow.y += lineHeightOf(size);
    }
    if (item.tag) {
      flow.ensure(lineHeightOf(small));
      flow.text(
        flow.left + indent,
        flow.y + baselineOf(small),
        fitText(item.tag, 'italic', small, flow.contentWidth - indent),
        'italic',
        small,
        'muted',
      );
      flow.y += lineHeightOf(small);
    }
    for (const option of item.options) {
      const lines = wrap([{ text: option }], { size, color: 'text' }, flow.contentWidth - indent - 12, flow);
      for (const line of lines) {
        flow.ensure(lineHeightOf(size));
        drawLine(flow, line, flow.left + indent + 12, flow.y, size);
        flow.y += lineHeightOf(size);
      }
    }
    if (showAnswers) {
      const answer = wrap(
        [{ text: 'Answer: ', bold: true }, { text: item.answer }],
        { size: small, color: 'tip' },
        flow.contentWidth - indent,
        flow,
      );
      const explanation = item.explanation
        ? wrap([{ text: item.explanation }], { size: small, color: 'muted' }, flow.contentWidth - indent, flow)
        : [];
      flow.y += 2;
      for (const line of [...answer, ...explanation]) {
        flow.ensure(lineHeightOf(small));
        drawLine(flow, line, flow.left + indent, flow.y, small);
        flow.y += lineHeightOf(small);
      }
    }
    flow.y += 8;
  });
}

function writingLines(flow: Flow, count: number, label: string | undefined) {
  const spacing = flow.size(22);
  const small = flow.size(8);
  if (label) {
    flow.ensure(lineHeightOf(small) + spacing * Math.min(count, 2));
    flow.text(flow.left, flow.y + baselineOf(small), label, 'bold', small, 'muted');
    flow.y += lineHeightOf(small);
  }
  for (let index = 0; index < count; index += 1) {
    flow.ensure(spacing);
    flow.y += spacing;
    flow.add({ k: 'line', x1: flow.left, y1: flow.y, x2: flow.right, y2: flow.y, color: 'rule', width: 0.5 });
  }
  flow.y += 10;
}

function block(flow: Flow, item: Block) {
  switch (item.type) {
    case 'heading':
      return heading(flow, item.text, item.level);
    case 'paragraph':
      return paragraph(flow, item.content, item.style);
    case 'list':
      return list(flow, item.ordered, item.items);
    case 'checklist':
      return checklist(flow, item.items);
    case 'table':
      return table(flow, item.columns, item.rows, item.caption);
    case 'callout':
      return callout(flow, item.tone, item.title, item.content);
    case 'facts':
      return facts(flow, item.items);
    case 'stats':
      return stats(flow, item.items);
    case 'bars':
      return bars(flow, item.title, item.items);
    case 'line':
      return lineChart(flow, item.title, item.points, item.unit);
    case 'figure':
      return figure(flow, item);
    case 'cards':
      return cards(flow, item.cards);
    case 'qa':
      return qa(flow, item.items, item.showAnswers);
    case 'lines':
      return writingLines(flow, item.count, item.label);
    case 'rule':
      flow.ensure(16);
      flow.y += 6;
      flow.add({ k: 'line', x1: flow.left, y1: flow.y, x2: flow.right, y2: flow.y, color: 'rule', width: 0.6 });
      flow.y += 10;
      return;
    case 'page-break':
      if (!flow.atTop) flow.newPage();
      return;
  }
}

// ---- Cover, contents, chapters ------------------------------------------------------------------------------------

const DISCLAIMER =
  'Educational material, not financial advice. Charts in this document are generated teaching markets, not real price history. Trading carries a risk of loss.';

function cover(flow: Flow, document: ArtifactDocument) {
  flow.newPage('cover');
  flow.add({ k: 'rect', x: 0, y: 0, w: flow.width, h: 10, fill: 'accent', stroke: null, width: 0 });
  flow.y = flow.top + 64;
  const label = flow.size(9);
  flow.text(flow.left, flow.y + baselineOf(label), document.label.toUpperCase(), 'bold', label, 'accent');
  flow.y += lineHeightOf(label) + 10;
  const titleSize = flow.size(28);
  for (const line of wrap(
    [{ text: document.title, bold: true }],
    { size: titleSize, color: 'text' },
    flow.contentWidth,
    flow,
  )) {
    drawLine(flow, line, flow.left, flow.y, titleSize);
    flow.y += titleSize * 1.2;
  }
  if (document.subtitle) {
    flow.y += 4;
    const subtitle = flow.size(13);
    for (const line of wrap(
      [{ text: document.subtitle }],
      { size: subtitle, color: 'muted' },
      flow.contentWidth,
      flow,
    )) {
      drawLine(flow, line, flow.left, flow.y, subtitle);
      flow.y += lineHeightOf(subtitle);
    }
  }
  flow.y += 14;
  flow.add({ k: 'rect', x: flow.left, y: flow.y, w: 64, h: 2.4, fill: 'accent', stroke: null, width: 0 });
  flow.y += 20;
  if (document.summary) {
    const lead = flow.size(11.5);
    for (const line of wrap([{ text: document.summary }], { size: lead, color: 'text' }, flow.contentWidth, flow).slice(
      0,
      9,
    )) {
      drawLine(flow, line, flow.left, flow.y, lead);
      flow.y += lineHeightOf(lead);
    }
    flow.y += 10;
  }
  const coverFacts = document.facts.slice(0, 10);
  if (coverFacts.length > 0) facts(flow, coverFacts);
  const small = flow.size(8.2);
  const footerLines = [
    ...(document.author ? [`Prepared for ${document.author}`] : []),
    `Generated ${formatDay(document.createdAt, document.timeZone)} · content version ${document.contentVersion}`,
  ];
  const disclaimer = wrap([{ text: DISCLAIMER }], { size: small, color: 'muted' }, flow.contentWidth, flow);
  let y = flow.bottom - (footerLines.length + disclaimer.length) * lineHeightOf(small) - 26;
  flow.add({ k: 'line', x1: flow.left, y1: y - 8, x2: flow.right, y2: y - 8, color: 'rule', width: 0.5 });
  for (const value of footerLines) {
    flow.text(flow.left, y + baselineOf(small), value, 'regular', small, 'text');
    y += lineHeightOf(small);
  }
  y += 4;
  for (const line of disclaimer) {
    drawLine(flow, line, flow.left, y, small);
    y += lineHeightOf(small);
  }
  flow.text(
    flow.left,
    flow.bottom + 4 + baselineOf(flow.size(9)),
    'Institutional Liquidity Academy',
    'bold',
    flow.size(9),
    'accent',
  );
}

interface ContentsEntry {
  title: string;
  level: 1 | 2;
  section: number;
}

function contentsEntries(document: ArtifactDocument): ContentsEntry[] {
  const chapters = document.sections.filter((section) => section.level === 1).length;
  return document.sections.flatMap((section, index): ContentsEntry[] =>
    section.level === 1 || chapters <= 12 ? [{ title: section.title, level: section.level, section: index }] : [],
  );
}

function contentsPageCount(flow: Flow, entries: readonly ContentsEntry[]): number {
  const row = lineHeightOf(flow.size(10)) * 1.12;
  const firstPage = Math.floor((flow.contentHeight - flow.size(19) * 1.6 - 16) / row);
  const otherPages = Math.floor(flow.contentHeight / row);
  if (entries.length <= firstPage) return 1;
  return 1 + Math.ceil((entries.length - firstPage) / otherPages);
}

function contents(
  flow: Flow,
  pages: LayoutPage[],
  entries: readonly ContentsEntry[],
  positions: Map<number, { page: number; top: number }>,
) {
  const size = flow.size(10);
  const row = lineHeightOf(size) * 1.12;
  let pageIndex = 0;
  let page = pages[0]!;
  let y = flow.top;
  const title = flow.size(19);
  page.ops.push({
    k: 'text',
    x: flow.left,
    y: y + baselineOf(title),
    font: 'bold',
    size: title,
    color: 'text',
    codes: encodeWinAnsi('Contents').codes,
  });
  y += title * 1.6 + 16;
  for (const entry of entries) {
    if (y + row > flow.bottom) {
      pageIndex += 1;
      page = pages[pageIndex] ?? page;
      y = flow.top;
    }
    const target = positions.get(entry.section);
    const number = target ? String(target.page + 1) : '';
    const indent = entry.level === 1 ? 0 : 16;
    const font: FontId = entry.level === 1 ? 'bold' : 'regular';
    const numberWidth = measureText(number, 'regular', size);
    const available = flow.contentWidth - indent - numberWidth - 16;
    const label = fitText(entry.title, font, size, available);
    const labelWidth = measureText(label, font, size);
    const baseline = y + baselineOf(size);
    page.ops.push({
      k: 'text',
      x: flow.left + indent,
      y: baseline,
      font,
      size,
      color: 'text',
      codes: encodeWinAnsi(label).codes,
    });
    // Dot leaders between the title and the page number.
    const pair = measureText(' .', 'regular', size);
    const from = flow.left + indent + labelWidth + 4;
    const to = flow.right - numberWidth - 4;
    const dots = Math.max(0, Math.floor((to - from) / pair));
    if (dots > 0)
      page.ops.push({
        k: 'text',
        x: to - dots * pair,
        y: baseline,
        font: 'regular',
        size,
        color: 'faint',
        codes: encodeWinAnsi(' .'.repeat(dots)).codes,
      });
    page.ops.push({
      k: 'text',
      x: flow.right - numberWidth,
      y: baseline,
      font: 'regular',
      size,
      color: 'muted',
      codes: encodeWinAnsi(number).codes,
    });
    if (target)
      page.ops.push({ k: 'link', x: flow.left, y, w: flow.contentWidth, h: row, page: target.page, top: target.top });
    y += row;
  }
}

function chapterTitle(flow: Flow, title: string) {
  const size = flow.size(19);
  const lines = wrap([{ text: title, bold: true }], { size, color: 'accent' }, flow.contentWidth, flow);
  flow.ensure(lines.length * size * 1.25 + 60);
  for (const line of lines) {
    drawLine(flow, line, flow.left, flow.y, size);
    flow.y += size * 1.25;
  }
  flow.y += 4;
  flow.add({ k: 'rect', x: flow.left, y: flow.y, w: 40, h: 2, fill: 'accent', stroke: null, width: 0 });
  flow.add({
    k: 'line',
    x1: flow.left + 40,
    y1: flow.y + 1,
    x2: flow.right,
    y2: flow.y + 1,
    color: 'grid',
    width: 0.5,
  });
  flow.y += 16;
}

function sectionTitle(flow: Flow, title: string) {
  const size = flow.size(13.5);
  if (!flow.atTop) flow.y += 12;
  const lines = wrap([{ text: title, bold: true }], { size, color: 'text' }, flow.contentWidth, flow);
  flow.ensure(lines.length * lineHeightOf(size) + lineHeightOf(flow.size(10)) * 2.5);
  flowLines(flow, lines, flow.left, size);
  flow.y += 4;
}

function runningHeaders(flow: Flow, document: ArtifactDocument, pages: readonly LayoutPage[]) {
  const small = flow.size(7.6);
  const total = pages.length;
  pages.forEach((page, index) => {
    if (page.kind === 'cover') return;
    const headerY = MARGIN.top - 26;
    const left = fitText(document.title, 'regular', small, flow.contentWidth * 0.55);
    page.ops.push({
      k: 'text',
      x: flow.left,
      y: headerY,
      font: 'regular',
      size: small,
      color: 'muted',
      codes: encodeWinAnsi(left).codes,
    });
    if (page.chapter) {
      const chapter = fitText(page.chapter, 'regular', small, flow.contentWidth * 0.4);
      page.ops.push({
        k: 'text',
        x: flow.right - measureText(chapter, 'regular', small),
        y: headerY,
        font: 'regular',
        size: small,
        color: 'muted',
        codes: encodeWinAnsi(chapter).codes,
      });
    }
    page.ops.push({
      k: 'line',
      x1: flow.left,
      y1: headerY + 5,
      x2: flow.right,
      y2: headerY + 5,
      color: 'grid',
      width: 0.5,
    });
    const footerY = flow.height - MARGIN.bottom + 30;
    const brand = fitText(
      `Institutional Liquidity Academy · ${document.label}`,
      'regular',
      small,
      flow.contentWidth * 0.6,
    );
    page.ops.push({
      k: 'text',
      x: flow.left,
      y: footerY,
      font: 'regular',
      size: small,
      color: 'faint',
      codes: encodeWinAnsi(brand).codes,
    });
    const number = `Page ${index + 1} of ${total}`;
    page.ops.push({
      k: 'text',
      x: flow.right - measureText(number, 'regular', small),
      y: footerY,
      font: 'regular',
      size: small,
      color: 'muted',
      codes: encodeWinAnsi(number).codes,
    });
  });
}

/** Lays out a document. Deterministic: the same document and options give the same pages. */
export function layoutDocument(
  document: ArtifactDocument,
  options: Pick<RenderOptions, 'pageSize' | 'typeScale' | 'cover' | 'toc' | 'chapterBreaks'>,
): Layout {
  const [width, height] = PAGE_DIMENSIONS[options.pageSize];
  const flow = new Flow(width, height, SCALES[options.typeScale]);
  if (options.cover) cover(flow, document);

  const entries = options.toc ? contentsEntries(document) : [];
  const contentsPages: LayoutPage[] = [];
  if (entries.length > 1) {
    const count = contentsPageCount(flow, entries);
    for (let index = 0; index < count; index += 1) {
      flow.chapter = 'Contents';
      flow.newPage('contents');
      contentsPages.push(flow.page);
    }
  }

  const positions = new Map<number, { page: number; top: number }>();
  let chapterEntry: OutlineEntry | null = null;
  flow.chapter = '';
  flow.newPage();
  document.sections.forEach((section, index) => {
    if (section.level === 1) {
      flow.chapter = section.title;
      if (options.chapterBreaks && !flow.atTop) flow.newPage();
      else if (!flow.atTop) flow.y += 18;
      flow.ensure(120);
      flow.page.chapter = flow.chapter;
      positions.set(index, { page: flow.pageIndex, top: flow.y });
      chapterEntry = { title: section.title, page: flow.pageIndex, top: flow.y, children: [] };
      flow.outline.push(chapterEntry);
      chapterTitle(flow, section.title);
    } else {
      flow.ensure(90);
      sectionTitle(flow, section.title);
      const top = flow.y - lineHeightOf(flow.size(13.5)) - 4;
      positions.set(index, { page: flow.pageIndex, top });
      const entry: OutlineEntry = { title: section.title, page: flow.pageIndex, top, children: [] };
      const parent = chapterEntry;
      if (parent) parent.children.push(entry);
      else flow.outline.push(entry);
    }
    for (const item of section.blocks) block(flow, item);
  });

  if (contentsPages.length > 0) contents(flow, contentsPages, entries, positions);
  runningHeaders(flow, document, flow.pages);
  return { width, height, pages: flow.pages, outline: flow.outline, missing: flow.missing };
}
