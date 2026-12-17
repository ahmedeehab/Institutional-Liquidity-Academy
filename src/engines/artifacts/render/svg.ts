/** Chart geometry as SVG markup, for the HTML export and the in-app preview. */

import type { Shape, ShapeSet } from '../charts';
import type { Palette } from '../palette';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const n = (value: number) => String(Math.round(value * 100) / 100);

function shapeMarkup(shape: Shape, colors: Palette): string {
  switch (shape.kind) {
    case 'rect': {
      const fill = shape.fill ? colors[shape.fill] : 'none';
      const stroke = shape.stroke ? ` stroke="${colors[shape.stroke]}" stroke-width="${n(shape.width ?? 0.5)}"` : '';
      const dash = shape.dash ? ` stroke-dasharray="${shape.dash.join(' ')}"` : '';
      return `<rect x="${n(shape.x)}" y="${n(shape.y)}" width="${n(Math.max(0, shape.w))}" height="${n(Math.max(0, shape.h))}" fill="${fill}"${stroke}${dash}/>`;
    }
    case 'line': {
      const dash = shape.dash ? ` stroke-dasharray="${shape.dash.join(' ')}"` : '';
      return `<line x1="${n(shape.x1)}" y1="${n(shape.y1)}" x2="${n(shape.x2)}" y2="${n(shape.y2)}" stroke="${colors[shape.stroke]}" stroke-width="${n(shape.width)}"${dash}/>`;
    }
    case 'poly': {
      const points = shape.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');
      const fill = shape.fill ? colors[shape.fill] : 'none';
      const stroke = shape.stroke
        ? ` stroke="${colors[shape.stroke]}" stroke-width="${n(shape.width)}" stroke-linejoin="round" stroke-linecap="round"`
        : '';
      return shape.close
        ? `<polygon points="${points}" fill="${fill}"${stroke}/>`
        : `<polyline points="${points}" fill="${fill}"${stroke}/>`;
    }
    case 'text': {
      const weight = shape.bold ? ' font-weight="700"' : '';
      return `<text x="${n(shape.x)}" y="${n(shape.y)}" font-size="${n(shape.size)}" fill="${colors[shape.color]}" text-anchor="${shape.anchor}"${weight}>${escapeXml(shape.text)}</text>`;
    }
  }
}

/** A standalone `<svg>` element; it scales to its container's width. */
export function svgMarkup(set: ShapeSet, colors: Palette, label: string): string {
  return `<svg class="chart" viewBox="0 0 ${n(set.width)} ${n(set.height)}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(
    label,
  )}" font-family="Helvetica, Arial, sans-serif">${set.shapes.map((shape) => shapeMarkup(shape, colors)).join('')}</svg>`;
}
