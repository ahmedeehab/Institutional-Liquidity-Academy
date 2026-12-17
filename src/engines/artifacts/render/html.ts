/**
 * Standalone HTML of an artifact: one file with its styles and vector charts inside, readable on any device, printable
 * to PDF from any browser (with page breaks between chapters), and the in-app preview. Text keeps every script, so
 * this is also the export for notes written in Arabic or other scripts the standard PDF fonts lack.
 */

import { barShapes, figureShapes, lineShapes } from '../charts';
import { formatDay } from '../dates';
import { palette, toneColors, type Palette } from '../palette';
import type { ArtifactDocument, Block, Inline, RenderOptions } from '../types';
import { escapeXml, svgMarkup } from './svg';

const esc = escapeXml;

export function inlineHtml(runs: readonly Inline[]): string {
  return runs
    .map((run) => {
      let out = esc(run.text).replace(/\n/g, '<br>');
      if (run.code) out = `<code>${out}</code>`;
      if (run.italic) out = `<em>${out}</em>`;
      if (run.bold) out = `<strong>${out}</strong>`;
      if (run.href && /^https?:\/\//.test(run.href))
        out = `<a href="${esc(run.href)}" rel="noopener noreferrer" target="_blank">${out}</a>`;
      return out;
    })
    .join('');
}

function blockHtml(block: Block, colors: Palette): string {
  switch (block.type) {
    case 'heading':
      return `<h${block.level + 1}>${esc(block.text)}</h${block.level + 1}>`;
    case 'paragraph':
      return `<p${block.style ? ` class="${block.style}"` : ''}>${inlineHtml(block.content)}</p>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}>${block.items.map((item) => `<li>${inlineHtml(item)}</li>`).join('')}</${tag}>`;
    }
    case 'checklist':
      return `<ul class="checklist">${block.items
        .map(
          (item) =>
            `<li class="${item.checked ? 'done' : ''}"><span class="box" aria-hidden="true">${item.checked ? '&#10003;' : ''}</span><span>${
              item.gate ? '<b class="gate">Gate</b> ' : ''
            }${esc(item.text)}${item.detail ? `<small>${esc(item.detail)}</small>` : ''}</span><span class="sr">${
              item.checked ? '(done)' : '(to do)'
            }</span></li>`,
        )
        .join('')}</ul>`;
    case 'table':
      return `<div class="table"><table><thead><tr>${block.columns
        .map(
          (column) =>
            `<th${column.align && column.align !== 'left' ? ` class="${column.align}"` : ''}>${esc(column.label)}</th>`,
        )
        .join('')}</tr></thead><tbody>${block.rows
        .map(
          (row) =>
            `<tr>${block.columns
              .map(
                (column, index) =>
                  `<td${column.align && column.align !== 'left' ? ` class="${column.align}"` : ''}>${esc(row[index] ?? '')}</td>`,
              )
              .join('')}</tr>`,
        )
        .join('')}</tbody></table>${block.caption ? `<p class="caption">${esc(block.caption)}</p>` : ''}</div>`;
    case 'callout': {
      const tone = toneColors(block.tone);
      return `<aside class="callout" style="border-color:${colors[tone.strong]};background:${colors[tone.soft]}">${
        block.title ? `<p class="callout-title" style="color:${colors[tone.strong]}">${esc(block.title)}</p>` : ''
      }${block.content.map((runs) => `<p>${inlineHtml(runs)}</p>`).join('')}</aside>`;
    }
    case 'facts':
      return `<dl class="facts">${block.items.map((item) => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join('')}</dl>`;
    case 'stats':
      return `<div class="stats">${block.items
        .map(
          (item) =>
            `<div class="stat"><span class="stat-label">${esc(item.label)}</span><span class="stat-value"${
              item.tone ? ` style="color:${colors[toneColors(item.tone).strong]}"` : ''
            }>${esc(item.value)}</span>${item.detail ? `<span class="stat-detail">${esc(item.detail)}</span>` : ''}</div>`,
        )
        .join('')}</div>`;
    case 'bars':
      return block.items.length === 0
        ? ''
        : `<figure class="figure">${block.title ? `<figcaption class="chart-title">${esc(block.title)}</figcaption>` : ''}${svgMarkup(
            barShapes(block.items, 600, 9),
            colors,
            block.title,
          )}</figure>`;
    case 'line':
      return `<figure class="figure">${block.title ? `<figcaption class="chart-title">${esc(block.title)}</figcaption>` : ''}${svgMarkup(
        lineShapes(block.points, 600, 200, block.unit, 9),
        colors,
        block.title,
      )}</figure>`;
    case 'figure':
      return `<figure class="figure">${block.title ? `<figcaption class="chart-title">${esc(block.title)}</figcaption>` : ''}${svgMarkup(
        figureShapes(block.figure, 640, 300, 8),
        colors,
        `${block.title}. ${block.caption}`,
      )}${block.caption ? `<p class="caption">${esc(block.caption)}</p>` : ''}</figure>`;
    case 'cards':
      return `<div class="cards">${block.cards
        .map(
          (card) =>
            `<div class="card"><div class="front"><span class="tag">${esc(card.tag)}</span><p>${esc(card.front)}</p></div><div class="back"><span class="tag">Answer</span><p>${esc(
              card.back,
            )}</p></div></div>`,
        )
        .join('')}</div>`;
    case 'qa':
      return `<ol class="qa">${block.items
        .map(
          (item) =>
            `<li><p class="question">${esc(item.question)}</p>${item.tag ? `<p class="caption">${esc(item.tag)}</p>` : ''}${
              item.options.length > 0
                ? `<ul class="options">${item.options.map((option) => `<li>${esc(option)}</li>`).join('')}</ul>`
                : ''
            }${
              block.showAnswers
                ? `<p class="answer"><strong>Answer:</strong> ${esc(item.answer)}</p>${item.explanation ? `<p class="muted">${esc(item.explanation)}</p>` : ''}`
                : ''
            }</li>`,
        )
        .join('')}</ol>`;
    case 'lines':
      return `<div class="lines">${block.label ? `<p class="lines-label">${esc(block.label)}</p>` : ''}${'<span></span>'.repeat(
        Math.max(0, Math.min(40, block.count)),
      )}</div>`;
    case 'rule':
      return '<hr>';
    case 'page-break':
      return '<div class="page-break"></div>';
  }
}

