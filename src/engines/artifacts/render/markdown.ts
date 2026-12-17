/**
 * Markdown of an artifact (GitHub-flavoured: pipe tables and task lists), for notes apps such as Obsidian or Notion.
 * Charts become a line naming the chart and, for bars and lines, a table of their values.
 */

import { formatDay } from '../dates';
import type { ArtifactDocument, Block, Inline } from '../types';

const escapeText = (value: string) => value.replace(/([\\`*_[\]<>|])/g, '\\$1');
const cell = (value: string) => value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function inlineMarkdown(runs: readonly Inline[]): string {
  return runs
    .map((run) => {
      if (run.code) return `\`${run.text.replace(/`/g, "'")}\``;
      let out = escapeText(run.text).replace(/\n/g, '  \n');
      if (run.italic) out = `*${out}*`;
      if (run.bold) out = `**${out}**`;
      if (run.href && /^https?:\/\//.test(run.href)) out = `[${out}](${run.href})`;
      return out;
    })
    .join('');
}

function table(
  columns: readonly string[],
  rows: readonly string[][],
  align: readonly ('left' | 'right' | 'center' | undefined)[] = [],
): string {
  const head = `| ${columns.map(cell).join(' | ')} |`;
  const rule = `| ${columns.map((_, index) => (align[index] === 'right' ? '---:' : align[index] === 'center' ? ':---:' : '---')).join(' | ')} |`;
  const body = rows.map((row) => `| ${columns.map((_, index) => cell(row[index] ?? '')).join(' | ')} |`);
  return [head, rule, ...body].join('\n');
}

function blockMarkdown(block: Block): string {
  switch (block.type) {
    case 'heading':
      return `${'#'.repeat(block.level + 1)} ${block.text}`;
    case 'paragraph':
      return block.style === 'muted' || block.style === 'small'
        ? `*${inlineMarkdown(block.content)}*`
        : inlineMarkdown(block.content);
    case 'list':
      return block.items
        .map((item, index) => `${block.ordered ? `${index + 1}.` : '-'} ${inlineMarkdown(item)}`)
        .join('\n');
    case 'checklist':
      return block.items
        .map(
          (item) =>
            `- [${item.checked ? 'x' : ' '}] ${item.gate ? '**Gate:** ' : ''}${escapeText(item.text)}${item.detail ? ` *(${escapeText(item.detail)})*` : ''}`,
        )
        .join('\n');
    case 'table':
      return `${table(
        block.columns.map((column) => column.label),
        block.rows,
        block.columns.map((column) => column.align),
      )}${block.caption ? `\n\n*${escapeText(block.caption)}*` : ''}`;
    case 'callout': {
      const lines = [
        ...(block.title ? [`**${escapeText(block.title)}**`] : []),
        ...block.content.map((runs) => inlineMarkdown(runs)),
      ];
      return lines.map((line) => `> ${line}`).join('\n>\n');
    }
    case 'facts':
      return block.items.map((item) => `- **${escapeText(item.label)}:** ${escapeText(item.value)}`).join('\n');
    case 'stats':
      return table(
        ['Measure', 'Value', 'Detail'],
        block.items.map((item) => [item.label, item.value, item.detail ?? '']),
      );
    case 'bars':
      return `${block.title ? `**${escapeText(block.title)}**\n\n` : ''}${table(
        ['Item', 'Value'],
        block.items.map((item) => [item.label, item.display]),
        [undefined, 'right'],
      )}`;
    case 'line': {
      const step = Math.max(1, Math.ceil(block.points.length / 12));
      const sampled = block.points.filter((_, index) => index % step === 0 || index === block.points.length - 1);
      return `${block.title ? `**${escapeText(block.title)}**\n\n` : ''}${table(
        ['Point', `Value (${block.unit})`],
        sampled.map((point) => [point.label, String(Math.round(point.value * 100) / 100)]),
        [undefined, 'right'],
      )}`;
    }
    case 'figure':
      return `*Figure: ${escapeText(block.title)}.${block.caption ? ` ${escapeText(block.caption)}` : ''} (The chart is drawn in the PDF and HTML exports.)*`;
    case 'cards':
      return table(
        ['Front', 'Back', 'Tag'],
        block.cards.map((card) => [card.front, card.back, card.tag]),
      );
    case 'qa':
      return block.items
        .map((item, index) => {
          const lines = [`${index + 1}. **${escapeText(item.question)}**`];
          for (const option of item.options) lines.push(`   - ${escapeText(option)}`);
          if (block.showAnswers) {
            lines.push(`   - *Answer:* ${escapeText(item.answer)}`);
            if (item.explanation) lines.push(`   - *Why:* ${escapeText(item.explanation)}`);
          }
          return lines.join('\n');
        })
        .join('\n');
    case 'lines':
      return `${block.label ? `**${escapeText(block.label)}**\n\n` : ''}${Array.from({ length: Math.min(block.count, 12) }, () => '_______________________________________').join('\n\n')}`;
    case 'rule':
      return '---';
    case 'page-break':
      return '';
  }
}

export function renderMarkdown(document: ArtifactDocument): string {
  const out: string[] = [`# ${document.title}`];
  if (document.subtitle) out.push(`*${escapeText(document.subtitle)}*`);
  out.push(
    `${document.label} · generated ${formatDay(document.createdAt, document.timeZone)}${document.author ? ` for ${escapeText(document.author)}` : ''}`,
  );
  if (document.summary) out.push(escapeText(document.summary));
  if (document.facts.length > 0)
    out.push(document.facts.map((fact) => `- **${escapeText(fact.label)}:** ${escapeText(fact.value)}`).join('\n'));
  for (const section of document.sections) {
    out.push(`${section.level === 1 ? '##' : '###'} ${section.title}`);
    for (const block of section.blocks) {
      const markdown = blockMarkdown(block);
      if (markdown) out.push(markdown);
    }
  }
  out.push(
    '---\n*Institutional Liquidity Academy. Educational material, not financial advice. Charts are generated teaching markets, not real price history.*',
  );
  return `${out.join('\n\n')}\n`;
}
