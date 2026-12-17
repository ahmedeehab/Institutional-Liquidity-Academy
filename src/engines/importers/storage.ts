/** Storing imported bars: fixed-size chunks and a checksum of the bars (no parser needed). */

import type { BarColumns } from '../core';
import { CHUNK_BARS } from './options';

export interface BarChunk {
  index: number;
  start: number;
  end: number;
  length: number;
  bars: BarColumns;
}

/** Splits bars into stored chunks of `size`. */
export function chunkBars(bars: BarColumns, size = CHUNK_BARS): BarChunk[] {
  const chunks: BarChunk[] = [];
  for (let from = 0, index = 0; from < bars.length; from += size, index++) {
    const to = Math.min(bars.length, from + size);
    chunks.push({
      index,
      start: bars.t[from]!,
      end: bars.t[to - 1]!,
      length: to - from,
      bars: {
        t: bars.t.slice(from, to),
        o: bars.o.slice(from, to),
        h: bars.h.slice(from, to),
        l: bars.l.slice(from, to),
        c: bars.c.slice(from, to),
        v: bars.v.slice(from, to),
        length: to - from,
      },
    });
  }
  return chunks;
}

/** A 64-bit FNV-1a digest of the bars' bytes, as 16 hex digits: the same bars always give the same checksum. */
export function checksumBars(bars: BarColumns): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const) {
    const bytes = new Uint8Array(bars[key].buffer, bars[key].byteOffset, bars.length * 8);
    for (const byte of bytes) {
      a = Math.imul(a ^ byte, 0x01000193);
      b = Math.imul(b ^ byte, 0x01000193) ^ (b >>> 15);
    }
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
