/**
 * Deterministic randomness (Blueprint §14.1, step 1): xoshiro128** seeded through SplitMix32, with
 * named sub-streams so that changing one part of a scenario does not reshuffle every other part.
 */

import type { Prng, PrngState, Seed } from '../core';

/** 32-bit FNV-1a, used to turn stream names into seeds. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function splitMix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

const rotl = (value: number, shift: number) => ((value << shift) | (value >>> (32 - shift))) >>> 0;

class Xoshiro128 implements Prng {
  private s: [number, number, number, number];
  private spare: number | null = null;

  constructor(state: [number, number, number, number]) {
    // An all-zero state never leaves zero; nudge it.
    this.s = state.every((value) => value === 0) ? [1, 2, 3, 4] : state;
  }

  private nextUint32(): number {
    const s = this.s;
    const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = rotl(s[3], 11);
    s[0] >>>= 0;
    s[1] >>>= 0;
    s[2] >>>= 0;
    return result;
  }

  next(): number {
    return this.nextUint32() / 4294967296;
  }

  int(minInclusive: number, maxInclusive: number): number {
    return minInclusive + Math.floor(this.next() * (maxInclusive - minInclusive + 1));
  }

  uniform(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  normal(mean = 0, sd = 1): number {
    if (this.spare !== null) {
      const value = this.spare;
      this.spare = null;
      return mean + sd * value;
    }
    let u: number;
    let v: number;
    let s: number;
    do {
      u = this.next() * 2 - 1;
      v = this.next() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    const factor = Math.sqrt((-2 * Math.log(s)) / s);
    this.spare = v * factor;
    return mean + sd * u * factor;
  }

  /** Student-t with unit variance (for degrees of freedom above 2). */
  studentT(degreesOfFreedom: number): number {
    const df = Math.max(3, Math.round(degreesOfFreedom));
    let chiSquare = 0;
    for (let index = 0; index < df; index++) {
      const z = this.normal();
      chiSquare += z * z;
    }
    const t = this.normal() / Math.sqrt(chiSquare / df);
    return t * Math.sqrt((df - 2) / df);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick() from an empty list');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swap = this.int(0, index);
      [shuffled[index], shuffled[swap]] = [shuffled[swap]!, shuffled[index]!];
    }
    return shuffled;
  }

  fork(stream: string): Prng {
    const mix = splitMix32((this.s[0] ^ this.s[2] ^ hashString(stream)) >>> 0);
    return new Xoshiro128([mix(), mix(), mix(), mix()]);
  }

  snapshot(): PrngState {
    return { algorithm: 'xoshiro128**', state: [...this.s] };
  }
}

/** A generator for `seed`; the same seed always yields the same sequence. */
export function createPrng(seed: Seed, stream = 'root'): Prng {
  const mix = splitMix32((Math.trunc(seed) ^ hashString(stream)) >>> 0);
  return new Xoshiro128([mix(), mix(), mix(), mix()]);
}

/** Restores a generator from a snapshot. */
export function restorePrng(state: PrngState): Prng {
  return new Xoshiro128([...state.state]);
}
