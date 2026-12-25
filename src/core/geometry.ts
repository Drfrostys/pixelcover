import type { CoverColor, CoverRect, HandleId, Point } from './types';

export interface IntegerEdges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Maps client pointer coordinates into continuous original image pixel coordinates
 * using the displayed canvas bounding box. This naturally accounts for CSS layout,
 * editor zoom, scroll offset, and OS/browser display scaling (devicePixelRatio).
 */
export function clientToImagePoint(
  clientX: number,
  clientY: number,
  canvasRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  imageWidth: number,
  imageHeight: number,
): Point {
  if (canvasRect.width <= 0 || canvasRect.height <= 0 || imageWidth <= 0 || imageHeight <= 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: ((clientX - canvasRect.left) / canvasRect.width) * imageWidth,
    y: ((clientY - canvasRect.top) / canvasRect.height) * imageHeight,
  };
}

/**
 * Normalizes potentially reverse-dragged coordinates and rounds edges outward
 * (floor on left/top, ceil on right/bottom) so partially touched boundary pixels
 * are always covered cleanly.
 */
export function normalizeAndRoundOutward(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): IntegerEdges {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return {
    left: Math.floor(minX),
    top: Math.floor(minY),
    right: Math.ceil(maxX),
    bottom: Math.ceil(maxY),
  };
}

/**
 * Clips integer pixel edges to [0, imageWidth] x [0, imageHeight].
 * Returns null if the resulting rectangle has zero area inside the image.
 */
export function clipRectToImage(
  edges: IntegerEdges,
  imageWidth: number,
  imageHeight: number,
): PixelRect | null {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return null;
  }
  const left = Math.max(0, Math.min(imageWidth, edges.left));
  const top = Math.max(0, Math.min(imageHeight, edges.top));
  const right = Math.max(0, Math.min(imageWidth, edges.right));
  const bottom = Math.max(0, Math.min(imageHeight, edges.bottom));
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { x: left, y: top, width, height };
}

/**
 * Normalizes, rounds outward, and clips a drawn drag box into a valid PixelRect.
 */
export function buildClippedRectFromDrag(
  start: Point,
  end: Point,
  imageWidth: number,
  imageHeight: number,
): PixelRect | null {
  const edges = normalizeAndRoundOutward(start.x, start.y, end.x, end.y);
  return clipRectToImage(edges, imageWidth, imageHeight);
}

/**
 * Clamps a moved rectangle so its size remains intact and it stays within the image bounds.
 */
export function clampMovedRect(
  rect: CoverRect,
  deltaX: number,
  deltaY: number,
  imageWidth: number,
  imageHeight: number,
): CoverRect {
  const maxX = Math.max(0, imageWidth - rect.width);
  const maxY = Math.max(0, imageHeight - rect.height);
  const nextX = Math.round(Math.max(0, Math.min(maxX, rect.x + deltaX)));
  const nextY = Math.round(Math.max(0, Math.min(maxY, rect.y + deltaY)));
  return {
    ...rect,
    x: nextX,
    y: nextY,
  };
}

/**
 * Resizes a rectangle from a handle drag, supporting reverse dragging across opposite edges,
 * outward rounding, clipping to image bounds, and preserving at least a 1x1 pixel area.
 */
