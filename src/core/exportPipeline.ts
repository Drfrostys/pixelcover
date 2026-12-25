import { validateDimensions, validateImageBytes } from './imageValidation';
import { ObjectUrlRegistry } from './objectUrlRegistry';
import { inspectPngChunks, stripAncillaryPngChunks } from './pngSanitizer';
import type { CoverRect, ExportResult, LoadedImageSource, ValidationFailure } from './types';

export const GENERIC_EXPORT_FILENAME = 'pixelcover-redacted.png';

/**
 * Applies opaque black (#000000) or white (#ffffff) masks directly to a copy
 * of the RGBA pixel buffer, rounding edges outward and clipping to image bounds.
 * Overlapping covers resolve in array order (later cover overwrites earlier ones).
 */
export function applyOpaqueMasksToRgba(
  sourceRgba: Uint8ClampedArray,
  width: number,
  height: number,
  rects: readonly CoverRect[],
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(sourceRgba);

  for (const rect of rects) {
    const left = Math.max(0, Math.min(width, Math.floor(rect.x)));
    const top = Math.max(0, Math.min(height, Math.floor(rect.y)));
    const right = Math.max(0, Math.min(width, Math.ceil(rect.x + rect.width)));
    const bottom = Math.max(0, Math.min(height, Math.ceil(rect.y + rect.height)));

    if (right <= left || bottom <= top) {
      continue;
    }

    const fillChannel = rect.color === 'white' ? 255 : 0;

    for (let y = top; y < bottom; y += 1) {
      let idx = (y * width + left) * 4;
      const rowEnd = (y * width + right) * 4;
      while (idx < rowEnd) {
        output[idx] = fillChannel;
        output[idx + 1] = fillChannel;
        output[idx + 2] = fillChannel;
        output[idx + 3] = 255;
        idx += 4;
      }
    }
  }

  return output;
}

export class ImageLoadError extends Error {
  readonly validation: ValidationFailure;

  constructor(validation: ValidationFailure) {
    super(validation.code);
    this.name = 'ImageLoadError';
    this.validation = validation;
  }
}

async function decodeWithImageElement(
  blob: Blob,
  urlRegistry: ObjectUrlRegistry,
): Promise<HTMLImageElement> {
  const objectUrl = urlRegistry.create(blob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = objectUrl;
    });
    return img;
  } finally {
    urlRegistry.revoke(objectUrl);
  }
}

/**
 * Validates and decodes a user-provided Blob/File strictly in memory into
 * an orientation-normalized RGBA pixel buffer, releasing all temporary URLs
 * and bitmaps immediately.
 */
export async function loadImageFileInMemory(
  file: Blob,
  urlRegistry: ObjectUrlRegistry,
): Promise<LoadedImageSource> {
  const headerBuffer = await file.slice(0, Math.min(file.size, 256 * 1024)).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuffer);
  const validation = validateImageBytes(headerBytes, file.type, file.size);
  if (!validation.ok) {
    throw new ImageLoadError(validation);
  }

  let width = 0;
  let height = 0;
  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      imgEl = await decodeWithImageElement(file, urlRegistry);
      width = imgEl.naturalWidth;
      height = imgEl.naturalHeight;
    }
  } catch {
    throw new ImageLoadError({ ok: false, code: 'UNREADABLE_IMAGE' });
  }

  const dimCheck = validateDimensions(width, height);
  if (!dimCheck.ok) {
    bitmap?.close();
    throw new ImageLoadError(dimCheck);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    bitmap?.close();
    throw new ImageLoadError({ ok: false, code: 'UNREADABLE_IMAGE' });
  }

  ctx.imageSmoothingEnabled = false;
  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
  } else if (imgEl) {
    ctx.drawImage(imgEl, 0, 0, width, height);
    imgEl.src = '';
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  // Release temporary backing store
  canvas.width = 0;
  canvas.height = 0;

  return {
    width,
    height,
    sourceRgba: new Uint8ClampedArray(imageData.data),
    isDemo: false,
    formatLabel: validation.formatLabel,
  };
}

/**
 * Renders a brand-new flattened PNG at original image dimensions with opaque masks
 * baked directly into pixel values and all ancillary metadata chunks stripped.
 */
export async function exportRedactedPng(
  source: LoadedImageSource,
  rects: readonly CoverRect[],
): Promise<ExportResult> {
  const maskedRgba = applyOpaqueMasksToRgba(
    source.sourceRgba,
    source.width,
    source.height,
    rects,
  );

  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for PNG export');
  }

  const exportImageData = new ImageData(
    new Uint8ClampedArray(maskedRgba),
    source.width,
    source.height,
  );
  ctx.putImageData(exportImageData, 0, 0);

  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('PNG encoding failed'));
      }
    }, 'image/png');
  });

  canvas.width = 0;
  canvas.height = 0;

  const rawBytes = new Uint8Array(await rawBlob.arrayBuffer());
  const sanitizedBytes = stripAncillaryPngChunks(rawBytes);
  const chunks = inspectPngChunks(sanitizedBytes);
  const cleanCopy = new Uint8Array(sanitizedBytes);

  return {
    blob: new Blob([cleanCopy], { type: 'image/png' }),
    bytes: cleanCopy,
    width: source.width,
    height: source.height,
    coverCount: rects.length,
    chunkTypes: chunks.map((c) => c.type),
  };
}
