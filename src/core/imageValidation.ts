import { hasPngSignature } from './pngSanitizer';
import type { ImageValidationResult } from './types';

export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MiB
export const MAX_IMAGE_DIMENSION = 8192; // px
export const MAX_TOTAL_PIXELS = 36_000_000; // 36 MP (supports up to 8K UHD 7680x4320)

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16);
}

function isJpegHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isWebpHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  return (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  );
}

function extractPngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const ihdrType = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
  if (ihdrType !== 'IHDR') return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  if (width === 0 || height === 0) return null;
  return { width, height };
}

function extractJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) break;
    const marker = bytes[offset]!;
    offset += 1;

    // Standalone markers without length
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break; // EOI
      continue;
    }

    if (offset + 2 > bytes.length) break;
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;

    // SOF0..SOF15 excluding DHT (0xC4), JPG (0xC8), DAC (0xCC)
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof && segmentLength >= 7) {
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      if (width > 0 && height > 0) {
        return { width, height };
      }
      return null;
    }

    offset += segmentLength;
  }
  return null;
}

function extractWebpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const chunkId = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
  if (chunkId === 'VP8X' && bytes.length >= 30) {
    const width = readUint24LE(bytes, 24) + 1;
    const height = readUint24LE(bytes, 27) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunkId === 'VP8 ' && bytes.length >= 30) {
    if (bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const width = readUint16LE(bytes, 26) & 0x3fff;
      const height = readUint16LE(bytes, 28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }
  if (chunkId === 'VP8L' && bytes.length >= 25) {
    if (bytes[20] === 0x2f) {
      const bits =
        bytes[21]! | (bytes[22]! << 8) | (bytes[23]! << 16) | (bytes[24]! << 24);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }
  return null;
}

export function validateDimensions(
  width: number,
  height: number,
): { ok: true } | { ok: false; code: 'DIMENSIONS_TOO_LARGE' | 'TOO_MANY_PIXELS' | 'UNREADABLE_IMAGE'; details?: Record<string, number> } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, code: 'UNREADABLE_IMAGE' };
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    return {
      ok: false,
      code: 'DIMENSIONS_TOO_LARGE',
      details: { width, height, maxDimension: MAX_IMAGE_DIMENSION },
    };
  }
  const pixels = width * height;
  if (pixels > MAX_TOTAL_PIXELS) {
    return {
      ok: false,
      code: 'TOO_MANY_PIXELS',
      details: { width, height, maxPixels: MAX_TOTAL_PIXELS },
    };
  }
  return { ok: true };
}

/**
 * Validates file size, magic bytes, declared MIME type (if provided), and header dimensions
 * before allocating large browser image buffers.
 */
export function validateImageBytes(
  bytes: Uint8Array,
  declaredMimeType = '',
  declaredSize = bytes.length,
): ImageValidationResult {
  if (declaredSize <= 0 || bytes.length === 0) {
    return { ok: false, code: 'EMPTY_FILE' };
  }

  if (declaredSize > MAX_FILE_BYTES) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      details: {
        sizeMb: Number((declaredSize / (1024 * 1024)).toFixed(1)),
        maxMb: MAX_FILE_BYTES / (1024 * 1024),
      },
    };
  }

  // Reject explicitly unsupported MIME types even before magic check (e.g. image/svg+xml, image/gif)
  const normalizedMime = declaredMimeType.trim().toLowerCase();
  if (normalizedMime !== '' && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return { ok: false, code: 'UNSUPPORTED_TYPE' };
  }

  let detectedMime: 'image/png' | 'image/jpeg' | 'image/webp' | null = null;
  let formatLabel: 'PNG' | 'JPEG' | 'WebP' | null = null;
  let dims: { width: number; height: number } | null = null;

  if (hasPngSignature(bytes)) {
    detectedMime = 'image/png';
    formatLabel = 'PNG';
    dims = extractPngDimensions(bytes);
    if (!dims) {
      return { ok: false, code: 'UNREADABLE_IMAGE' };
    }
  } else if (isJpegHeader(bytes)) {
    detectedMime = 'image/jpeg';
    formatLabel = 'JPEG';
    dims = extractJpegDimensions(bytes);
  } else if (isWebpHeader(bytes)) {
    detectedMime = 'image/webp';
    formatLabel = 'WebP';
    dims = extractWebpDimensions(bytes);
  }

  if (!detectedMime || !formatLabel) {
    return { ok: false, code: 'UNSUPPORTED_TYPE' };
  }

  if (dims) {
    const dimCheck = validateDimensions(dims.width, dims.height);
    if (!dimCheck.ok) {
      return dimCheck;
    }
  }

  return {
    ok: true,
    mimeType: detectedMime,
    formatLabel,
    headerWidth: dims?.width,
    headerHeight: dims?.height,
  };
}
