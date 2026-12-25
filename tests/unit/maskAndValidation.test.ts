import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { DEMO_SAMPLE_COVERS } from '../../src/core/demoGenerator';
import { applyOpaqueMasksToRgba } from '../../src/core/exportPipeline';
import { HistoryStore } from '../../src/core/historyStore';
import { MAX_FILE_BYTES, validateImageBytes } from '../../src/core/imageValidation';
import type { CoverRect } from '../../src/core/types';
import { TRANSLATIONS } from '../../src/i18n';

function createSyntheticPngBytes(width: number, height: number): Uint8Array {
  const png = new PNG({ width, height });
  png.data.fill(120);
  return new Uint8Array(PNG.sync.write(png));
}

describe('masking engine, validation, history, and i18n', () => {
  it('bakes opaque black/white covers, resolves overlaps, and leaves control pixels untouched', () => {
    const width = 20;
    const height = 20;
    const src = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      src[i * 4] = 42;
      src[i * 4 + 1] = 137;
      src[i * 4 + 2] = 211;
      src[i * 4 + 3] = 128; // semi-transparent source pixel
    }

    const rects: CoverRect[] = [
      { id: '1', x: 2.8, y: 2.4, width: 6.5, height: 6.3, color: 'black' },
      { id: '2', x: 6, y: 6, width: 6, height: 6, color: 'white' },
    ];

    const out = applyOpaqueMasksToRgba(src, width, height, rects);

    // Control pixel (0, 0) untouched
    expect([out[0], out[1], out[2], out[3]]).toEqual([42, 137, 211, 128]);

    // Inside black-only region (3, 3): outward floor(2.8)=2, floor(2.4)=2
    const idxBlack = (2 * width + 2) * 4;
    expect([out[idxBlack], out[idxBlack + 1], out[idxBlack + 2], out[idxBlack + 3]]).toEqual([
      0, 0, 0, 255,
    ]);

    // Inside overlap region (7, 7): white drawn second wins and forces alpha=255
    const idxOverlap = (7 * width + 7) * 4;
    expect([
      out[idxOverlap],
      out[idxOverlap + 1],
      out[idxOverlap + 2],
      out[idxOverlap + 3],
    ]).toEqual([255, 255, 255, 255]);
  });

  it('validates supported formats and rejects corrupt, unsupported, empty, or oversized images', () => {
    const validPng = createSyntheticPngBytes(64, 48);
    expect(validateImageBytes(validPng, 'image/png')).toMatchObject({
      ok: true,
      mimeType: 'image/png',
      headerWidth: 64,
      headerHeight: 48,
    });

    // Empty file
    expect(validateImageBytes(new Uint8Array(0), 'image/png')).toMatchObject({
      ok: false,
      code: 'EMPTY_FILE',
    });

    // SVG pretending to be PNG
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(validateImageBytes(svgBytes, 'image/svg+xml')).toMatchObject({
      ok: false,
      code: 'UNSUPPORTED_TYPE',
    });
    expect(validateImageBytes(svgBytes, '')).toMatchObject({
      ok: false,
      code: 'UNSUPPORTED_TYPE',
    });

    // Oversized file size
    expect(validateImageBytes(validPng, 'image/png', MAX_FILE_BYTES + 1)).toMatchObject({
      ok: false,
      code: 'FILE_TOO_LARGE',
    });

    // Oversized dimension in PNG header (8193 x 10)
    const widePng = new Uint8Array(validPng);
    new DataView(widePng.buffer).setUint32(16, 8193, false);
    expect(validateImageBytes(widePng, 'image/png')).toMatchObject({
      ok: false,
      code: 'DIMENSIONS_TOO_LARGE',
    });

    // Too many pixels (7000 x 6000 = 42M > 36M)
    const hugeAreaPng = new Uint8Array(validPng);
    const view = new DataView(hugeAreaPng.buffer);
    view.setUint32(16, 7000, false);
    view.setUint32(20, 6000, false);
    expect(validateImageBytes(hugeAreaPng, 'image/png')).toMatchObject({
      ok: false,
      code: 'TOO_MANY_PIXELS',
    });

    // Corrupted PNG signature without IHDR
    expect(
      validateImageBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]), 'image/png'),
    ).toMatchObject({
      ok: false,
      code: 'UNREADABLE_IMAGE',
    });
  });

  it('tracks undo/redo and resets history completely', () => {
    const store = new HistoryStore();
    expect(store.canUndo()).toBe(false);
    const r1 = store.addRect({ x: 10, y: 10, width: 50, height: 20, color: 'black' });
    store.setRectColor(r1.id, 'white');
    expect(store.getState().rects[0]?.color).toBe('white');
    expect(store.canUndo()).toBe(true);

    expect(store.undo()).toBe(true);
    expect(store.getState().rects[0]?.color).toBe('black');
    expect(store.canRedo()).toBe(true);

    expect(store.redo()).toBe(true);
    expect(store.getState().rects[0]?.color).toBe('white');

    store.reset();
    expect(store.getState().rects).toEqual([]);
    expect(store.canUndo()).toBe(false);
    expect(store.canRedo()).toBe(false);
  });

  it('has matching English, French, and Arabic translation keys with proper RTL dir', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const frKeys = Object.keys(TRANSLATIONS.fr).sort();
    const arKeys = Object.keys(TRANSLATIONS.ar).sort();
    expect(frKeys).toEqual(enKeys);
    expect(arKeys).toEqual(enKeys);

    expect(TRANSLATIONS.en.dir).toBe('ltr');
    expect(TRANSLATIONS.fr.dir).toBe('ltr');
    expect(TRANSLATIONS.ar.dir).toBe('rtl');

    expect(Object.keys(TRANSLATIONS.fr.errorMessages).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.errorMessages).sort(),
    );
    expect(Object.keys(TRANSLATIONS.ar.errorMessages).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.errorMessages).sort(),
    );

    for (const lang of ['en', 'fr', 'ar'] as const) {
      const dict = TRANSLATIONS[lang];
      for (const [key, value] of Object.entries(dict)) {
        if (typeof value === 'string') {
          expect(value.trim().length, `${lang}.${key} should be non-empty`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps sample demo cover presets inside synthetic demo bounds', () => {
    expect(DEMO_SAMPLE_COVERS).toHaveLength(3);
    for (const rect of DEMO_SAMPLE_COVERS) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.width).toBeGreaterThan(0);
      expect(rect.height).toBeGreaterThan(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(1120);
      expect(rect.y + rect.height).toBeLessThanOrEqual(660);
    }
  });
});
