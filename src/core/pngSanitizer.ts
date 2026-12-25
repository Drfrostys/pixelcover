const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRITICAL_PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND']);

export interface PngChunkInfo {
  readonly type: string;
  readonly length: number;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function readChunkType(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset]!,
    bytes[offset + 1]!,
    bytes[offset + 2]!,
    bytes[offset + 3]!,
  );
}

export function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) {
    return false;
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Parses chunk headers from a PNG byte array without decoding IDAT pixels.
 */
export function inspectPngChunks(bytes: Uint8Array): readonly PngChunkInfo[] {
  if (!hasPngSignature(bytes)) {
    throw new Error('Invalid PNG signature');
  }
  const chunks: PngChunkInfo[] = [];
  let offset = PNG_SIGNATURE.length;
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = readChunkType(bytes, offset + 4);
    const totalChunkSize = 12 + length;
    if (offset + totalChunkSize > bytes.length) {
      throw new Error(`Truncated PNG chunk "${type}"`);
    }
    chunks.push({ type, length });
    offset += totalChunkSize;
    if (type === 'IEND') {
      break;
    }
  }
  if (chunks.length < 3 || chunks[0]?.type !== 'IHDR' || chunks[chunks.length - 1]?.type !== 'IEND') {
    throw new Error('Malformed PNG chunk structure');
  }
  return chunks;
}

/**
 * Strips all ancillary PNG chunks (eXIf, tEXt, iTXt, zTXt, iCCP, tIME, pHYs, sRGB, etc.)
 * keeping strictly critical image chunks (IHDR, PLTE, IDAT, IEND).
 * Guarantees zero imported or tool metadata survives in the exported PNG.
 */
export function stripAncillaryPngChunks(bytes: Uint8Array): Uint8Array {
  if (!hasPngSignature(bytes)) {
    throw new Error('Invalid PNG signature');
  }

  const keptSlices: Uint8Array[] = [PNG_SIGNATURE];
  let totalLength = PNG_SIGNATURE.length;
  let offset = PNG_SIGNATURE.length;
  let hasIhdr = false;
  let hasIdat = false;
  let hasIend = false;

  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = readChunkType(bytes, offset + 4);
    const totalChunkSize = 12 + length;
    if (offset + totalChunkSize > bytes.length) {
      throw new Error(`Truncated PNG chunk "${type}"`);
    }

    if (CRITICAL_PNG_CHUNKS.has(type)) {
      if (type === 'IHDR') hasIhdr = true;
      if (type === 'IDAT') hasIdat = true;
      if (type === 'IEND') hasIend = true;
      const slice = bytes.subarray(offset, offset + totalChunkSize);
      keptSlices.push(slice);
      totalLength += slice.length;
    }

    offset += totalChunkSize;
    if (type === 'IEND') {
      break;
    }
  }

  if (!hasIhdr || !hasIdat || !hasIend) {
    throw new Error('Missing required critical PNG chunks');
  }

  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const slice of keptSlices) {
    output.set(slice, cursor);
    cursor += slice.length;
  }
  return output;
}
