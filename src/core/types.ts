export type CoverColor = 'black' | 'white';

export type ViewMode = 'editor' | 'compare' | 'preview';

export type Language = 'en' | 'fr' | 'ar';

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface CoverRect {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly color: CoverColor;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface PixelBounds {
  readonly width: number;
  readonly height: number;
}

export interface LoadedImageSource {
  readonly width: number;
  readonly height: number;
  readonly sourceRgba: Uint8ClampedArray;
  readonly isDemo: boolean;
  readonly formatLabel: string;
}

export type ValidationErrorCode =
  | 'EMPTY_FILE'
  | 'UNSUPPORTED_TYPE'
  | 'FILE_TOO_LARGE'
  | 'DIMENSIONS_TOO_LARGE'
  | 'TOO_MANY_PIXELS'
  | 'UNREADABLE_IMAGE';

export interface ValidationFailure {
  readonly ok: false;
  readonly code: ValidationErrorCode;
  readonly details?: Record<string, string | number>;
}

export interface ValidationSuccess {
  readonly ok: true;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly formatLabel: 'PNG' | 'JPEG' | 'WebP';
  readonly headerWidth?: number;
  readonly headerHeight?: number;
}

export type ImageValidationResult = ValidationSuccess | ValidationFailure;

export interface ExportResult {
  readonly blob: Blob;
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly coverCount: number;
  readonly chunkTypes: readonly string[];
}
