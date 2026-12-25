import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { inspectPngChunks, stripAncillaryPngChunks } from '../../src/core/pngSanitizer';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

function injectMetadataChunksIntoPng(
  pngBytes: Uint8Array,
  extraChunks: Array<{ type: string; text: string }>,
): Uint8Array {
  // Insert artificial chunks immediately after IHDR (byte 8 + 25 = 33)
  const head = pngBytes.subarray(0, 33);
  const tail = pngBytes.subarray(33);
  const encodedChunks = extraChunks.map((c) =>
    makePngChunk(c.type, new TextEncoder().encode(c.text)),
  );
  const totalLen =
    head.length + tail.length + encodedChunks.reduce((acc, buf) => acc + buf.length, 0);
  const result = new Uint8Array(totalLen);
  let cursor = 0;
  result.set(head, cursor);
  cursor += head.length;
  for (const chunk of encodedChunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  result.set(tail, cursor);
  return result;
}

describe('pngSanitizer', () => {
  it('strips all ancillary metadata chunks while preserving valid pixel decoding', () => {
    const png = new PNG({ width: 8, height: 8 });
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const idx = (y * 8 + x) * 4;
        png.data[idx] = x * 30;
        png.data[idx + 1] = y * 30;
        png.data[idx + 2] = 180;
        png.data[idx + 3] = 255;
      }
    }
    const cleanEncoded = new Uint8Array(PNG.sync.write(png));
    const polluted = injectMetadataChunksIntoPng(cleanEncoded, [
      { type: 'tEXt', text: 'Author\0ARTIFICIAL_AUTHOR_TAG' },
      { type: 'iTXt', text: 'Comment\0\0\0\0SECRET_LOCAL_PATH=/demo/secret' },
      { type: 'eXIf', text: 'Exif\0\0FAKE_GPS_COORDINATES_48_8566' },
      { type: 'pHYs', text: '\x00\x00\x0b\x13\x00\x00\x0b\x13\x01' },
    ]);

    const pollutedChunks = inspectPngChunks(polluted).map((c) => c.type);
    expect(pollutedChunks).toContain('tEXt');
    expect(pollutedChunks).toContain('iTXt');
    expect(pollutedChunks).toContain('eXIf');
    expect(pollutedChunks).toContain('pHYs');

    const stripped = stripAncillaryPngChunks(polluted);
    const strippedChunks = inspectPngChunks(stripped).map((c) => c.type);
    expect(strippedChunks).toEqual(['IHDR', 'IDAT', 'IEND']);

    const asciiDump = new TextDecoder('latin1').decode(stripped);
    expect(asciiDump).not.toContain('ARTIFICIAL_AUTHOR_TAG');
    expect(asciiDump).not.toContain('SECRET_LOCAL_PATH');
    expect(asciiDump).not.toContain('FAKE_GPS_COORDINATES');

    // Re-decode in independent pngjs decoder
    const decoded = PNG.sync.read(Buffer.from(stripped));
    expect(decoded.width).toBe(8);
    expect(decoded.height).toBe(8);
    expect(Buffer.compare(decoded.data, png.data)).toBe(0);
  });
});