export function resizeRectWithHandle(
  origin: CoverRect,
  handle: HandleId,
  point: Point,
  imageWidth: number,
  imageHeight: number,
): CoverRect {
  let x1 = origin.x;
  let y1 = origin.y;
  let x2 = origin.x + origin.width;
  let y2 = origin.y + origin.height;

  if (handle.includes('w')) {
    x1 = point.x;
  }
  if (handle.includes('e')) {
    x2 = point.x;
  }
  if (handle.includes('n')) {
    y1 = point.y;
  }
  if (handle.includes('s')) {
    y2 = point.y;
  }

  const edges = normalizeAndRoundOutward(x1, y1, x2, y2);
  let left = Math.max(0, Math.min(imageWidth, edges.left));
  let top = Math.max(0, Math.min(imageHeight, edges.top));
  let right = Math.max(0, Math.min(imageWidth, edges.right));
  let bottom = Math.max(0, Math.min(imageHeight, edges.bottom));

  if (right <= left) {
    if (left >= imageWidth) {
      left = Math.max(0, imageWidth - 1);
      right = imageWidth;
    } else {
      right = Math.min(imageWidth, left + 1);
    }
  }
  if (bottom <= top) {
    if (top >= imageHeight) {
      top = Math.max(0, imageHeight - 1);
      bottom = imageHeight;
    } else {
      bottom = Math.min(imageHeight, top + 1);
    }
  }

  return {
    ...origin,
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * Sanitizes manually entered numeric coordinates into an integer rectangle
 * clipped to the image bounds, or null if outside/zero-sized.
 */
export function sanitizeCoordinateInput(
  x: number,
  y: number,
  width: number,
  height: number,
  color: CoverColor,
  id: string,
  imageWidth: number,
  imageHeight: number,
): CoverRect | null {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  const clipped = buildClippedRectFromDrag(
    { x, y },
    { x: x + width, y: y + height },
    imageWidth,
    imageHeight,
  );
  if (!clipped) {
    return null;
  }
  return {
    id,
    x: clipped.x,
    y: clipped.y,
    width: clipped.width,
    height: clipped.height,
    color,
  };
}

export interface HandlePosition {
  readonly id: HandleId;
  readonly x: number;
  readonly y: number;
  readonly cursor: string;
}

export function getHandlePositions(rect: CoverRect): readonly HandlePosition[] {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const rx = rect.x + rect.width;
  const by = rect.y + rect.height;
  return [
    { id: 'nw', x: rect.x, y: rect.y, cursor: 'nwse-resize' },
    { id: 'n', x: cx, y: rect.y, cursor: 'ns-resize' },
    { id: 'ne', x: rx, y: rect.y, cursor: 'nesw-resize' },
    { id: 'e', x: rx, y: cy, cursor: 'ew-resize' },
    { id: 'se', x: rx, y: by, cursor: 'nwse-resize' },
    { id: 's', x: cx, y: by, cursor: 'ns-resize' },
    { id: 'sw', x: rect.x, y: by, cursor: 'nesw-resize' },
    { id: 'w', x: rect.x, y: cy, cursor: 'ew-resize' },
  ];
}

export function hitTestHandle(
  point: Point,
  rect: CoverRect,
  displayScale: number,
  hitRadiusCss = 14,
): HandlePosition | null {
  const radius = hitRadiusCss / Math.max(0.05, displayScale);
  const handles = getHandlePositions(rect);
  let best: HandlePosition | null = null;
  let bestDist = Infinity;
  for (const h of handles) {
    const dx = point.x - h.x;
    const dy = point.y - h.y;
    if (Math.abs(dx) <= radius && Math.abs(dy) <= radius) {
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = h;
      }
    }
  }
  return best;
}

/**
 * Returns the topmost rectangle containing the point (iterating from top to bottom).
 */
export function hitTestRect(point: Point, rects: readonly CoverRect[]): CoverRect | null {
  for (let i = rects.length - 1; i >= 0; i -= 1) {
    const rect = rects[i];
    if (
      rect &&
      point.x >= rect.x &&
      point.x <= rect.x + rect.width &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.height
    ) {
      return rect;
    }
  }
  return null;
}

export function computeFitZoom(
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  paddingPx = 32,
): number {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return 1;
  }
  const availW = Math.max(120, viewportWidth - paddingPx);
  const availH = Math.max(120, viewportHeight - paddingPx);
  const raw = Math.min(availW / imageWidth, availH / imageHeight);
  return Math.max(0.1, Math.min(4, Number(raw.toFixed(3))));
}
