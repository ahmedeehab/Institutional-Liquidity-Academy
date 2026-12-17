/**
 * Text to WinAnsi codes for the standard PDF fonts. Latin-1 maps one to one; the typographic marks of codes 128 to 159
 * (dashes, quotes, bullet, ellipsis, euro) map to their WinAnsi codes; arrows and maths signs fall back to ASCII; other
 * accented letters lose their accent. What still has no code becomes "?" and is counted, so the app can say that the
 * PDF lost characters (Arabic, Chinese, emoji) and offer the HTML or print export, which keeps them.
 */

const WIN_ANSI_HIGH: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

const FALLBACKS: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '↑': '^',
  '↓': 'v',
  '↔': '<->',
  '⇒': '=>',
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
  '≈': '~',
  '−': '-',
  '‐': '-',
  '‑': '-',
  '‒': '-',
  '―': '-',
  '′': "'",
  '″': '"',
  '∩': '&',
  '∪': '|',
  '✓': 'v',
  '✔': 'v',
  '✗': 'x',
  '✕': 'x',
  '★': '*',
  '☆': '*',
  '●': '•',
  '○': 'o',
  '▲': '^',
  '▼': 'v',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  '​': '',
  '‌': '',
  '‍': '',
  '﻿': '',
  '\t': ' ',
};

const QUESTION = 0x3f;

/** WinAnsi code of one character, or null when it has none. */
function codeOf(char: string): number | null {
  const point = char.codePointAt(0) ?? QUESTION;
  if (point === 0x0a) return 0x0a;
  if (point >= 0x20 && point <= 0x7e) return point;
  if (point >= 0xa0 && point <= 0xff) return point;
  return WIN_ANSI_HIGH[point] ?? null;
}

export interface EncodedText {
  codes: number[];
  /** Characters that had no WinAnsi code and were written as "?". */
  missing: number;
}

const cache = new Map<string, EncodedText>();

/** WinAnsi codes of a string; "\n" is kept (code 10) for the wrapper to break on. */
export function encodeWinAnsi(value: string): EncodedText {
  const cached = cache.get(value);
  if (cached) return cached;
  const codes: number[] = [];
  let missing = 0;
  for (const char of value.normalize('NFC')) {
    const direct = codeOf(char);
    if (direct !== null) {
      codes.push(direct);
      continue;
    }
    const fallback = FALLBACKS[char];
    if (fallback !== undefined) {
      for (const part of fallback) codes.push(codeOf(part) ?? QUESTION);
      continue;
    }
    const stripped = char.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    const plain = stripped.length > 0 ? [...stripped].map(codeOf) : [];
    const valid = plain.filter((code): code is number => code !== null);
    if (valid.length > 0 && valid.length === plain.length) {
      codes.push(...valid);
      continue;
    }
    if (/\p{M}/u.test(char)) continue;
    codes.push(QUESTION);
    missing += 1;
  }
  const encoded = { codes, missing };
  if (cache.size > 20_000) cache.clear();
  cache.set(value, encoded);
  return encoded;
}

/** Characters of a string the standard fonts cannot draw (for the export warning). */
export function unsupportedCharacters(value: string): number {
  return encodeWinAnsi(value).missing;
}

/** A PDF literal string of WinAnsi codes: parentheses and backslashes escaped, codes above 126 in octal. */
export function pdfLiteral(codes: readonly number[]): string {
  let out = '(';
  for (const code of codes) {
    if (code === 0x28 || code === 0x29 || code === 0x5c) out += `\\${String.fromCharCode(code)}`;
    else if (code < 0x20 || code > 0x7e) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(code);
  }
  return `${out})`;
}

/** A PDF text string for metadata and bookmarks: UTF-16BE with a byte order mark, in hex, so any script survives. */
export function pdfTextString(value: string): string {
  let hex = 'FEFF';
  for (let index = 0; index < value.length; index += 1)
    hex += value.charCodeAt(index).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}
