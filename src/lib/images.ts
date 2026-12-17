/**
 * Pictures the user adds (journal screenshots): read from a file or the clipboard, scaled down to a size worth
 * keeping, re-encoded (which also drops camera metadata such as location), with a thumbnail for lists.
 */

/** Longest side kept for a screenshot. */
export const MAX_IMAGE_SIDE = 2000;
/** Files larger than this are refused before decoding. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const THUMBNAIL_SIDE = 320;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export interface PreparedImage {
  blob: Blob;
  thumbnail: Blob;
  mime: string;
  width: number;
  height: number;
}

export class ImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageError';
  }
}

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function encodeCanvas(canvas: AnyCanvas, type: string, quality?: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageError('The picture could not be saved.'))),
      type,
      quality,
    ),
  );
}

function context2d(canvas: AnyCanvas) {
  const context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = canvas.getContext('2d');
  if (!context) throw new ImageError('This browser cannot draw pictures.');
  return context;
}

/** Fits a size inside a square of `side`, never enlarging. */
export function fit(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Draws a picture source scaled into a new canvas and encodes it. */
export async function encodeScaled(
  source: CanvasImageSource,
  width: number,
  height: number,
  side: number,
  type: string,
  quality?: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const size = fit(width, height, side);
  const canvas = makeCanvas(size.width, size.height);
  const context = context2d(canvas);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, size.width, size.height);
  return { blob: await encodeCanvas(canvas, type, quality), ...size };
}

/** A user's picture made ready to store: scaled to at most 2000 px, PNG kept as PNG, photos as JPEG. */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) throw new ImageError('Choose a picture (PNG, JPEG, WebP or GIF).');
  if (file.size > MAX_IMAGE_BYTES) throw new ImageError('Pictures up to 25 MB can be added.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageError('This picture could not be read.');
  }
  try {
    const type = file.type === 'image/png' || file.type === 'image/gif' ? 'image/png' : 'image/jpeg';
    const main = await encodeScaled(bitmap, bitmap.width, bitmap.height, MAX_IMAGE_SIDE, type, 0.9);
    const thumbnail = await encodeScaled(bitmap, bitmap.width, bitmap.height, THUMBNAIL_SIDE, 'image/jpeg', 0.8);
    return { blob: main.blob, thumbnail: thumbnail.blob, mime: type, width: main.width, height: main.height };
  } finally {
    bitmap.close();
  }
}

/** The first picture on the clipboard of a paste event, if any. */
export function pastedImage(event: ClipboardEvent | { clipboardData: DataTransfer | null }): File | null {
  const items = event.clipboardData?.items;
  if (!items) return null;
  for (const item of Array.from(items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

/** A Blob as a data: URL (for exports). */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new ImageError('The picture could not be read.'));
    reader.readAsDataURL(blob);
  });
}
