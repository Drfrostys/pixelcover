import { describe, expect, it } from 'vitest';
import {
  buildClippedRectFromDrag,
  clampMovedRect,
  clientToImagePoint,
  clipRectToImage,
  hitTestRect,
  normalizeAndRoundOutward,
  resizeRectWithHandle,
  sanitizeCoordinateInput,
} from '../../src/core/geometry';
import type { CoverRect } from '../../src/core/types';

describe('geometry & pixel mapping', () => {
  it('rounds fractional edges outward and handles reverse drag', () => {
    const forward = normalizeAndRoundOutward(10.8, 20.9, 50.1, 40.2);
    expect(forward).toEqual({ left: 10, top: 20, right: 51, bottom: 41 });

    const reverse = normalizeAndRoundOutward(50.1, 40.2, 10.8, 20.9);
    expect(reverse).toEqual({ left: 10, top: 20, right: 51, bottom: 41 });

    const exact = normalizeAndRoundOutward(10, 20, 50, 40);
    expect(exact).toEqual({ left: 10, top: 20, right: 50, bottom: 40 });
  });

  it('clips edges cleanly to image boundaries and drops outside drags', () => {
    const clipped = buildClippedRectFromDrag(
      { x: 120, y: 80 },
      { x: -20.5, y: -10.2 },
      200,
      100,
    );
    expect(clipped).toEqual({ x: 0, y: 0, width: 120, height: 80 });

    const bottomRightClip = buildClippedRectFromDrag(
      { x: 180.4, y: 75.7 },
      { x: 260, y: 150 },
      200,
      100,
    );
    expect(bottomRightClip).toEqual({ x: 180, y: 75, width: 20, height: 25 });

    const completelyOutside = clipRectToImage(
      { left: 205, top: 10, right: 250, bottom: 50 },
      200,
      100,
    );
    expect(completelyOutside).toBeNull();
  });

  it('maps client coordinates accurately across zoom and offset', () => {
    const point = clientToImagePoint(
      250,
      175,
      { left: 100, top: 50, width: 600, height: 300 },
      1200,
      600,
    );
    expect(point.x).toBeCloseTo(300);
    expect(point.y).toBeCloseTo(250);
  });

  it('clamps moved rectangles inside image bounds while preserving size', () => {
    const rect: CoverRect = { id: 'c1', x: 50, y: 40, width: 80, height: 30, color: 'black' };
    expect(clampMovedRect(rect, -100, -100, 200, 100)).toMatchObject({
      x: 0,
      y: 0,
      width: 80,
      height: 30,
    });
    expect(clampMovedRect(rect, 300, 300, 200, 100)).toMatchObject({
      x: 120,
      y: 70,
      width: 80,
      height: 30,
    });
  });

  it('supports resizing via handles including reverse drag past opposite edge', () => {
    const rect: CoverRect = { id: 'c1', x: 40, y: 40, width: 60, height: 30, color: 'white' };
    // Drag east handle left of west edge (x=40) to x=15.3
    const flipped = resizeRectWithHandle(rect, 'e', { x: 15.3, y: 55 }, 200, 100);
    expect(flipped).toMatchObject({ x: 15, y: 40, width: 25, height: 30 });

    // Drag nw handle outside top-left image corner
    const clipped = resizeRectWithHandle(rect, 'nw', { x: -12, y: -5 }, 200, 100);
    expect(clipped).toMatchObject({ x: 0, y: 0, width: 100, height: 70 });
  });

  it('hit tests topmost overlapping rectangle', () => {
    const bottom: CoverRect = { id: 'a', x: 10, y: 10, width: 100, height: 100, color: 'black' };
    const top: CoverRect = { id: 'b', x: 40, y: 40, width: 50, height: 50, color: 'white' };
    expect(hitTestRect({ x: 50, y: 50 }, [bottom, top])?.id).toBe('b');
    expect(hitTestRect({ x: 20, y: 20 }, [bottom, top])?.id).toBe('a');
    expect(hitTestRect({ x: 5, y: 5 }, [bottom, top])).toBeNull();
  });

  it('sanitizes numeric coordinate inputs and clips them to image bounds', () => {
    const rect = sanitizeCoordinateInput(-10, 20, 50, 40, 'black', 'id1', 100, 100);
    expect(rect).toEqual({ id: 'id1', x: 0, y: 20, width: 40, height: 40, color: 'black' });
    expect(sanitizeCoordinateInput(10, 10, 0, 20, 'black', 'id2', 100, 100)).toBeNull();
  });
});
