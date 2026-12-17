/**
 * Generates the app icons from one vector design: a resting liquidity level (dashed), two candles
 * whose highs build equal highs, and a third candle whose wick sweeps the level and reverses.
 *
 *   npm run icons
 *
 * Writes public/icons/{icon.svg, icon-192.png, icon-512.png, maskable-512.png},
 * src/app/icon.svg (favicon), src/app/apple-icon.png (180 px, no transparency for iOS) and
 * public/favicon.ico (16, 32 and 48 px), which browsers still request on their own.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = join(import.meta.dirname, '..', '..');

const COLORS = {
  background: '#0a0e12',
  level: '#4ab8e8',
  bull: '#4bc680',
  bear: '#f75d59',
};

/** The mark on a 512 × 512 canvas; `scale` shrinks it around the centre (maskable safe zone). */
function mark(scale: number): string {
  const offset = (512 * (1 - scale)) / 2;
  return `<g transform="translate(${offset} ${offset}) scale(${scale})">
    <path d="M72 170H440" stroke="${COLORS.level}" stroke-width="14" stroke-linecap="round" stroke-dasharray="34 30"/>
    <path d="M136 170V250M136 360V400" stroke="${COLORS.bull}" stroke-width="12" stroke-linecap="round"/>
    <rect x="104" y="250" width="64" height="110" rx="10" fill="${COLORS.bull}"/>
    <path d="M232 170V220M232 330V372" stroke="${COLORS.bull}" stroke-width="12" stroke-linecap="round"/>
    <rect x="200" y="220" width="64" height="110" rx="10" fill="${COLORS.bull}"/>
    <path d="M352 96V200M352 380V420" stroke="${COLORS.bear}" stroke-width="12" stroke-linecap="round"/>
    <rect x="312" y="200" width="80" height="180" rx="12" fill="${COLORS.bear}"/>
  </g>`;
}

function svg(shape: 'rounded' | 'square', scale: number): string {
  const background =
    shape === 'rounded'
      ? `<rect width="512" height="512" rx="112" fill="${COLORS.background}"/>`
      : `<rect width="512" height="512" fill="${COLORS.background}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${background}${mark(scale)}</svg>`;
}

function png(source: string, size: number): Buffer {
  return new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng();
}

const icons = join(ROOT, 'public', 'icons');
mkdirSync(icons, { recursive: true });

const rounded = svg('rounded', 1);
writeFileSync(join(icons, 'icon.svg'), rounded);
writeFileSync(join(ROOT, 'src', 'app', 'icon.svg'), rounded);
writeFileSync(join(icons, 'icon-192.png'), png(rounded, 192));
writeFileSync(join(icons, 'icon-512.png'), png(rounded, 512));
// Maskable icons are cropped to a circle by some platforms: keep the mark inside the central 80%.
writeFileSync(join(icons, 'maskable-512.png'), png(svg('square', 0.72), 512));
writeFileSync(join(ROOT, 'src', 'app', 'apple-icon.png'), png(svg('square', 0.86), 180));

/** An .ico file holding PNG images (supported by every current browser), largest last. */
function ico(images: Buffer[], sizes: number[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * images.length;
  images.forEach((image, index) => {
    const size = sizes[index]!;
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(image.byteLength, 8);
    entry.writeUInt32LE(offset, 12);
    offset += image.byteLength;
    entries.push(entry);
  });
  return Buffer.concat([header, ...entries, ...images]);
}

const faviconSizes = [16, 32, 48];
writeFileSync(
  join(ROOT, 'public', 'favicon.ico'),
  ico(
    faviconSizes.map((size) => png(rounded, size)),
    faviconSizes,
  ),
);

console.log('Icons written to public/icons, public/favicon.ico and src/app');
