/**
 * The PDF writer: lays the document out (layout.ts) and writes PDF 1.7 with the five standard fonts, Flate-compressed
 * page content, a clickable contents page, bookmarks for every chapter and section, external links, and document
 * metadata. No dependencies besides fflate for compression; the same input always gives the same bytes.
 */

import { zlibSync } from 'fflate';
import { palette, rgb, type ColorRole, type Palette } from '../palette';
import type { ArtifactDocument, RenderOptions } from '../types';
import { pdfLiteral, pdfTextString } from './encoding';
import { asciiBytes, fileId, num, pdfDate, PdfFile } from './file';
import { FONT_IDS, FONT_NAMES, FONT_RESOURCES } from './fonts';
import { layoutDocument, type Layout, type Op, type OutlineEntry } from './layout';

export interface PdfResult {
  bytes: Uint8Array;
  pages: number;
  /** Characters the standard fonts could not draw (written as "?"). */
  missingCharacters: number;
}

function color(colors: Palette, role: ColorRole): string {
  return rgb(colors[role])
    .map((channel) => num(channel))
    .join(' ');
}

function dash(pattern: number[] | undefined): string {
  return pattern ? `[${pattern.map(num).join(' ')}] 0 d ` : '';
}

/** Page content for one page's operations; `height` flips the y axis. */
function pageContent(ops: readonly Op[], height: number, colors: Palette): string {
  const out: string[] = [];
  const y = (value: number) => num(height - value);
  for (const op of ops) {
    switch (op.k) {
      case 'text':
        if (op.codes.length === 0) break;
        out.push(
          `BT /${FONT_RESOURCES[op.font]} ${num(op.size)} Tf ${color(colors, op.color)} rg 1 0 0 1 ${num(op.x)} ${y(op.y)} Tm ${pdfLiteral(op.codes)} Tj ET`,
        );
        break;
      case 'rect': {
        const box = `${num(op.x)} ${y(op.y + op.h)} ${num(op.w)} ${num(op.h)} re`;
        if (op.fill && op.stroke)
          out.push(
            `q ${num(op.width)} w ${dash(op.dash)}${color(colors, op.fill)} rg ${color(colors, op.stroke)} RG ${box} B Q`,
          );
        else if (op.fill) out.push(`q ${color(colors, op.fill)} rg ${box} f Q`);
        else if (op.stroke) out.push(`q ${num(op.width)} w ${dash(op.dash)}${color(colors, op.stroke)} RG ${box} S Q`);
        break;
      }
      case 'line':
        out.push(
          `q ${num(op.width)} w ${dash(op.dash)}${color(colors, op.color)} RG ${num(op.x1)} ${y(op.y1)} m ${num(op.x2)} ${y(op.y2)} l S Q`,
        );
        break;
      case 'poly': {
        if (op.points.length === 0) break;
        const path = op.points.map(([px, py], index) => `${num(px)} ${y(py)} ${index === 0 ? 'm' : 'l'}`).join(' ');
        const close = op.close ? ' h' : '';
        if (op.fill && op.stroke)
          out.push(
            `q ${num(op.width)} w 1 j ${color(colors, op.fill)} rg ${color(colors, op.stroke)} RG ${path}${close} B Q`,
          );
        else if (op.fill) out.push(`q ${color(colors, op.fill)} rg ${path}${close} f Q`);
        else if (op.stroke) out.push(`q ${num(op.width)} w 1 j 1 J ${color(colors, op.stroke)} RG ${path}${close} S Q`);
        break;
      }
      case 'link':
      case 'uri':
        break;
    }
  }
  return out.join('\n');
}

function countOutline(entries: readonly OutlineEntry[]): number {
  return entries.reduce((sum, entry) => sum + 1 + countOutline(entry.children), 0);
}

/** Writes the outline items of one level; returns the first and last object numbers. */
function writeOutline(
  file: PdfFile,
  entries: readonly OutlineEntry[],
  parent: number,
  pageRefs: readonly number[],
  height: number,
): { first: number; last: number } | null {
  if (entries.length === 0) return null;
  const numbers = entries.map(() => file.reserve());
  entries.forEach((entry, index) => {
    const children = writeOutline(file, entry.children, numbers[index]!, pageRefs, height);
    const parts = [
      `/Title ${pdfTextString(entry.title)}`,
      `/Parent ${parent} 0 R`,
      `/Dest [${pageRefs[entry.page] ?? pageRefs[0]} 0 R /XYZ 0 ${num(height - entry.top + 14)} 0]`,
    ];
    if (index > 0) parts.push(`/Prev ${numbers[index - 1]} 0 R`);
    if (index < entries.length - 1) parts.push(`/Next ${numbers[index + 1]} 0 R`);
    if (children)
      parts.push(`/First ${children.first} 0 R /Last ${children.last} 0 R /Count -${countOutline(entry.children)}`);
    file.set(numbers[index]!, `<< ${parts.join(' ')} >>`);
  });
  return { first: numbers[0]!, last: numbers[numbers.length - 1]! };
}

