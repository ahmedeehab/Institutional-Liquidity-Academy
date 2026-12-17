/**
 * The PDF file syntax (ISO 32000-1, section 7): numbered objects, streams, the cross-reference table and the trailer.
 * Object bodies are ASCII (every string is escaped or hex); stream data may be binary.
 */

const ascii = (value: string): Uint8Array => {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) bytes[index] = value.charCodeAt(index) & 0xff;
  return bytes;
};

export class PdfFile {
  private readonly bodies = new Map<number, Uint8Array[]>();
  private next = 1;

  /** A new object number, for objects that refer to each other before they are written. */
  reserve(): number {
    const number = this.next;
    this.next += 1;
    return number;
  }

  /** Writes an object (a dictionary, array or number) under a reserved number. */
  set(number: number, body: string): void {
    this.bodies.set(number, [ascii(body)]);
  }

  /** Writes a stream object; `dict` holds the entries besides /Length. */
  setStream(number: number, dict: string, data: Uint8Array): void {
    this.bodies.set(number, [ascii(`<< ${dict} /Length ${data.length} >>\nstream\n`), data, ascii('\nendstream')]);
  }

  add(body: string): number {
    const number = this.reserve();
    this.set(number, body);
    return number;
  }

  /** The whole file. `id` is a 32-digit hex digest of the content, written twice as the file identifier. */
  bytes(root: number, info: number, id: string): Uint8Array {
    const chunks: Uint8Array[] = [];
    let length = 0;
    const push = (chunk: Uint8Array) => {
      chunks.push(chunk);
      length += chunk.length;
    };
    push(ascii('%PDF-1.7\n%âãÏÓ\n'));
    const offsets: number[] = [];
    for (let number = 1; number < this.next; number += 1) {
      const body = this.bodies.get(number);
      if (!body) throw new Error(`PDF object ${number} was reserved but never written`);
      offsets[number] = length;
      push(ascii(`${number} 0 obj\n`));
      for (const part of body) push(part);
      push(ascii('\nendobj\n'));
    }
    const xref = length;
    let table = `xref\n0 ${this.next}\n0000000000 65535 f \n`;
    for (let number = 1; number < this.next; number += 1)
      table += `${String(offsets[number]).padStart(10, '0')} 00000 n \n`;
    push(ascii(table));
    push(
      ascii(
        `trailer\n<< /Size ${this.next} /Root ${root} 0 R /Info ${info} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`,
      ),
    );
    const out = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }
}

export { ascii as asciiBytes };

/** A PDF number: at most three decimals, no exponent, no trailing zeros. */
export function num(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 1000) / 1000;
  if (Object.is(rounded, -0)) return '0';
  return String(rounded);
}

/** A PDF date (section 7.9.4) in UTC. */
export function pdfDate(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(
    date.getUTCMinutes(),
  )}${pad(date.getUTCSeconds())}Z`;
}

/** FNV-1a over the bytes, four times with different seeds: a stable 32-digit file identifier (not a security hash). */
export function fileId(bytes: Uint8Array): string {
  let out = '';
  for (const seed of [0x811c9dc5, 0x01000193, 0x5bd1e995, 0x27d4eb2f]) {
    let hash = seed >>> 0;
    for (const byte of bytes) {
      hash ^= byte;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    out += hash.toString(16).padStart(8, '0');
  }
  return out;
}