/** Splits a selector list on its top-level commas (not those inside :is()). */
function splitSelectors(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** The document's styles, scoped to `.ila-doc` so the same rules serve the standalone file and the in-app preview. */
function styles(colors: Palette, options: Pick<RenderOptions, 'pageSize' | 'typeScale' | 'chapterBreaks'>): string {
  const base = options.typeScale === 'compact' ? 15 : options.typeScale === 'large' ? 18 : 16;
  const rules = [
    `{--text:${colors.text};--muted:${colors.muted};--faint:${colors.faint};--rule:${colors.rule};--grid:${colors.grid};--shade:${colors.shade};--accent:${colors.accent};--accent-soft:${colors.accentSoft};--tip:${colors.tip};--risk:${colors.risk};--link:${colors.note};box-sizing:border-box;display:block;max-width:820px;margin:0 auto;padding:24px 20px 48px;background:#fff;color:var(--text);font:${base}px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"Noto Sans","Noto Sans Arabic",sans-serif;text-align:start;-webkit-text-size-adjust:100%}`,
    ' *{box-sizing:border-box}',
    ' :is(h1,h2,h3,h4,h5){line-height:1.25;margin:1.4em 0 .5em}',
    ' h1{font-size:1.75em;color:var(--accent);padding-bottom:.35em;border-bottom:1px solid var(--grid)}',
    ' h2{font-size:1.3em} h3{font-size:1.12em} :is(h4,h5){font-size:1em}',
    ' p{margin:.55em 0}',
    ' .lead{font-size:1.1em} :is(.muted,.small){color:var(--muted)} .small{font-size:.85em}',
    ' a{color:var(--link)}',
    ' code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em;background:var(--shade);padding:0 .25em;border-radius:3px}',
    ' :is(ul,ol){padding-inline-start:1.4em} li{margin:.2em 0}',
    ' .cover{border-top:8px solid var(--accent);margin:-24px -20px 24px;padding:32px 20px 24px}',
    ' .cover .label{font-size:.78em;font-weight:700;letter-spacing:.06em;color:var(--accent);text-transform:uppercase;margin:16px 0 8px}',
    ' .cover h1{font-size:2.2em;color:var(--text);border:0;margin:.1em 0}',
    ' .cover .subtitle{font-size:1.15em;color:var(--muted)}',
    ' .cover .meta{font-size:.82em;color:var(--muted);border-top:1px solid var(--rule);padding-top:10px;margin-top:20px}',
    ' .toc{border:1px solid var(--grid);border-radius:8px;padding:12px 16px;margin:16px 0 8px}',
    ' .toc ol{margin:0;padding-inline-start:1.2em} .toc a{color:var(--text);text-decoration:none} .toc a:hover{color:var(--accent)}',
    ' .toc .level-2{list-style:none;margin-inline-start:.6em;font-size:.92em;color:var(--muted)}',
    ' .callout{border-inline-start:4px solid;border-radius:6px;padding:10px 14px;margin:1em 0;break-inside:avoid}',
    ' .callout p{margin:.3em 0} .callout-title{font-weight:700}',
    ' .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 16px;margin:1em 0}',
    ' .facts div{border-top:1px solid var(--grid);padding:6px 0}',
    ' .facts dt{font-size:.72em;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)} .facts dd{margin:0}',
    ' .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:1em 0}',
    ' .stat{border:1px solid var(--rule);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;break-inside:avoid}',
    ' .stat-label{font-size:.7em;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}',
    ' .stat-value{font-size:1.45em;font-weight:700} .stat-detail{font-size:.78em;color:var(--muted)}',
    ' .table{overflow-x:auto;margin:1em 0}',
    ' table{border-collapse:collapse;width:100%;font-size:.86em}',
    ' th{background:var(--shade);text-align:start;border-bottom:1.5px solid var(--muted)}',
    ' :is(th,td){padding:5px 8px;vertical-align:top} td{border-bottom:1px solid var(--grid)}',
    ' .right{text-align:end} .center{text-align:center}',
    ' tr{break-inside:avoid}',
    ' .caption{font-size:.8em;font-style:italic;color:var(--muted)}',
    ' .figure{margin:1.2em 0;break-inside:avoid} .chart-title{font-weight:700;font-size:.92em;margin-bottom:4px}',
    ' .chart{display:block;max-width:100%;height:auto}',
    ' .checklist{list-style:none;padding-inline-start:0}',
    ' .checklist li{display:flex;gap:10px;align-items:flex-start;margin:.45em 0}',
    ' .checklist .box{flex:none;width:1em;height:1em;margin-top:.3em;border:1.5px solid var(--muted);border-radius:3px;display:inline-flex;align-items:center;justify-content:center;font-size:.8em;color:var(--accent);font-weight:700}',
    ' .checklist small{display:block;color:var(--muted)} .gate{color:var(--risk)}',
    ' .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
    ' .cards{display:grid;gap:10px;margin:1em 0}',
    ' .card{display:grid;grid-template-columns:1fr 1fr;border:1px dashed var(--faint);border-radius:6px;break-inside:avoid;min-height:120px}',
    ' .card>div{padding:10px 12px} .card .back{border-inline-start:1px dashed var(--faint)}',
    ' .card .tag{display:block;font-size:.68em;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--accent)}',
    ' .card .back .tag{color:var(--muted)} .card .front p{font-weight:700}',
    ' .qa>li{margin:1em 0;break-inside:avoid} .qa .question{font-weight:700;margin:0} .qa .options{list-style:none;padding-inline-start:.6em}',
    ' .answer{color:var(--tip);font-size:.9em;margin-bottom:0}',
    ' .lines span{display:block;height:2em;border-bottom:1px solid var(--rule)} .lines-label{font-size:.8em;font-weight:700;color:var(--muted)}',
    ' hr{border:0;border-top:1px solid var(--rule);margin:1.5em 0}',
    ' .page-break{break-after:page}',
    ' .disclaimer{margin-top:40px;padding-top:12px;border-top:1px solid var(--rule);font-size:.78em;color:var(--muted)}',
    options.chapterBreaks ? ' .chapter{break-before:page}' : '',
  ];
  const scoped = rules.filter(Boolean).map((rule) =>
    rule.startsWith('{')
      ? `.ila-doc${rule}`
      : rule.replace(
          /(^|\} )\s?([^{}]+)\{/g,
          (_, lead: string, selector: string) =>
            `${lead}${splitSelectors(selector)
              .map((part) => `.ila-doc ${part}`)
              .join(',')}{`,
        ),
  );
  return `${scoped.join('\n')}
@media (max-width:560px){.ila-doc{padding:16px 14px 40px}.ila-doc .cover{margin:-16px -14px 20px;padding-left:14px;padding-right:14px}.ila-doc .card{grid-template-columns:1fr}.ila-doc .card .back{border-inline-start:0;border-top:1px dashed var(--faint)}}
@page{size:${options.pageSize === 'letter' ? 'letter' : 'A4'};margin:16mm 15mm}
@media print{body{margin:0}.ila-doc{max-width:none;padding:0}.ila-doc .cover{margin:0 0 24px;break-after:page;min-height:240mm}.ila-doc .toc{break-after:page;border:0}.ila-doc a{color:inherit;text-decoration:none}}
`;
}

export type HtmlOptions = Pick<RenderOptions, 'pageSize' | 'typeScale' | 'accent' | 'cover' | 'toc' | 'chapterBreaks'>;

/** The document's body markup and its scoped styles: the preview shows them in a shadow root, the file wraps them. */
export function htmlParts(document: ArtifactDocument, options: HtmlOptions): { css: string; body: string } {
  const colors = palette(options.accent);
  const parts: string[] = [];
  if (options.cover) {
    parts.push(
      `<header class="cover"><p class="label">${esc(document.label)}</p><h1>${esc(document.title)}</h1>${
        document.subtitle ? `<p class="subtitle">${esc(document.subtitle)}</p>` : ''
      }${document.summary ? `<p class="lead">${esc(document.summary)}</p>` : ''}${
        document.facts.length > 0
          ? `<dl class="facts">${document.facts.map((fact) => `<div><dt>${esc(fact.label)}</dt><dd>${esc(fact.value)}</dd></div>`).join('')}</dl>`
          : ''
      }<p class="meta">${document.author ? `Prepared for ${esc(document.author)} · ` : ''}Generated ${esc(
        formatDay(document.createdAt, document.timeZone),
      )} · content version ${esc(document.contentVersion)}</p></header>`,
    );
  } else parts.push(`<h1>${esc(document.title)}</h1>`);
  const chapters = document.sections.filter((section) => section.level === 1).length;
  if (options.toc && document.sections.length > 1) {
    parts.push(
      `<nav class="toc" aria-label="Contents"><strong>Contents</strong><ol>${document.sections
        .map((section, index) =>
          section.level === 1 || chapters === 0
            ? `<li><a href="#s${index + 1}">${esc(section.title)}</a></li>`
            : chapters <= 12
              ? `<li class="level-2"><a href="#s${index + 1}">${esc(section.title)}</a></li>`
              : '',
        )
        .join('')}</ol></nav>`,
    );
  }
  let open = false;
  document.sections.forEach((section, index) => {
    if (section.level === 1) {
      if (open) parts.push('</section>');
      parts.push(`<section class="chapter" id="s${index + 1}"><h1>${esc(section.title)}</h1>`);
      open = true;
    } else parts.push(`<h2 id="s${index + 1}">${esc(section.title)}</h2>`);
    for (const block of section.blocks) parts.push(blockHtml(block, colors));
  });
  if (open) parts.push('</section>');
  parts.push(
    '<p class="disclaimer">Institutional Liquidity Academy. Educational material, not financial advice. Charts are generated teaching markets, not real price history. Trading carries a risk of loss.</p>',
  );
  return { css: styles(colors, options), body: parts.join('\n') };
}

/** The whole document as one HTML file. */
export function renderHtml(document: ArtifactDocument, options: HtmlOptions): string {
  const { css, body } = htmlParts(document, options);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator" content="Institutional Liquidity Academy"><title>${esc(
    document.title,
  )}</title><style>body{margin:0;background:#fff}\n${css}</style></head><body><main class="ila-doc">${body}</main></body></html>`;
}
