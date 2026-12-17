/**
 * CSS colour conversion for consumers that cannot read modern colour spaces (Lightweight Charts
 * draws on canvas and expects rgb/hex strings). Theme tokens are OKLCH; this converts them to sRGB.
 */

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function linearToSrgb(value: number): number {
  const v = Math.min(1, Math.max(0, value));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/** OKLCH (L 0–1, C, H in degrees) to sRGB channels 0–255. Out-of-gamut values are clipped. */
export function oklchToRgb(lightness: number, chroma: number, hueDegrees: number, alpha = 1): Rgba {
  const hue = (hueDegrees * Math.PI) / 180;
  const labA = chroma * Math.cos(hue);
  const labB = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * labA + 0.2158037573 * labB) ** 3;
  const m = (lightness - 0.1055613458 * labA - 0.0638541728 * labB) ** 3;
  const s = (lightness - 0.0894841775 * labA - 1.291485548 * labB) ** 3;
  const red = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const green = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const blue = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return {
    r: Math.round(linearToSrgb(red) * 255),
    g: Math.round(linearToSrgb(green) * 255),
    b: Math.round(linearToSrgb(blue) * 255),
    a: alpha,
  };
}

function parseNumber(token: string, percentScale: number): number {
  return token.endsWith('%') ? (Number.parseFloat(token) / 100) * percentScale : Number.parseFloat(token);
}

/** Parses "oklch(0.74 0.12 230)" or "oklch(0.74 0.12 230 / 0.5)"; null for other formats. */
export function parseOklch(value: string): Rgba | null {
  const match = /^oklch\(\s*([^)]+)\)$/i.exec(value.trim());
  if (!match?.[1]) return null;
  const [channels, alphaPart] = match[1].split('/').map((part) => part.trim());
  const [l, c, h] = (channels ?? '').split(/\s+/);
  if (l === undefined || c === undefined || h === undefined) return null;
  const alpha = alphaPart === undefined ? 1 : parseNumber(alphaPart, 1);
  const rgba = oklchToRgb(parseNumber(l, 1), parseNumber(c, 0.4), Number.parseFloat(h) || 0, alpha);
  return Number.isFinite(rgba.r) ? rgba : null;
}

export function rgbaToCss({ r, g, b, a }: Rgba): string {
  return a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

/** Any token value to a canvas-safe colour string; hex and rgb pass through unchanged. */
export function toCanvasColor(value: string, fallback = 'rgb(128, 128, 128)'): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (/^oklch\(/i.test(trimmed)) {
    const rgba = parseOklch(trimmed);
    return rgba ? rgbaToCss(rgba) : fallback;
  }
  return trimmed;
}