function annotations(ops: readonly Op[], height: number, pageRefs: readonly number[]): string[] {
  const out: string[] = [];
  for (const op of ops) {
    if (op.k !== 'link' && op.k !== 'uri') continue;
    const rect = `[${num(op.x)} ${num(height - op.y - op.h)} ${num(op.x + op.w)} ${num(height - op.y)}]`;
    if (op.k === 'link') {
      const target = pageRefs[op.page];
      if (target !== undefined)
        out.push(
          `<< /Type /Annot /Subtype /Link /Rect ${rect} /Border [0 0 0] /Dest [${target} 0 R /XYZ 0 ${num(height - op.top + 14)} 0] >>`,
        );
    } else {
      const uri = [...op.uri].map((char) => char.charCodeAt(0)).filter((code) => code >= 0x20 && code <= 0x7e);
      out.push(
        `<< /Type /Annot /Subtype /Link /Rect ${rect} /Border [0 0 0] /A << /S /URI /URI ${pdfLiteral(uri)} >> >>`,
      );
    }
  }
  return out;
}

/** Serializes a layout to PDF bytes. */
export function writePdf(
  layout: Layout,
  document: ArtifactDocument,
  options: Pick<RenderOptions, 'accent' | 'compress'>,
): Uint8Array {
  const colors = palette(options.accent);
  const file = new PdfFile();
  const catalog = file.reserve();
  const pagesRoot = file.reserve();
  const info = file.reserve();
  const fonts = FONT_IDS.map((font) =>
    file.add(`<< /Type /Font /Subtype /Type1 /BaseFont /${FONT_NAMES[font]} /Encoding /WinAnsiEncoding >>`),
  );
  const resources = file.add(
    `<< /Font << ${FONT_IDS.map((font, index) => `/${FONT_RESOURCES[font]} ${fonts[index]} 0 R`).join(' ')} >> /ProcSet [/PDF /Text] >>`,
  );
  const pageRefs = layout.pages.map(() => file.reserve());
  const contentBytes: Uint8Array[] = [];
  layout.pages.forEach((page, index) => {
    const content = asciiBytes(pageContent(page.ops, layout.height, colors));
    contentBytes.push(content);
    const stream = file.reserve();
    if (options.compress) file.setStream(stream, '/Filter /FlateDecode', zlibSync(content, { level: 6 }));
    else file.setStream(stream, '', content);
    const annots = annotations(page.ops, layout.height, pageRefs);
    const annotRefs = annots.map((annot) => file.add(annot));
    file.set(
      pageRefs[index]!,
      `<< /Type /Page /Parent ${pagesRoot} 0 R /MediaBox [0 0 ${num(layout.width)} ${num(layout.height)}] /Resources ${resources} 0 R /Contents ${stream} 0 R${
        annotRefs.length > 0 ? ` /Annots [${annotRefs.map((ref) => `${ref} 0 R`).join(' ')}]` : ''
      } >>`,
    );
  });
  file.set(
    pagesRoot,
    `<< /Type /Pages /Kids [${pageRefs.map((ref) => `${ref} 0 R`).join(' ')}] /Count ${pageRefs.length} >>`,
  );

  let outlineRef: number | null = null;
  if (layout.outline.length > 0) {
    outlineRef = file.reserve();
    const items = writeOutline(file, layout.outline, outlineRef, pageRefs, layout.height);
    file.set(
      outlineRef,
      `<< /Type /Outlines${items ? ` /First ${items.first} 0 R /Last ${items.last} 0 R` : ''} /Count ${countOutline(layout.outline)} >>`,
    );
  }
  file.set(
    catalog,
    `<< /Type /Catalog /Pages ${pagesRoot} 0 R${outlineRef ? ` /Outlines ${outlineRef} 0 R /PageMode /UseOutlines` : ''} /ViewerPreferences << /DisplayDocTitle true >> /Lang (en) >>`,
  );
  const date = pdfDate(document.createdAt);
  file.set(
    info,
    `<< /Title ${pdfTextString(document.title)} /Author ${pdfTextString(document.author || 'Institutional Liquidity Academy')} /Subject ${pdfTextString(
      document.label,
    )} /Keywords ${pdfTextString(`${document.templateId}, liquidity, ICT, SMC`)} /Creator ${pdfTextString(
      'Institutional Liquidity Academy',
    )} /Producer ${pdfTextString('Institutional Liquidity Academy PDF writer 1.0')} /CreationDate (${date}) /ModDate (${date}) >>`,
  );
  const digestInput = new Uint8Array(contentBytes.reduce((sum, bytes) => sum + bytes.length, 0));
  let offset = 0;
  for (const bytes of contentBytes) {
    digestInput.set(bytes, offset);
    offset += bytes.length;
  }
  return file.bytes(catalog, info, fileId(digestInput));
}

/** Lays out and writes a document. */
export function renderPdf(document: ArtifactDocument, options: RenderOptions): PdfResult {
  const layout = layoutDocument(document, options);
  return { bytes: writePdf(layout, document, options), pages: layout.pages.length, missingCharacters: layout.missing };
}
